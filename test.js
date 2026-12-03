// Comprehensive API & Integration Test Suite for DoubtConnect v2 (SQLite & PostgreSQL). Run: npm test
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

if (!process.env.DATABASE_URL) {
  process.env.DATA_DIR = path.join(os.tmpdir(), 'dc-v2-test-' + Date.now());
}
process.env.SESSION_SECRET = 'test-secret-key-at-least-32-chars-long';
process.env.TELEGRAM_BOT_TOKEN = '123456:TEST_BOT_TOKEN';

const { server, initApp } = require('./server');
const { db, toPgPlaceholders } = require('./server/db');
const { verifyTelegramAuth } = require('./server/security');
const { setGeminiTestHandler } = require('./server/gemini');
const { setMailTestHandler } = require('./server/mailer');

// Always mock Gemini during automated tests so no real API quota is consumed
const defaultGeminiMock = async ({ systemInstruction }) => {
  if (systemInstruction.includes('Smart Doubt Solver')) {
    return {
      text: JSON.stringify({
        ambiguous: false,
        clarificationQuestion: '',
        summary: 'Binary search halves the sorted array each step.',
        steps: ['Set low=0, high=n-1', 'Check mid'],
        formulas: ['mid = low + (high - low) / 2'],
        example: 'Search 12 in [2,5,8,12,16]',
      }),
      model: 'gemini-2.5-flash',
      provider: 'gemini (gemini-2.5-flash)',
    };
  }
  if (systemInstruction.includes('MCQ Generator')) {
    return {
      text: JSON.stringify({
        questions: [
          {
            question: 'What is the worst-case time complexity of binary search?',
            options: ['O(log n)', 'O(n)', 'O(n^2)', 'O(1)'],
            correctIndex: 0,
            explanation: 'Each comparison halves the search space.',
            type: 'logic',
          },
        ],
      }),
      model: 'gemini-2.5-flash',
      provider: 'gemini (gemini-2.5-flash)',
    };
  }
  if (systemInstruction.includes('Study Assistant')) {
    return {
      text: JSON.stringify({
        title: 'Deadlocks Summary',
        summary: 'Deadlock occurs when processes wait cyclically.',
        bulletPoints: ['Mutual exclusion', 'Hold and wait', 'No preemption', 'Circular wait'],
        flashcards: [{ front: 'How to prevent circular wait?', back: 'Impose a strict lock ordering.' }],
        revisionTopics: ['Coffman Conditions', 'Banker Algorithm'],
      }),
      model: 'gemini-2.5-flash',
      provider: 'gemini (gemini-2.5-flash)',
    };
  }
  return {
    text: systemInstruction.includes('Hinglish')
      ? 'Chalo, Binary Search ko simple Hinglish mein samajhte hain!'
      : 'Hint: Think about how binary search halves the sorted search range.',
    model: 'gemini-2.5-flash',
    provider: 'gemini (gemini-2.5-flash)',
  };
};
setGeminiTestHandler(defaultGeminiMock);

let fail = 0;
const ok = (cond, name) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name);
  if (!cond) fail++;
};

async function run() {
  // Verify safe SQL placeholder lexer never corrupts strings/comments
  const lexTest = toPgPlaceholders("SELECT '?' AS q, name FROM users WHERE id = ? -- ?\n AND bio != 'it''s ? ok'");
  ok(
    lexTest === "SELECT '?' AS q, name FROM users WHERE id = $1 -- ?\n AND bio != 'it''s ? ok'",
    'placeholder lexer preserves strings and comments'
  );

  await initApp();

  // If testing against PostgreSQL, clean test tables in safe reverse FK order before running
  if (db.isPg) {
    await db.run('DELETE FROM quiz_attempts');
    await db.run('DELETE FROM quiz_questions');
    await db.run('DELETE FROM quizzes');
    await db.run('DELETE FROM conversation_states');
    await db.run('DELETE FROM notice_documents');
    await db.run('DELETE FROM contribution_streaks');
    await db.run('DELETE FROM content_reports');
    await db.run('DELETE FROM xp_transactions');
    await db.run('DELETE FROM answer_comments');
    await db.run('DELETE FROM answer_votes');
    await db.run('DELETE FROM answer_ratings');
    await db.run('DELETE FROM focus_sessions');
    await db.run('DELETE FROM study_planner');
    await db.run('DELETE FROM ai_interactions');
    await db.run('DELETE FROM friend_challenges');
    await db.run('DELETE FROM user_expertise');
    await db.run('DELETE FROM badge_progress');
    await db.run('DELETE FROM user_badges');
    await db.run('DELETE FROM game_scores');
    await db.run('DELETE FROM notifications');
    await db.run('DELETE FROM messages');
    await db.run('DELETE FROM answers');
    await db.run('DELETE FROM doubts');
    await db.run('DELETE FROM connections');
    await db.run('DELETE FROM auth_tokens');
    await db.run('DELETE FROM user_gamification');
    await db.run('DELETE FROM user_profiles');
    await db.run('DELETE FROM users');
    await db.run('DELETE FROM colleges');
  }

  const srv = server.listen(0, async () => {
    const base = 'http://localhost:' + srv.address().port;
    const req = async (method, url, body, cookie = '') => {
      const headers = { 'Content-Type': 'application/json' };
      if (cookie) headers.Cookie = cookie;
      const res = await fetch(base + url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const setCookie = res.headers.get('set-cookie') || '';
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data, cookie: setCookie.split(';')[0] || cookie };
    };

    try {
      // 1. Health, Built App & Scoped CSP
      const h = await req('GET', '/api/health');
      ok(h.status === 200 && h.data.ok === true && ['postgresql', 'sqlite'].includes(h.data.database), 'health check verifies database connectivity safely');
      const homeRes = await fetch(base + '/');
      const html = await homeRes.text();
      ok(html.includes('DoubtConnect'), 'serves built React app');
      const homeCsp = homeRes.headers.get('content-security-policy') || '';
      const dashCsp = (await fetch(base + '/dashboard')).headers.get('content-security-policy') || '';
      const loginCsp = (await fetch(base + '/login')).headers.get('content-security-policy') || '';
      const settingsCsp = (await fetch(base + '/settings')).headers.get('content-security-policy') || '';
      const refPolicy = homeRes.headers.get('referrer-policy') || '';
      ok(
        !homeCsp.includes('unsafe-eval') &&
          !dashCsp.includes('unsafe-eval') &&
          !loginCsp.includes('unsafe-eval') &&
          !settingsCsp.includes('unsafe-eval') &&
          loginCsp.includes('https://telegram.org'),
        'strict CSP without unsafe-eval across all routes'
      );
      ok(refPolicy === 'strict-origin-when-cross-origin', 'Referrer-Policy set to strict-origin-when-cross-origin');

      const [privRes, termsRes, aboutRes] = await Promise.all([
        fetch(base + '/privacy'),
        fetch(base + '/terms'),
        fetch(base + '/about'),
      ]);
      ok(privRes.status === 200 && termsRes.status === 200 && aboutRes.status === 200, 'legal & about pages return 200');

      // 2. Auth: Register Student + Helper
      const r1 = await req('POST', '/api/auth/register', {
        fullName: 'Riya Sharma',
        email: 'riya@lpu.in',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        college: 'LPU',
        course: 'B.Tech CSE',
        degree: 'B.Tech',
        academicYear: '2nd Year',
        semester: 'Semester 3',
        role: 'student',
        termsAccepted: true,
      });
      ok(
        r1.status === 201 &&
          r1.data.user.email === 'riya@lpu.in' &&
          r1.data.user.email_verified === 1 &&
          r1.data.emailVerificationRequired === false,
        'student registration auto-verifies account without OTP'
      );
      const stuCookie = r1.cookie;

      const dup = await req('POST', '/api/auth/register', {
        fullName: 'Riya Clone',
        email: 'riya@lpu.in',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        college: 'LPU',
        course: 'B.Tech CSE',
        degree: 'B.Tech',
        academicYear: '2nd Year',
        semester: 'Semester 3',
        role: 'student',
        termsAccepted: true,
      });
      ok(dup.status === 409, 'duplicate email rejected');

      const rawUser = await db.get('SELECT password_hash FROM users WHERE email = ?', ['riya@lpu.in']);
      ok(rawUser && rawUser.password_hash.includes(':') && !rawUser.password_hash.includes('Password123!'), 'password hashed securely');

      const badLogin = await req('POST', '/api/auth/login', { email: 'riya@lpu.in', password: 'wrong' });
      ok(badLogin.status === 401, 'wrong password rejected');
      const goodLogin = await req('POST', '/api/auth/login', { email: 'riya@lpu.in', password: 'Password123!' });
      ok(goodLogin.status === 200 && goodLogin.data.user.id === r1.data.user.id, 'valid login succeeds');

      const fp = await req('POST', '/api/auth/forgot-password', { email: 'nobody@nowhere.edu' });
      ok(fp.status === 200 && fp.data.ok === true, 'forgot password never leaks email existence');

      const tgPayload = { id: 999111, first_name: 'TgTest', auth_date: Math.floor(Date.now() / 1000) };
      const checkStr = Object.keys(tgPayload).sort().map((k) => `${k}=${tgPayload[k]}`).join('\n');
      const secret = crypto.createHash('sha256').update(process.env.TELEGRAM_BOT_TOKEN).digest();
      tgPayload.hash = crypto.createHmac('sha256', secret).update(checkStr).digest('hex');
      ok(verifyTelegramAuth(tgPayload, process.env.TELEGRAM_BOT_TOKEN) === true, 'valid Telegram HMAC accepted');
      ok(verifyTelegramAuth({ ...tgPayload, hash: '00'.repeat(32) }, process.env.TELEGRAM_BOT_TOKEN) === false, 'forged Telegram HMAC rejected');

      const r2 = await req('POST', '/api/auth/register', {
        fullName: 'Aarav Mehta',
        email: 'aarav@lpu.in',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        college: 'LPU',
        course: 'B.Tech CSE',
        degree: 'B.Tech',
        academicYear: '3rd Year',
        semester: 'Semester 5',
        role: 'helper',
        termsAccepted: true,
      });
      const helperCookie = r2.cookie;
      const helperId = r2.data.user.id;
      await req('PUT', '/api/community/profile', { skills: ['Binary Search', 'Recursion'], langs: ['C++'] }, helperCookie);

      // 3. College Community & Privacy
      const mates = await req('GET', '/api/community/mates?college=LPU', null, stuCookie);
      ok(mates.status === 200 && mates.data.mates.some((m) => m.id === helperId), 'college mates discovery works');
      ok(!('email' in mates.data.mates[0]), 'student emails never exposed publicly');

      const connReq = await req('POST', '/api/community/connections/request', { receiverId: helperId }, stuCookie);
      ok(connReq.status === 201, 'connection request sent');
      const connAcc = await req('POST', `/api/community/connections/${connReq.data.id}/respond`, { accept: true }, helperCookie);
      ok(connAcc.status === 200 && connAcc.data.status === 'accepted', 'connection request accepted');

      // 4. Brain Gym & Automatic Badge Unlock
      const gm = await req('POST', '/api/games/submit', {
        gameSlug: 'quick-maths',
        category: 'Mathematics',
        difficulty: 'beginner',
        score: 150,
        accuracy: 100,
        durationSec: 30,
      }, stuCookie);
      ok(gm.status === 201 && gm.data.xpAwarded > 0, 'Brain Gym score awards XP');
      ok(gm.data.newlyUnlocked.some((b) => b.slug === 'knowledge-explorer'), 'auto-unlocked Knowledge Explorer badge');

      // 5. DoubtConnect Full Lifecycle (with attachment upload)
      const fd = new FormData();
      fd.append('subject', 'Data Structures & Algorithms');
      fd.append('topic', 'Binary Search');
      fd.append('title', 'Why does binary search loop forever?');
      fd.append('body', 'My while(low < high) loop never terminates when target is missing.');
      fd.append('language', 'C++');
      fd.append('isAnonymous', 'true');
      fd.append('attachment', new Blob(['int mid = low + (high - low) / 2;'], { type: 'text/plain' }), 'snippet.txt');

      const dbtRes = await fetch(base + '/api/doubts', { method: 'POST', headers: { Cookie: stuCookie }, body: fd });
      const dbt = { status: dbtRes.status, data: await dbtRes.json() };
      ok(dbt.status === 201 && dbt.data.doubt.status === 'Matching' && dbt.data.doubt.attachment_name === 'snippet.txt', 'doubt posted with attachment');
      const doubtId = dbt.data.doubt.id;

      const helpersRes = await req('GET', `/api/doubts/${doubtId}/helpers`, null, stuCookie);
      ok(helpersRes.data.helpers.some((x) => x.id === helperId), 'ranked helper matched');

      await req('POST', `/api/doubts/${doubtId}/request`, { helperId }, stuCookie);
      await req('POST', `/api/doubts/${doubtId}/respond`, { accept: true }, helperCookie);
      const msgRes = await req('POST', `/api/doubts/${doubtId}/messages`, { content: 'Use low <= high and mid - 1.' }, helperCookie);
      ok(msgRes.status === 201, 'doubt chat message sent');

      const resDoubt = await req('POST', `/api/doubts/${doubtId}/resolve`, {}, stuCookie);
      ok(resDoubt.status === 200 && resDoubt.data.unlocked.some((b) => b.slug === 'instant-helper'), 'resolve awards helper Instant Helper badge');

      const rate1 = await req('POST', `/api/doubts/${doubtId}/rate`, { rating: 5, feedback: 'Crystal clear!' }, stuCookie);
      ok(rate1.status === 201, 'rating submitted');
      const rate2 = await req('POST', `/api/doubts/${doubtId}/rate`, { rating: 5 }, stuCookie);
      ok(rate2.status === 409, 'duplicate rating blocked');

      // 6. AI Study Buddy
      const ai = await req('POST', '/api/ai/buddy', {
        mode: 'hint',
        subject: 'Data Structures & Algorithms',
        topic: 'Binary Search',
        prompt: 'How do I update low and high?',
      }, stuCookie);
      ok(ai.status === 200 && ai.data.response.length > 10, 'AI Study Buddy hint works');

      // 7. Leaderboards, Student of Week, Championship, Notifications & Logout
      const lb = await req('GET', '/api/gamification/leaderboards?type=global', null, stuCookie);
      ok(lb.status === 200 && lb.data.entries.length >= 2, 'global leaderboard works');
      const sotw = await req('GET', '/api/gamification/student-of-week', null, stuCookie);
      ok(sotw.status === 200 && sotw.data.awards.length === 6, 'student of week works');
      const champ = await req('GET', '/api/gamification/championship', null, stuCookie);
      ok(champ.status === 200 && champ.data.colleges.some((c) => c.name === 'LPU' && c.total_points > 0), 'inter-college championship tracks points');

      const notifs = await req('GET', '/api/learning/notifications', null, helperCookie);
      ok(notifs.status === 200 && notifs.data.notifications.length > 0, 'notifications persisted');

      const out = await req('POST', '/api/auth/logout', {}, stuCookie);
      ok(out.status === 200 && out.data.ok === true, 'logout succeeds');

      // 8. OTP Security (Password Reset): Cooldown, Concurrent Requests, Expiry, Latest-Only, 5/hr Limit, 5 Attempts Limit
      const { hashToken } = require('./server/security');
      // 8a. Concurrent forgot-password requests (race condition protection: only 1 succeeds, rest 429)
      const concurrent = await Promise.all(
        [1, 2, 3, 4, 5].map(() => req('POST', '/api/auth/forgot-password', { email: 'riya@lpu.in' }))
      );
      const okCount = concurrent.filter((r) => r.status === 200).length;
      const blockedCount = concurrent.filter((r) => r.status === 429).length;
      ok(okCount === 1 && blockedCount === 4, 'concurrent OTP requests serialized (1 allowed, 4 blocked)');

      // 8b. 60s cooldown on forgot-password right after issuing OTP
      const resetCool = await req('POST', '/api/auth/forgot-password', { email: 'riya@lpu.in' });
      ok(resetCool.status === 429 && resetCool.data.retryAfter > 0, '60s OTP resend cooldown enforced');

      // 8c. Only latest OTP valid & 5-minute expiry check (using aarav@lpu.in so reset_cd doesn't block)
      const now = Date.now();
      await db.run('DELETE FROM auth_tokens WHERE email = ?', ['aarav@lpu.in']);
      await db.run(
        `INSERT INTO auth_tokens (id, user_id, email, type, token_hash, code_hash, attempts, expires_at, created_at)
         VALUES (?, ?, ?, 'reset_password', ?, ?, 0, ?, ?)`,
        ['tok_old', helperId, 'aarav@lpu.in', hashToken('t_old'), hashToken('111111'), now + 300000, now - 70000]
      );
      const resendOk = await req('POST', '/api/auth/forgot-password', { email: 'aarav@lpu.in' });
      ok(resendOk.status === 200, 'resend succeeds after 60s cooldown');
      const oldTry = await req('POST', '/api/auth/reset-password', { email: 'aarav@lpu.in', code: '111111', newPassword: 'NewPassword123!' });
      ok(oldTry.status === 400, 'previous OTP invalidated when new OTP issued');

      // 8d. 5 incorrect OTP verification attempts lock out the OTP
      await db.run('UPDATE auth_tokens SET attempts = 0 WHERE email = ? AND used_at IS NULL', ['aarav@lpu.in']);
      let fifthStatus = 0;
      for (let i = 1; i <= 5; i++) {
        const bad = await req('POST', '/api/auth/reset-password', { email: 'aarav@lpu.in', code: '000000', newPassword: 'NewPassword123!' });
        if (i === 5) fifthStatus = bad.status;
      }
      ok(fifthStatus === 429, '5th incorrect OTP attempt locks out OTP with 429');

      // 8e. Expired OTP (> 5 min) rejected
      await db.run(
        `INSERT INTO auth_tokens (id, user_id, email, type, token_hash, code_hash, attempts, expires_at, created_at)
         VALUES (?, ?, ?, 'reset_password', ?, ?, 0, ?, ?)`,
        ['tok_exp', helperId, 'aarav@lpu.in', hashToken('t_exp'), hashToken('222222'), now - 1000, now - 301000]
      );
      const expTry = await req('POST', '/api/auth/reset-password', { email: 'aarav@lpu.in', code: '222222', newPassword: 'NewPassword123!' });
      ok(expTry.status === 400, 'expired OTP rejected');

      // 8f. Hourly limit (5 per hour) enforced
      const hrUser = await req('POST', '/api/auth/register', {
        fullName: 'Hourly Limit User',
        email: 'hrlimit@lpu.in',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        college: 'LPU',
        course: 'B.Tech CSE',
        academicYear: '2nd Year',
        termsAccepted: true,
      });
      for (let i = 0; i < 5; i++) {
        await db.run(
          `INSERT INTO auth_tokens (id, user_id, email, type, token_hash, code_hash, attempts, expires_at, created_at)
           VALUES (?, ?, ?, 'reset_password', ?, ?, 0, ?, ?)`,
          [`tok_hr_${i}`, hrUser.data.user.id, 'hrlimit@lpu.in', hashToken(`th_${i}`), hashToken('333333'), now + 100000, now - (i + 2) * 70000]
        );
      }
      const hrLimit = await req('POST', '/api/auth/forgot-password', { email: 'hrlimit@lpu.in' });
      ok(hrLimit.status === 429 && hrLimit.data.error.includes('5 requests per hour'), '5 per hour OTP limit enforced');

      // 9. Comprehensive Student Onboarding Tests
      // 9a. Invalid Indian PIN rejected
      const badPin = await req('POST', '/api/auth/register', {
        fullName: 'Pin Test',
        username: 'pintest_1',
        email: 'pintest@school.edu',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'School Student',
        schoolName: 'Delhi Public School',
        academicYear: 'Class 12',
        country: 'India',
        state: 'Delhi',
        city: 'New Delhi',
        postalCode: '1234',
        termsAccepted: true,
      });
      ok(badPin.status === 400 && badPin.data.error.includes('6 digits'), 'Indian 6-digit PIN validation rejects invalid PIN');

      // 9b. School student registration succeeds + creates unverified institution suggestion
      const schoolRes = await req('POST', '/api/auth/register', {
        fullName: 'Ananya Verma',
        username: 'ananya_v12',
        email: 'ananya@school.edu',
        mobileCountryCode: '+91',
        mobileNumber: '9876543210',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'School Student',
        schoolName: 'Delhi Public School',
        academicYear: 'Class 12',
        streamBranch: 'Science',
        country: 'India',
        state: 'Delhi',
        city: 'New Delhi',
        district: 'South Delhi',
        postalCode: '110003',
        preferredLanguage: 'English',
        skills: ['Mathematics', 'Physics'],
        interests: ['JEE Prep'],
        bio: 'Class 12 student',
        termsAccepted: true,
      });
      ok(schoolRes.status === 201 && schoolRes.data.user.email === 'ananya@school.edu', 'school student registration succeeds');
      const schoolCookie = schoolRes.cookie;
      const schoolMe = await req('GET', '/api/auth/me', null, schoolCookie);
      ok(
        schoolMe.data.profile.education_level === 'School Student' &&
          schoolMe.data.profile.postal_code === '110003' &&
          schoolMe.data.profile.preferred_language === 'English',
        'school profile & location persisted'
      );

      // Verify suggested institution is unverified (verified === 0)
      const instSearch = await req('GET', '/api/community/institutions?q=Delhi+Public+School&country=India');
      ok(
        instSearch.status === 200 &&
          instSearch.data.institutions.length === 1 &&
          instSearch.data.institutions[0].verified === 0,
        'suggested institution stored as unverified'
      );
      const dpsId = instSearch.data.institutions[0].id;

      // 9c. Duplicate username rejected (409)
      const dupUser = await req('POST', '/api/auth/register', {
        fullName: 'Another Ananya',
        username: 'ANANYA_V12',
        email: 'ananya2@school.edu',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'School Student',
        schoolName: 'Delhi Public School',
        academicYear: 'Class 11',
        termsAccepted: true,
      });
      ok(dupUser.status === 409, 'duplicate username rejected');

      // 9d. Existing institution selection + international postal code (US ZIP)
      const uniRes = await req('POST', '/api/auth/register', {
        fullName: 'Liam Carter',
        username: 'liam_c',
        email: 'liam@stanford.edu',
        mobileCountryCode: '+1',
        mobileNumber: '4155550199',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'University Student',
        institutionId: dpsId,
        university: 'Stanford University',
        course: 'B.S. Computer Science',
        academicYear: '3rd Year',
        country: 'United States',
        state: 'California',
        city: 'Stanford',
        postalCode: '94305',
        termsAccepted: true,
      });
      ok(uniRes.status === 201, 'university student with international ZIP code succeeds');

      // 9e. Missing required conditional field rejected
      const missingEdu = await req('POST', '/api/auth/register', {
        fullName: 'Missing Edu',
        username: 'missing_edu',
        email: 'missing@college.edu',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'College Student',
        college: '',
        course: '',
        termsAccepted: true,
      });
      ok(missingEdu.status === 400, 'missing required educational fields rejected');

      // 10. Advanced Student Search, College Autocomplete, Privacy & Seeder Idempotency
      const { seedInstitutions } = require('./scripts/seed-institutions');
      const seed1 = await seedInstitutions(30);
      const seed2 = await seedInstitutions(30);
      ok(seed1.inserted > 0 && seed2.inserted === 0, 'institution seed script is idempotent');

      // Autocomplete returns verified seeded institutions with partial match
      const autoRes = await req('GET', '/api/community/institutions?q=Acharya&country=India');
      ok(
        autoRes.status === 200 &&
          autoRes.data.institutions.some((i) => i.name.includes('Acharya') && i.verified === 1),
        'college autocomplete returns verified partial matches'
      );

      // Duplicate institution suggestion prevented
      const sug1 = await req('POST', '/api/community/institutions/suggest', {
        name: 'Custom Test Academy',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        category: 'college',
      });
      const sug2 = await req('POST', '/api/community/institutions/suggest', {
        name: 'custom   test academy',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        category: 'college',
      });
      ok(sug1.status === 201 && sug1.data.institution.verified === 0 && sug2.data.duplicate === true, 'duplicate institution suggestion prevented and kept unverified');

      // Search by full name, username, @username, partial college, country/state, empty, pagination
      const byName = await req('GET', '/api/community/mates?q=Ananya', null, stuCookie);
      ok(byName.status === 200 && byName.data.mates.some((m) => m.username === 'ananya_v12'), 'search by full name');

      const byUn = await req('GET', '/api/community/mates?q=ananya_v12', null, stuCookie);
      ok(byUn.status === 200 && byUn.data.mates.some((m) => m.username === 'ananya_v12'), 'search by username');

      const byAtUn = await req('GET', '/api/community/mates?q=@ananya_v12', null, stuCookie);
      ok(byAtUn.status === 200 && byAtUn.data.mates.some((m) => m.username === 'ananya_v12'), 'search by @username');

      const byCol = await req('GET', '/api/community/mates?college=Delhi+Public', null, stuCookie);
      ok(byCol.status === 200 && byCol.data.mates.some((m) => m.username === 'ananya_v12'), 'partial college filter');

      const byLoc = await req('GET', '/api/community/mates?country=India&state=Delhi', null, stuCookie);
      ok(byLoc.status === 200 && byLoc.data.mates.some((m) => m.username === 'ananya_v12'), 'country & state filter');

      const emptyRes = await req('GET', '/api/community/mates?q=ZzzNonExistentStudent999', null, stuCookie);
      ok(emptyRes.status === 200 && emptyRes.data.total === 0 && emptyRes.data.mates.length === 0, 'empty search results');

      const page1 = await req('GET', '/api/community/mates?page=1&limit=1', null, stuCookie);
      const page2 = await req('GET', '/api/community/mates?page=2&limit=1', null, stuCookie);
      ok(
        page1.data.mates.length === 1 &&
          page2.data.mates.length === 1 &&
          page1.data.mates[0].id !== page2.data.mates[0].id,
        'student discovery pagination works'
      );

      // Privacy: showInSearch=false hides student
      await req('PUT', '/api/community/profile', { privacy: { showInSearch: false, allowRequests: false, showOnline: false, publicProfile: false } }, schoolCookie);
      const hiddenCheck = await req('GET', '/api/community/mates?q=@ananya_v12', null, stuCookie);
      ok(hiddenCheck.data.total === 0, 'privacy showInSearch=false hides student');

      // 11. Telegram Login, Profile Sync, Account Linking Security & Rate Limiting
      const signTg = (obj) => {
        const p = { ...obj };
        const str = Object.keys(p)
          .filter((k) => p[k] !== undefined && p[k] !== null && p[k] !== '')
          .sort()
          .map((k) => `${k}=${p[k]}`)
          .join('\n');
        const sec = crypto.createHash('sha256').update(process.env.TELEGRAM_BOT_TOKEN).digest();
        p.hash = crypto.createHmac('sha256', sec).update(str).digest('hex');
        return p;
      };

      // Reject missing/invalid ID and expired payload
      ok(verifyTelegramAuth(signTg({ first_name: 'NoId', auth_date: Math.floor(Date.now() / 1000) }), process.env.TELEGRAM_BOT_TOKEN) === false, 'Telegram rejects missing ID');
      ok(verifyTelegramAuth(signTg({ id: 0, auth_date: Math.floor(Date.now() / 1000) }), process.env.TELEGRAM_BOT_TOKEN) === false, 'Telegram rejects non-positive ID');
      ok(verifyTelegramAuth(signTg({ id: 555111, auth_date: Math.floor(Date.now() / 1000) - 90000 }), process.env.TELEGRAM_BOT_TOKEN) === false, 'Telegram rejects expired auth_date');

      // New Telegram user login
      const tgNewPayload = signTg({
        id: 777001,
        first_name: 'Kabir',
        last_name: 'Singh',
        username: 'kabir_tg',
        photo_url: 'https://t.me/i/userpic/1.jpg',
        auth_date: Math.floor(Date.now() / 1000),
      });
      const tgNew = await req('POST', '/api/auth/telegram', tgNewPayload);
      ok(
        tgNew.status === 200 &&
          tgNew.data.isNewUser === true &&
          tgNew.data.needsOnboarding === true &&
          tgNew.data.user.username === 'kabir_tg' &&
          tgNew.data.user.avatar_url === 'https://t.me/i/userpic/1.jpg',
        'new Telegram user created with username, avatar & onboarding flag'
      );

      // Returning Telegram user updates avatar & preserves existing user ID
      const tgRetPayload = signTg({
        id: 777001,
        first_name: 'Kabir',
        username: 'kabir_tg',
        photo_url: 'https://t.me/i/userpic/2.jpg',
        auth_date: Math.floor(Date.now() / 1000),
      });
      const tgRet = await req('POST', '/api/auth/telegram', tgRetPayload);
      ok(
        tgRet.status === 200 &&
          tgRet.data.isNewUser === false &&
          tgRet.data.user.id === tgNew.data.user.id &&
          tgRet.data.user.avatar_url === 'https://t.me/i/userpic/2.jpg',
        'returning Telegram login preserves user and updates avatar'
      );

      // Account linking security
      const linkUnauth = await req('POST', '/api/auth/telegram/link', signTg({ id: 777002, first_name: 'X', auth_date: Math.floor(Date.now() / 1000) }));
      ok(linkUnauth.status === 401, 'unauthenticated Telegram link rejected');

      const linkPayload = signTg({ id: 777002, first_name: 'RiyaTG', auth_date: Math.floor(Date.now() / 1000) });
      const linkOk = await req('POST', '/api/auth/telegram/link', linkPayload, stuCookie);
      ok(linkOk.status === 200 && linkOk.data.user.telegram_id === '777002', 'authenticated user links Telegram account');

      // Prevent linking same Telegram account to another user
      const linkConflict = await req('POST', '/api/auth/telegram/link', linkPayload, helperCookie);
      ok(linkConflict.status === 409, 'duplicate Telegram link across accounts blocked');

      // GET /api/auth/telegram/callback (data-auth-url flow without unsafe-eval)
      const tgCbBad = await fetch(base + '/api/auth/telegram/callback?id=123&hash=bad', { redirect: 'manual' });
      ok(
        tgCbBad.status === 302 && (tgCbBad.headers.get('location') || '').includes('/login?error=telegram_auth_failed'),
        'GET /api/auth/telegram/callback rejects invalid signature'
      );
      const tgCbPayload = signTg({
        id: 777003,
        first_name: 'Mira',
        username: 'mira_tg',
        auth_date: Math.floor(Date.now() / 1000),
      });
      const tgCbParams = new URLSearchParams(Object.entries(tgCbPayload).map(([k, v]) => [k, String(v)]));
      const tgCbOk = await fetch(base + '/api/auth/telegram/callback?' + tgCbParams.toString(), { redirect: 'manual' });
      ok(
        tgCbOk.status === 302 &&
          tgCbOk.headers.get('location') === '/dashboard' &&
          (tgCbOk.headers.get('set-cookie') || '').includes('dc_session='),
        'GET /api/auth/telegram/callback sets session and redirects to /dashboard'
      );

      // Exact oauth_state cookie matching rejects prefix/substring bypass & Google OAuth is removed
      const oauthBadState = await fetch(base + '/api/auth/github/callback?code=x&state=abc', {
        headers: { Cookie: 'oauth_state=abcdef' },
        redirect: 'manual',
      });
      ok(
        oauthBadState.status === 302 && (oauthBadState.headers.get('location') || '').includes('oauth_state_invalid'),
        'OAuth callback rejects prefix-matched oauth_state cookie'
      );
      const googleRemoved = await fetch(base + '/api/auth/google', { redirect: 'manual' });
      const providersRes = await req('GET', '/api/auth/providers');
      ok(
        googleRemoved.status === 404 && !Object.prototype.hasOwnProperty.call(providersRes.data, 'google'),
        'Google OAuth routes and provider flag removed'
      );

      // Telegram login rate limiting (20/5min)
      let tgRateLimited = false;
      for (let i = 0; i < 22; i++) {
        const res = await req('POST', '/api/auth/telegram', { id: 123, hash: '00'.repeat(32), auth_date: Math.floor(Date.now() / 1000) });
        if (res.status === 429) {
          tgRateLimited = true;
          break;
        }
      }
      ok(tgRateLimited, 'Telegram login rate limiting enforced');

      // 12. Google Gemini AI Integration Tests (Mocked, zero quota consumed)
      // Unauthenticated AI requests rejected (401)
      const aiUnauth = await req('POST', '/api/ai/solve', { question: 'What is binary search?' });
      ok(aiUnauth.status === 401, 'unauthenticated AI endpoint rejected');

      // Validation check (400)
      const aiBad = await req('POST', '/api/ai/mcq', { topic: '', material: '' }, stuCookie);
      ok(aiBad.status === 400, 'AI MCQ validation rejects empty input');

      const aiHinglish = await req(
        'POST',
        '/api/ai/buddy',
        { mode: 'concept', subject: 'DSA', topic: 'Binary Search', language: 'Hinglish', prompt: 'Binary search kaise kaam karta hai?' },
        stuCookie
      );
      ok(aiHinglish.status === 200 && aiHinglish.data.response.includes('Hinglish') && aiHinglish.data.provider.includes('gemini'), 'Gemini Study Buddy Hinglish works');

      const aiSolve = await req('POST', '/api/ai/solve', { question: 'Explain binary search midpoint formula', subject: 'DSA', topic: 'Binary Search' }, stuCookie);
      ok(aiSolve.status === 200 && Array.isArray(aiSolve.data.steps) && aiSolve.data.formulas.length === 1, 'Gemini Smart Doubt Solver returns structured steps & formulas');

      const aiMcq = await req('POST', '/api/ai/mcq', { topic: 'Binary Search', difficulty: 'intermediate' }, stuCookie);
      ok(aiMcq.status === 200 && aiMcq.data.questions.length === 1 && aiMcq.data.questions[0].options.length === 4, 'Gemini MCQ Generator returns 4-option MCQs');

      const aiAssist = await req('POST', '/api/ai/study-assistant', { action: 'flashcards', topic: 'Deadlocks' }, stuCookie);
      ok(aiAssist.status === 200 && aiAssist.data.flashcards.length === 1, 'Gemini Study Assistant returns flashcards');

      // Per-user AI rate limit (15/min) on helperCookie
      let aiRateLimited = false;
      for (let i = 0; i < 17; i++) {
        const r = await req('POST', '/api/ai/buddy', { mode: 'hint', prompt: 'Quick question ' + i }, helperCookie);
        if (r.status === 429) {
          aiRateLimited = true;
          break;
        }
      }
      ok(aiRateLimited, 'AI endpoint per-user rate limit enforced');

      // 13. Resend Email API Integration Tests (Mocked, zero real emails sent)
      const prevResendKey = process.env.RESEND_API_KEY;
      process.env.RESEND_API_KEY = 're_test_mocked_key_never_logged';
      const sentPayloads = [];
      setMailTestHandler(async (mail) => {
        sentPayloads.push(mail);
        return { data: { id: 're_email_123' } };
      });

      const resendReg = await req('POST', '/api/auth/register', {
        fullName: 'Resend Tester',
        username: 'resend_tester',
        email: 'resend_test@lpu.in',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'College Student',
        college: 'Lovely Professional University',
        course: 'B.Tech CSE',
        academicYear: '2nd Year',
        country: 'India',
        state: 'Punjab',
        city: 'Phagwara',
        postalCode: '144411',
        termsAccepted: true,
      });
      ok(
        resendReg.status === 201 &&
          resendReg.data.user.email_verified === 1 &&
          resendReg.data.emailSent === false &&
          sentPayloads.length === 0,
        'registration completes without sending OTP email'
      );

      const resendRegLogin = await req('POST', '/api/auth/login', { email: 'resend_test@lpu.in', password: 'Password123!' });
      ok(resendRegLogin.status === 200 && resendRegLogin.data.user.email_verified === 1, 'immediate login succeeds after registration');

      const resendForgot = await req('POST', '/api/auth/forgot-password', { email: 'resend_test@lpu.in' });
      ok(
        resendForgot.status === 200 &&
          resendForgot.data.emailSent === true &&
          sentPayloads.length === 1 &&
          sentPayloads[0].subject.includes('Reset your DoubtConnect password') &&
          sentPayloads[0].html.includes('DoubtConnect') &&
          sentPayloads[0].html.includes('Reset Password'),
        'Resend sends branded HTML password-reset OTP email'
      );

      // Resend API error handling: returns sent:false safely without exposing RESEND_API_KEY or crashing
      const resendErrUser = await req('POST', '/api/auth/register', {
        fullName: 'Resend Error Tester',
        username: 'resend_err_tester',
        email: 'resend_err@lpu.in',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        educationLevel: 'College Student',
        college: 'Lovely Professional University',
        course: 'B.Tech CSE',
        academicYear: '2nd Year',
        country: 'India',
        state: 'Punjab',
        city: 'Phagwara',
        postalCode: '144411',
        termsAccepted: true,
      });
      setMailTestHandler(async () => ({ error: { message: 'Resend rate limit exceeded' } }));
      const resendErrForgot = await req('POST', '/api/auth/forgot-password', { email: 'resend_err@lpu.in' });
      ok(
        resendErrUser.status === 201 &&
          resendErrForgot.status === 200 &&
          resendErrForgot.data.emailSent === false &&
          resendErrForgot.data.message.includes('Resend rate limit exceeded') &&
          !JSON.stringify(resendErrForgot.data).includes('re_test_mocked_key_never_logged'),
        'Resend API errors handled gracefully without exposing API key'
      );

      // Protected temporary Resend test endpoint
      const testResendUnauth = await req('POST', '/api/debug/test-resend');
      ok(testResendUnauth.status === 401, 'POST /api/debug/test-resend rejects unauthenticated requests');

      let capturedTestTo = null;
      setMailTestHandler(async (mail) => {
        capturedTestTo = mail.to;
        return { data: { id: 're_diag_456' } };
      });
      const testResendAuth = await req('POST', '/api/debug/test-resend', { to: 'attacker@evil.com' }, stuCookie);
      ok(
        testResendAuth.status === 200 &&
          testResendAuth.data.sent === true &&
          testResendAuth.data.id === 're_diag_456' &&
          capturedTestTo === 'aviralverma2050@gmail.com' &&
          !JSON.stringify(testResendAuth.data).includes('re_test_mocked_key_never_logged'),
        'POST /api/debug/test-resend sends only to aviralverma2050@gmail.com when authorized'
      );

      setMailTestHandler(null);
      if (prevResendKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResendKey;

      // 14. Community-Based Doubt Solving, Star Ratings, Helpful Votes, Accepted Answers, XP, Levels, Streaks, Comments & Reports
      const { computeLevel } = require('./server/gamification');
      ok(
        computeLevel(0).level === 1 &&
          computeLevel(100).title === 'Helpful Member' &&
          computeLevel(300).title === 'Problem Solver' &&
          computeLevel(700).title === 'Knowledge Sharer' &&
          computeLevel(1500).title === 'Expert Contributor' &&
          computeLevel(3000).title === 'DoubtConnect Legend',
        '6-level progression thresholds match specification'
      );

      // Riya asks a new open community doubt
      const commDoubt = await req(
        'POST',
        '/api/doubts',
        {
          subject: 'Operating Systems',
          topic: 'Deadlocks',
          title: 'How do Coffman conditions cause deadlock?',
          body: 'I understand mutual exclusion and hold-and-wait, but how does circular wait differ from no preemption?',
          difficulty: 'Intermediate',
        },
        stuCookie
      );
      ok(commDoubt.status === 201, 'community doubt posted');
      const cdId = commDoubt.data.doubt.id;

      // Self-answer blocked (403)
      const selfAns = await req(
        'POST',
        `/api/doubts/${cdId}/answers`,
        { content: 'Trying to answer my own question for XP farming.' },
        stuCookie
      );
      ok(selfAns.status === 403, 'cannot answer own question');

      // Multiple users answer the same question (+5 XP each)
      const helperGamBefore = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      const ans1Res = await req(
        'POST',
        `/api/doubts/${cdId}/answers`,
        { content: 'No preemption means resources cannot be forcibly taken away, whereas circular wait forms a cycle of waiting processes.', localDate: new Date().toISOString().slice(0, 10) },
        helperCookie
      );
      ok(ans1Res.status === 201 && ans1Res.data.answers.length === 1, 'helper posts community answer');
      const ans1Id = ans1Res.data.answer.id;

      // Duplicate answer by same user blocked (409)
      const dupAns = await req(
        'POST',
        `/api/doubts/${cdId}/answers`,
        { content: 'Duplicate answer attempt for XP farming.' },
        helperCookie
      );
      ok(dupAns.status === 409, 'duplicate answer by same user blocked');

      const helperGamAfterAns = await db.get('SELECT xp, streak_days FROM user_gamification WHERE user_id = ?', [helperId]);
      const ansSubmitTx = await db.get(
        "SELECT amount FROM xp_transactions WHERE user_id = ? AND answer_id = ? AND reason = 'answer_submitted'",
        [helperId, ans1Id]
      );
      ok(
        ansSubmitTx?.amount === 5 && helperGamAfterAns.xp >= helperGamBefore.xp + 5 && helperGamAfterAns.streak_days >= 1,
        '+5 XP and daily contribution streak awarded on answer submission'
      );

      // Second contributor (schoolCookie) answers the same question
      const ans2Res = await req(
        'POST',
        `/api/doubts/${cdId}/answers`,
        { content: 'Think of circular wait as P1 waiting on P2 and P2 waiting on P1, while no preemption stops OS from reclaiming.' },
        schoolCookie
      );
      ok(ans2Res.status === 201 && ans2Res.data.answers.length === 2, 'multiple users can answer the same question');
      const ans2Id = ans2Res.data.answer.id;

      // Star Rating: non-owner and self-rating blocked (403)
      const nonOwnerRate = await req('POST', `/api/doubts/answers/${ans1Id}/rate`, { rating: 5 }, schoolCookie);
      const selfRate = await req('POST', `/api/doubts/answers/${ans1Id}/rate`, { rating: 5 }, helperCookie);
      ok(nonOwnerRate.status === 403 && selfRate.status === 403, 'non-owner and self-rating rejected');

      // Question owner rates ans1 5 stars (+15 XP), updates to 2 stars (-13 XP delta), then deletes (-2 XP)
      const rate5 = await req('POST', `/api/doubts/answers/${ans1Id}/rate`, { rating: 5 }, stuCookie);
      const gamAfter5 = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      ok(
        rate5.status === 201 && rate5.data.avg_rating === 5 && gamAfter5.xp === helperGamAfterAns.xp + 15,
        '5-star rating awards +15 XP'
      );

      const ansRate2 = await req('POST', `/api/doubts/answers/${ans1Id}/rate`, { rating: 2 }, stuCookie);
      const gamAfter2 = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      ok(
        ansRate2.status === 200 && ansRate2.data.avg_rating === 2 && gamAfter2.xp === gamAfter5.xp - 13,
        'updating rating from 5 to 2 stars adjusts XP delta (-13 XP)'
      );

      const rateDel = await req('DELETE', `/api/doubts/answers/${ans1Id}/rate`, null, stuCookie);
      const gamAfterDel = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      ok(rateDel.status === 200 && gamAfterDel.xp === helperGamAfterAns.xp, 'removing rating reverses remaining XP');

      // Helpful voting: self-vote blocked (403), 10th valid vote awards +10 XP once
      const selfVote = await req('POST', `/api/doubts/answers/${ans1Id}/vote`, {}, helperCookie);
      ok(selfVote.status === 403, 'self-voting rejected');

      // Pre-seed 9 valid helpful votes from distinct users or simulate 9 + 1 real vote via DB + API
      for (let v = 0; v < 9; v++) {
        const voterRes = await req('POST', '/api/auth/register', {
          fullName: `Voter ${v}`,
          email: `voter_${v}@lpu.in`,
          password: 'Password123!',
          confirmPassword: 'Password123!',
          college: 'LPU',
          course: 'B.Tech CSE',
          academicYear: '2nd Year',
          termsAccepted: true,
        });
        await req('POST', `/api/doubts/answers/${ans1Id}/vote`, {}, voterRes.cookie);
      }
      const before10th = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      const vote10 = await req('POST', `/api/doubts/answers/${ans1Id}/vote`, {}, stuCookie);
      const after10th = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      ok(
        vote10.status === 200 && vote10.data.helpful_count === 10 && after10th.xp === before10th.xp + 10,
        'reaching 10 helpful votes awards +10 XP'
      );

      // Toggle 10th vote off and back on: no repeated +10 XP reward
      await req('POST', `/api/doubts/answers/${ans1Id}/vote`, {}, stuCookie);
      await req('POST', `/api/doubts/answers/${ans1Id}/vote`, {}, stuCookie);
      const afterRepeat10th = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      ok(afterRepeat10th.xp === after10th.xp, '10-helpful-votes XP reward is never duplicated');

      // Accepted answer: non-owner rejected (403), accept awards +25 XP, switching reverses -25 XP & awards +25 XP to new author
      const nonOwnerAcc = await req('POST', `/api/doubts/answers/${ans1Id}/accept`, {}, schoolCookie);
      ok(nonOwnerAcc.status === 403, 'non-owner cannot accept answer');

      const acc1 = await req('POST', `/api/doubts/answers/${ans1Id}/accept`, {}, stuCookie);
      const gamAcc1 = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      ok(acc1.status === 200 && acc1.data.accepted === true && gamAcc1.xp === afterRepeat10th.xp + 25, 'accepting answer awards +25 XP');

      const schoolGamBeforeSwitch = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [schoolRes.data.user.id]);
      const accSwitch = await req('POST', `/api/doubts/answers/${ans2Id}/accept`, {}, stuCookie);
      const gamAfterSwitch1 = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [helperId]);
      const schoolGamAfterSwitch = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [schoolRes.data.user.id]);
      const unaccTx = await db.get(
        "SELECT amount FROM xp_transactions WHERE user_id = ? AND answer_id = ? AND reason = 'answer_unaccepted'",
        [helperId, ans1Id]
      );
      const newAccTx = await db.get(
        "SELECT amount FROM xp_transactions WHERE user_id = ? AND answer_id = ? AND reason = 'answer_accepted'",
        [schoolRes.data.user.id, ans2Id]
      );
      ok(
        accSwitch.status === 200 &&
          accSwitch.data.accepted === true &&
          unaccTx?.amount === -25 &&
          newAccTx?.amount === 25 &&
          gamAfterSwitch1.xp === gamAcc1.xp - 25 &&
          schoolGamAfterSwitch.xp >= schoolGamBeforeSwitch.xp + 25,
        'changing accepted answer reverses -25 XP from previous author and awards +25 XP to new author'
      );

      // Comments & reporting
      const cmtRes = await req('POST', `/api/doubts/answers/${ans1Id}/comments`, { content: 'Thanks, very clear distinction!' }, stuCookie);
      ok(cmtRes.status === 201 && cmtRes.data.answers.find((a) => a.id === ans1Id).comments.length === 1, 'comment added to answer');

      const repRes = await req('POST', '/api/doubts/report', { targetType: 'answer', targetId: ans1Id, category: 'Other', details: 'Test moderation report' }, schoolCookie);
      const ansStillThere = await req('GET', `/api/doubts/${cdId}`, null, stuCookie);
      ok(repRes.status === 201 && ansStillThere.data.answers.length === 2, 'reporting stores report without auto-deleting content');

      // XP history, profile stats, and weekly/monthly/all-time leaderboards
      const xpHist = await req('GET', '/api/gamification/xp-history', null, helperCookie);
      const profStats = await req('GET', '/api/gamification/profile-stats', null, helperCookie);
      const wkLb = await req('GET', '/api/gamification/leaderboards?type=weekly', null, stuCookie);
      ok(
        xpHist.status === 200 &&
          xpHist.data.transactions.length > 0 &&
          profStats.status === 200 &&
          profStats.data.answersSubmitted >= 1 &&
          wkLb.status === 200 &&
          wkLb.data.entries.some((e) => e.id === helperId && e.rank_score > 0),
        'XP history, profile contribution stats, and weekly leaderboard calculate from real DB records'
      );

      // 15. Persistence, Active Feed vs Resolved History, Attachment Survival & Production Guard
      const { execFileSync } = require('node:child_process');
      let prodGuardBlocked = false;
      try {
        execFileSync(process.execPath, ['-e', "require('./server/db')"], {
          env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: '' },
          stdio: 'pipe',
        });
      } catch {
        prodGuardBlocked = true;
      }
      ok(prodGuardBlocked, 'production mode refuses to fall back to ephemeral SQLite without DATABASE_URL');

      // Active feed vs Resolved History & Owner-only resolution
      const activeDoubt = await req(
        'POST',
        '/api/doubts',
        { subject: 'Computer Networks', topic: 'TCP', title: 'Why does TCP use 3-way handshake?', body: 'Need clarity on SYN, SYN-ACK, and ACK sequence numbers.' },
        stuCookie
      );
      const actId = activeDoubt.data.doubt.id;
      await req('POST', `/api/doubts/${actId}/answers`, { content: 'Both sides synchronize initial sequence numbers reliably with 3 packets.' }, helperCookie);

      const feedBeforeResolve = await req('GET', '/api/doubts', null, helperCookie);
      ok(feedBeforeResolve.data.doubts.some((d) => d.id === actId), 'unresolved doubt remains visible in active feed after answer');

      const otherResolve = await req('POST', `/api/doubts/${actId}/resolve`, {}, helperCookie);
      ok(otherResolve.status === 403, 'other users cannot resolve someone else doubt');

      const ownerResolve = await req('POST', `/api/doubts/${actId}/resolve`, {}, stuCookie);
      const feedAfterResolve = await req('GET', '/api/doubts', null, helperCookie);
      const historyAfterResolve = await req('GET', '/api/doubts?history=1', null, stuCookie);
      ok(
        ownerResolve.status === 200 &&
          !feedAfterResolve.data.doubts.some((d) => d.id === actId) &&
          historyAfterResolve.data.doubts.some((d) => d.id === actId && d.answers_count >= 1),
        'resolved doubt disappears from active feed and stays preserved in owner history'
      );

      // Uploaded attachment persists in DB even if local disk file is wiped
      const attRow = await db.get('SELECT attachment_url FROM doubts WHERE id = ?', [doubtId]);
      if (attRow?.attachment_url) {
        const fsMod = require('node:fs');
        const { UPLOAD_DIR } = require('./server/db');
        const diskPath = path.join(UPLOAD_DIR, path.basename(attRow.attachment_url));
        if (fsMod.existsSync(diskPath)) fsMod.unlinkSync(diskPath);
        const attFetch = await fetch(base + attRow.attachment_url);
        ok(attFetch.status === 200 && (await attFetch.text()).includes('int mid = low'), 'uploaded attachment served from DB after disk file removal');
      }

      // Idempotent re-migration does not duplicate or delete existing users, doubts, or badges
      const beforeCounts = {
        users: (await db.get('SELECT COUNT(*) AS c FROM users')).c,
        doubts: (await db.get('SELECT COUNT(*) AS c FROM doubts')).c,
        answers: (await db.get('SELECT COUNT(*) AS c FROM answers')).c,
        badges: (await db.get('SELECT COUNT(*) AS c FROM badges')).c,
      };
      await initApp();
      const afterCounts = {
        users: (await db.get('SELECT COUNT(*) AS c FROM users')).c,
        doubts: (await db.get('SELECT COUNT(*) AS c FROM doubts')).c,
        answers: (await db.get('SELECT COUNT(*) AS c FROM answers')).c,
        badges: (await db.get('SELECT COUNT(*) AS c FROM badges')).c,
      };
      ok(
        JSON.stringify(beforeCounts) === JSON.stringify(afterCounts),
        're-running migrations does not duplicate or delete users, doubts, answers, or badges'
      );

      // 16. Notice2Action AI Backend Foundation Tests (Mocked Gemini, zero quota consumed)
      const n2aUnauth = await req('POST', '/api/notice2action/analyze', { noticeText: 'Exam registration closes on 15 Dec 2026.' });
      const n2aDocsUnauth = await req('GET', '/api/notice2action/documents');
      ok(n2aUnauth.status === 401 && n2aDocsUnauth.status === 401, 'Notice2Action AI rejects unauthenticated requests');

      // Invalid document input (empty / too short)
      const n2aEmpty = await req('POST', '/api/notice2action/analyze', { noticeText: 'short' }, stuCookie);
      ok(n2aEmpty.status === 400, 'Notice2Action AI rejects empty or too-short notice input');

      // Invalid file extension / MIME type
      const badExtFd = new FormData();
      badExtFd.append('file', new Blob(['echo hi'], { type: 'application/x-msdownload' }), 'malware.exe');
      const badExtRes = await fetch(base + '/api/notice2action/analyze', {
        method: 'POST',
        headers: { Cookie: stuCookie },
        body: badExtFd,
      });
      ok(badExtRes.status === 400, 'Notice2Action AI rejects unsupported file types');

      // Spoofed PDF extension with invalid magic-byte signature
      const spoofPdfFd = new FormData();
      spoofPdfFd.append('file', new Blob(['NOT_A_REAL_PDF_HEADER'], { type: 'application/pdf' }), 'fake.pdf');
      const spoofPdfRes = await fetch(base + '/api/notice2action/analyze', {
        method: 'POST',
        headers: { Cookie: stuCookie },
        body: spoofPdfFd,
      });
      ok(spoofPdfRes.status === 400, 'Notice2Action AI rejects spoofed file signature');

      // Oversized file (> 8 MB)
      const bigBuf = new Uint8Array(8 * 1024 * 1024 + 100);
      bigBuf.set([0x25, 0x50, 0x44, 0x46, 0x2d]);
      const bigFd = new FormData();
      bigFd.append('file', new Blob([bigBuf], { type: 'application/pdf' }), 'huge.pdf');
      const bigRes = await fetch(base + '/api/notice2action/analyze', {
        method: 'POST',
        headers: { Cookie: stuCookie },
        body: bigFd,
      });
      ok(bigRes.status === 413, 'Notice2Action AI rejects files larger than 8 MB');

      // Valid text analysis + persistence + ownership checks
      setGeminiTestHandler(async ({ attachments }) => ({
        text: JSON.stringify({
          title: 'End-Semester Exam Form Notice',
          organisation: 'Lovely Professional University',
          category: 'Examination',
          summary: 'Students must submit exam forms before 15 Dec 2026.',
          language: 'English',
          deadlines: ['15 Dec 2026'],
          eventDates: [],
          eligibility: ['All B.Tech CSE students'],
          requiredDocuments: ['University ID Card'],
          applicationLinks: [],
          contactInformation: [],
          actionItems: ['Submit exam form before 15 Dec 2026'],
          importantWarnings: ['Late fee applies after deadline'],
          missingInformation: ['Application portal URL not stated in notice'],
          confidence: attachments?.length ? 'high' : 'medium',
        }),
        model: 'gemini-3.5-flash-lite',
        provider: 'gemini (gemini-3.5-flash-lite)',
      }));

      const n2aTextRes = await req(
        'POST',
        '/api/notice2action/analyze',
        { noticeText: 'End-Semester Exam Form Notice: All B.Tech CSE students must submit exam forms by 15 Dec 2026 with University ID Card.' },
        stuCookie
      );
      ok(
        n2aTextRes.status === 201 &&
          n2aTextRes.data.analysis.title === 'End-Semester Exam Form Notice' &&
          n2aTextRes.data.analysis.deadlines.includes('15 Dec 2026') &&
          n2aTextRes.data.analysis.missingInformation.length === 1 &&
          Boolean(n2aTextRes.data.document?.id),
        'Notice2Action AI analyzes valid text and persists structured JSON'
      );
      const n2aDocId = n2aTextRes.data.document.id;

      // Valid multimodal PDF upload
      const validPdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
      const pdfFd = new FormData();
      pdfFd.append('file', new Blob([validPdfBytes], { type: 'application/pdf' }), 'circular.pdf');
      const pdfRes = await fetch(base + '/api/notice2action/analyze', {
        method: 'POST',
        headers: { Cookie: stuCookie },
        body: pdfFd,
      });
      const pdfJson = await pdfRes.json();
      ok(pdfRes.status === 201 && pdfJson.analysis.confidence === 'high', 'Notice2Action AI accepts valid PDF and passes inlineData');

      // User ownership restrictions (helperCookie cannot read or delete stuCookie's notice document)
      const otherGet = await req('GET', `/api/notice2action/documents/${n2aDocId}`, null, helperCookie);
      const otherDel = await req('DELETE', `/api/notice2action/documents/${n2aDocId}`, null, helperCookie);
      const ownerGet = await req('GET', `/api/notice2action/documents/${n2aDocId}`, null, stuCookie);
      ok(
        otherGet.status === 403 && otherDel.status === 403 && ownerGet.status === 200,
        'Notice2Action documents enforce strict user ownership'
      );

      // Malformed JSON response from Gemini handled cleanly (502)
      setGeminiTestHandler(async () => ({ text: 'Not valid JSON {{{', model: 'gemini-3.5-flash-lite', provider: 'gemini' }));
      const n2aMalformed = await req(
        'POST',
        '/api/notice2action/analyze',
        { noticeText: 'Scholarship circular for 2026-27 academic year, apply with income certificate.' },
        stuCookie
      );
      ok(n2aMalformed.status === 502, 'Notice2Action AI handles malformed JSON response cleanly');

      // Gemini API error handled cleanly without exposing credentials
      setGeminiTestHandler(async () => {
        const e = new Error('AI service is temporarily unavailable. Please try again shortly.');
        e.status = 503;
        throw e;
      });
      const n2aErr = await req(
        'POST',
        '/api/notice2action/analyze',
        { noticeText: 'Hostel allotment circular: submit preferences by Friday 5 PM.' },
        stuCookie
      );
      ok(n2aErr.status === 503 && !JSON.stringify(n2aErr.data).includes('GEMINI_API_KEY'), 'Notice2Action AI handles Gemini API errors safely');

      setGeminiTestHandler(defaultGeminiMock);

      // 17. Advanced Notification, Inbox/Messaging & Quiz/Assessment Tests
      // 17a. Direct message + notification + mark read + delete notification (message preserved)
      const dmSend = await req(
        'POST',
        '/api/doubts/direct/send',
        { recipientId: helperId, content: 'Hey Aarav, can we review Binary Search?' },
        stuCookie
      );
      ok(dmSend.status === 201 && dmSend.data.message.id, 'direct message sent');
      const dmId = dmSend.data.message.id;

      const helperNotifs = await req('GET', '/api/learning/notifications?filter=messages', null, helperCookie);
      const dmNotif = helperNotifs.data.notifications.find((n) => n.type === 'direct_message' && n.meta?.messageId === dmId);
      ok(
        Boolean(dmNotif && dmNotif.sender_name === 'Riya Sharma' && helperNotifs.data.unreadCount >= 1),
        'direct message creates enriched unread notification'
      );

      // Ownership check: stuCookie cannot delete helperCookie's notification
      const stealNotifDel = await req('DELETE', `/api/learning/notifications/${dmNotif.id}`, null, stuCookie);
      ok(stealNotifDel.status === 403, 'cannot delete another user notification');

      // Mark notification read & delete notification -> underlying message still exists in inbox/threads
      await req('POST', '/api/learning/notifications/read', { id: dmNotif.id }, helperCookie);
      const delNotifOk = await req('DELETE', `/api/learning/notifications/${dmNotif.id}`, null, helperCookie);
      const helperThreadsAfterNotifDel = await req('GET', `/api/doubts/direct/threads?peerId=${r1.data.user.id}`, null, helperCookie);
      ok(
        delNotifOk.status === 200 && helperThreadsAfterNotifDel.data.messages.some((m) => m.id === dmId),
        'deleting notification preserves underlying message'
      );

      // Delete message FOR ME (helperCookie) -> hidden for helper, still visible for sender (stuCookie)
      await req('DELETE', `/api/doubts/direct/messages/${dmId}`, null, helperCookie);
      const helperThreadsAfterMsgDel = await req('GET', `/api/doubts/direct/threads?peerId=${r1.data.user.id}`, null, helperCookie);
      const stuThreadsAfterMsgDel = await req('GET', `/api/doubts/direct/threads?peerId=${helperId}`, null, stuCookie);
      ok(
        !helperThreadsAfterMsgDel.data.messages.some((m) => m.id === dmId) &&
          stuThreadsAfterMsgDel.data.messages.some((m) => m.id === dmId),
        'delete message for me hides for deleter while preserving for other participant'
      );

      // Archive & unarchive conversation + inbox listing
      const archRes = await req('POST', `/api/doubts/direct/conversations/${r1.data.user.id}/archive`, { archived: true }, helperCookie);
      const inboxRes = await req('GET', '/api/doubts/direct/inbox', null, helperCookie);
      ok(
        archRes.status === 200 &&
          archRes.data.archived === true &&
          inboxRes.data.conversations.some((c) => c.peerId === r1.data.user.id && c.archived === true),
        'conversation archive state persisted in inbox'
      );

      // 17b. Quiz & Assessment System: Filters, Shuffling, Key Protection, Scoring, Duplicate & Expiration
      const mathFilter = await req('GET', '/api/quizzes?subject=Mathematics&classGrade=Class%2010&difficulty=Medium', null, stuCookie);
      const hardFilter = await req('GET', '/api/quizzes?difficulty=Hard', null, stuCookie);
      ok(
        mathFilter.status === 200 &&
          mathFilter.data.quizzes.some((q) => q.subject === 'Mathematics' && q.class_grade === 'Class 10') &&
          hardFilter.data.quizzes.some((q) => q.difficulty === 'Hard'),
        'quiz filters by subject, class/grade, and difficulty work'
      );

      // Create private small-class quiz (unauthorized user blocked 403)
      const createdQuiz = await req(
        'POST',
        '/api/quizzes',
        {
          title: 'Small Class 5 Algebra Check',
          educationLevel: 'Secondary School',
          classGrade: 'Class 10',
          subject: 'Mathematics',
          chapter: 'Algebra',
          topic: 'Linear Equations',
          difficulty: 'Medium',
          timeLimitSec: 300,
          visibility: 'private',
          minParticipants: 1,
          shuffleQuestions: true,
          shuffleOptions: true,
          questions: [
            { prompt: 'Solve 3x = 12', options: ['4', '3', '6', '12'], correctIndex: 0, explanation: '12 / 3 = 4', difficulty: 'Easy' },
            { prompt: 'Solve 2x + 1 = 9', options: ['4', '5', '3', '8'], correctIndex: 0, explanation: '2x = 8 -> x = 4', difficulty: 'Medium' },
            { prompt: 'If x + y = 7 and x - y = 3, find x', options: ['5', '4', '2', '3'], correctIndex: 0, explanation: '2x = 10 -> x = 5', difficulty: 'Hard' },
          ],
        },
        stuCookie
      );
      ok(createdQuiz.status === 201 && createdQuiz.data.quiz.id, 'custom small-class quiz created');
      const privQuizId = createdQuiz.data.quiz.id;

      const unauthQuizStart = await req('POST', `/api/quizzes/${privQuizId}/start`, {}, helperCookie);
      ok(unauthQuizStart.status === 403, 'private quiz blocks unauthorized access');

      // Start attempt: answer keys hidden, questions & options shuffled, correct answer mapped accurately
      const startAtt = await req('POST', `/api/quizzes/${privQuizId}/start`, {}, stuCookie);
      ok(
        startAtt.status === 201 &&
          startAtt.data.questions.length === 3 &&
          startAtt.data.questions.every((q) => q.correct_index === undefined && q.correctIndex === undefined && q.explanation === undefined),
        'quiz start shuffles questions/options and never leaks answer keys'
      );

      // Pick the option whose text is '4' or '5' (the true correct answers regardless of shuffle)
      const stuAnswers = {};
      for (const q of startAtt.data.questions) {
        const expectedText = q.prompt.includes('x + y = 7') ? '5' : '4';
        stuAnswers[q.id] = q.options.indexOf(expectedText);
      }
      const subAtt = await req('POST', `/api/quizzes/attempts/${startAtt.data.attempt.id}/submit`, { answers: stuAnswers }, stuCookie);
      ok(
        subAtt.status === 200 &&
          subAtt.data.attempt.correct_count === 3 &&
          subAtt.data.attempt.accuracy === 100 &&
          subAtt.data.attempt.score === 30,
        'shuffled quiz evaluates mapped answers with 100% accuracy'
      );

      // Duplicate submission prevented (409)
      const dupSub = await req('POST', `/api/quizzes/attempts/${startAtt.data.attempt.id}/submit`, { answers: stuAnswers }, stuCookie);
      ok(dupSub.status === 409, 'duplicate quiz submission blocked');

      // Results & analytics review endpoint
      const revAtt = await req('GET', `/api/quizzes/attempts/${startAtt.data.attempt.id}`, null, stuCookie);
      ok(
        revAtt.status === 200 &&
          revAtt.data.review.length === 3 &&
          revAtt.data.attempt.analytics?.byDifficulty?.Medium?.correct === 1,
        'quiz results and difficulty/subject/topic analytics returned after completion'
      );

      // Timer expiration auto-submits expired attempt
      const timedStart = await req('POST', `/api/quizzes/${privQuizId}/start`, {}, stuCookie);
      await db.run('UPDATE quiz_attempts SET expires_at = ? WHERE id = ?', [Date.now() - 5000, timedStart.data.attempt.id]);
      const expiredCheck = await req('POST', `/api/quizzes/${privQuizId}/start`, {}, stuCookie);
      ok(expiredCheck.status === 200 && expiredCheck.data.autoSubmitted === true && expiredCheck.data.attempt.status === 'completed', 'expired timed quiz auto-submits safely');

      // AI quiz generation
      const aiQuizGen = await req(
        'POST',
        '/api/quizzes/ai-generate',
        { subject: 'Mathematics', chapter: 'Algebra', topic: 'Quadratics', difficulty: 'Medium', classGrade: 'Class 10', count: 3 },
        stuCookie
      );
      ok(aiQuizGen.status === 200 && Array.isArray(aiQuizGen.data.questions) && aiQuizGen.data.questions.length >= 1, 'AI quiz generation returns valid MCQs');

      // --- Release-based session invalidation ---
      const { signSession } = require('./server/security');
      const meBefore = await req('GET', '/api/auth/me', null, stuCookie);
      const testUid = meBefore.data.user.id;
      const oldReleaseToken = signSession(testUid, false, '0.9.0-previous-release').token;
      const oldRelCookie = `dc_session=${encodeURIComponent(oldReleaseToken)}`;

      const oldMe = await req('GET', '/api/auth/me', null, oldRelCookie);
      ok(
        oldMe.status === 200 &&
          oldMe.data.user === null &&
          oldMe.data.releaseLogout === true &&
          String(oldMe.data.message || '').includes('Welcome to the updated DoubtConnect!'),
        'outdated release session triggers releaseLogout message on /api/auth/me'
      );

      const oldProtected = await req('GET', '/api/learning/tour', null, oldRelCookie);
      ok(oldProtected.status === 401 && oldProtected.data.code === 'RELEASE_UPDATED', 'protected route rejects outdated release session with RELEASE_UPDATED');

      // Same-release session works repeatedly without logout and preserves user data
      const sameRelMe1 = await req('GET', '/api/auth/me', null, stuCookie);
      const sameRelMe2 = await req('GET', '/api/auth/me', null, stuCookie);
      ok(
        sameRelMe1.data.user?.id === testUid && sameRelMe2.data.user?.id === testUid && sameRelMe1.data.gamification?.xp >= 0,
        'current release session stays logged in and preserves user data'
      );

      // --- Onboarding & What's New Tour Persistence ---
      ok(
        sameRelMe1.data.tour && sameRelMe1.data.tour.onboarding_completed === 0 && sameRelMe1.data.whatsNew?.version,
        'newly registered user starts with incomplete onboarding tour and receives whatsNew config'
      );

      const stepTour = await req('POST', '/api/learning/tour', { action: 'step_onboarding', step: 3 }, stuCookie);
      ok(stepTour.status === 200 && stepTour.data.tour.onboarding_step === 3, 'onboarding step progress persisted');

      const skipTour = await req('POST', '/api/learning/tour', { action: 'skip_onboarding' }, stuCookie);
      ok(skipTour.status === 200 && skipTour.data.tour.onboarding_skipped === 1, 'onboarding tour can be skipped');

      const completeTour = await req('POST', '/api/learning/tour', { action: 'complete_onboarding' }, stuCookie);
      ok(
        completeTour.status === 200 && completeTour.data.tour.onboarding_completed === 1 && completeTour.data.tour.onboarding_skipped === 0,
        'onboarding tour completion persisted'
      );

      // Existing user without user_tours row gets onboarding_completed=1 and empty last_seen_whats_new_version
      await db.run('DELETE FROM user_tours WHERE user_id = ?', [testUid]);
      const existingInit = await req('GET', '/api/learning/tour', null, stuCookie);
      ok(
        existingInit.status === 200 &&
          existingInit.data.tour.onboarding_completed === 1 &&
          existingInit.data.tour.last_seen_whats_new_version === '',
        'existing user skips full onboarding and receives What\'s New tour'
      );

      const whatsNewDone = await req('POST', '/api/learning/tour', { action: 'complete_whats_new', version: '2.0.0' }, stuCookie);
      ok(whatsNewDone.status === 200 && whatsNewDone.data.tour.last_seen_whats_new_version === '2.0.0', 'What\'s New completion persisted per user');

      // --- WebSocket rejects outdated release session ---
      const WebSocket = require('ws');
      const wsCloseCode = await new Promise((resolve) => {
        const ws = new WebSocket(`ws://127.0.0.1:${srv.address().port}/ws`, {
          headers: { Cookie: oldRelCookie },
        });
        ws.on('close', (code, reason) => resolve({ code, reason: String(reason || '') }));
        ws.on('error', () => resolve({ code: -1, reason: 'error' }));
      });
      ok(
        wsCloseCode.code === 1008 && wsCloseCode.reason === 'RELEASE_UPDATED',
        'WebSocket rejects outdated release session with 1008 RELEASE_UPDATED'
      );

      // --- Deployment-specific release ID, manual redeploy, multi-instance & restart stability ---
      const fsSync = require('node:fs');
      const pathSync = require('node:path');
      const { getCurrentReleaseId, RELEASE_META_PATH } = require('./server/release');
      const { verifySessionDetailed } = require('./server/security');
      const origEnv = {
        NODE_ENV: process.env.NODE_ENV,
        RENDER: process.env.RENDER,
        RENDER_GIT_COMMIT: process.env.RENDER_GIT_COMMIT,
        RENDER_INSTANCE_ID: process.env.RENDER_INSTANCE_ID,
        APP_RELEASE: process.env.APP_RELEASE,
      };
      const hadMeta = fsSync.existsSync(RELEASE_META_PATH);
      const origMeta = hadMeta ? fsSync.readFileSync(RELEASE_META_PATH, 'utf8') : null;

      try {
        // Local dev/test preserves dev-local
        delete process.env.NODE_ENV;
        delete process.env.RENDER;
        delete process.env.APP_RELEASE;
        ok(getCurrentReleaseId() === 'dev-local', 'local dev preserves dev-local release ID');

        // Build-time stamp changes on manual redeploy of the SAME commit
        const envCommit = 'abc123456789';
        execFileSync(process.execPath, [pathSync.join(__dirname, 'scripts', 'write-release-meta.js')], {
          env: { ...process.env, RENDER_GIT_COMMIT: envCommit },
        });
        process.env.RENDER = 'true';
        process.env.APP_RELEASE = 'stale-static-override'; // Must NOT mask deployment rotation in production
        const deploy1Id = getCurrentReleaseId();
        ok(
          deploy1Id.startsWith(`${envCommit}-`) && deploy1Id !== 'stale-static-override',
          'Render deployment ignores static APP_RELEASE and uses build release metadata'
        );

        // Instance restart & multi-instance scaling share identical release ID and accept same session
        process.env.RENDER_INSTANCE_ID = 'srv-instance-1';
        const deploy1Session = signSession(testUid, false).token;
        process.env.RENDER_INSTANCE_ID = 'srv-instance-2';
        const deploy1IdOnInstance2 = getCurrentReleaseId();
        const checkOnInstance2 = verifySessionDetailed(deploy1Session);
        ok(
          deploy1IdOnInstance2 === deploy1Id && checkOnInstance2.valid === true,
          'multiple instances and restarts of one deployment share release ID and accept same session'
        );

        // Manual redeploy of the exact same commit generates a new release ID & invalidates deploy1 session
        execFileSync(process.execPath, [pathSync.join(__dirname, 'scripts', 'write-release-meta.js')], {
          env: { ...process.env, RENDER_GIT_COMMIT: envCommit },
        });
        const deploy2Id = getCurrentReleaseId();
        const checkAfterRedeploy = verifySessionDetailed(deploy1Session);
        ok(
          deploy2Id !== deploy1Id && !checkAfterRedeploy.valid && checkAfterRedeploy.reason === 'release_updated',
          'manual redeploy of same commit rotates release ID and invalidates previous session'
        );

        // Missing release metadata and missing commit env in production throws instead of static package.json fallback
        fsSync.unlinkSync(RELEASE_META_PATH);
        delete process.env.RENDER_GIT_COMMIT;
        delete process.env.SOURCE_VERSION;
        delete process.env.RELEASE_VERSION;
        let threwOnMissingRelease = false;
        try {
          getCurrentReleaseId();
        } catch {
          threwOnMissingRelease = true;
        }
        ok(threwOnMissingRelease, 'missing production release metadata & commit throws instead of silent static fallback');
      } finally {
        for (const [k, v] of Object.entries(origEnv)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
        if (hadMeta && origMeta !== null) fsSync.writeFileSync(RELEASE_META_PATH, origMeta, 'utf8');
        else if (fsSync.existsSync(RELEASE_META_PATH)) fsSync.unlinkSync(RELEASE_META_PATH);
      }
    } catch (e) {
      console.error('TEST ERROR:', e);
      fail++;
    } finally {
      srv.close();
      await db.close();
      process.exit(fail ? 1 : 0);
    }
  });
}

run();
