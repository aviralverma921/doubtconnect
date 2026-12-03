const express = require('express');
const { db, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { createNotification, awardXpAndReputation } = require('../gamification');

const router = express.Router();

function normalizeInstitutionName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Public Institution Directory search for onboarding & discovery (server-side SQL filtering + LIMIT)
router.get(
  '/institutions',
  asyncHandler(async (req, res) => {
    const { q = '', country = '', state = '', category = '', limit = '15' } = req.query;
    const lim = Math.min(50, Math.max(1, Number(limit) || 15));
    const where = ['1=1'];
    const params = [];

    if (country && String(country).trim() && String(country).trim() !== 'Other') {
      where.push("(LOWER(country) = LOWER(?) OR country = '')");
      params.push(String(country).trim());
    }
    if (state && String(state).trim() && String(state).trim() !== 'Other') {
      where.push('LOWER(state) LIKE LOWER(?)');
      params.push(`%${String(state).trim()}%`);
    }
    if (category && category !== 'all') {
      where.push('LOWER(category) = LOWER(?)');
      params.push(String(category).trim());
    }
    const cleanQ = String(q).trim();
    if (cleanQ) {
      const normQ = normalizeInstitutionName(cleanQ);
      where.push('(LOWER(name) LIKE LOWER(?) OR LOWER(normalized_name) LIKE LOWER(?) OR LOWER(university) LIKE LOWER(?) OR LOWER(city) LIKE LOWER(?))');
      params.push(`%${cleanQ}%`, `%${normQ || cleanQ}%`, `%${cleanQ}%`, `%${cleanQ}%`);
    }

    const orderSql = cleanQ
      ? 'ORDER BY verified DESC, CASE WHEN LOWER(name) LIKE LOWER(?) THEN 0 ELSE 1 END ASC, name ASC'
      : 'ORDER BY verified DESC, name ASC';
    if (cleanQ) params.push(`%${cleanQ}%`);
    params.push(lim);
    const institutions = await db.all(
      `SELECT id, name, normalized_name, university, city, state, country, category, source, verified
       FROM colleges
       WHERE ${where.join(' AND ')}
       ${orderSql}
       LIMIT ?`,
      params
    );
    res.json({ institutions });
  })
);

router.post(
  '/institutions/suggest',
  asyncHandler(async (req, res) => {
    const { name, university = '', city = '', state = '', country = '', category = 'college' } = req.body || {};
    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    if (cleanName.length < 3) {
      return res.status(400).json({ error: 'Institution name must be at least 3 characters.' });
    }
    const norm = normalizeInstitutionName(cleanName);
    const existing = await db.get(
      'SELECT id, name, category, verified FROM colleges WHERE normalized_name = ? OR LOWER(name) = LOWER(?)',
      [norm, cleanName]
    );
    if (existing) {
      return res.json({ institution: existing, duplicate: true });
    }
    const id = uid('col');
    const safeCat = ['school', 'college', 'university', 'other'].includes(String(category).toLowerCase())
      ? String(category).toLowerCase()
      : 'college';
    await db.run(
      `INSERT INTO colleges (id, name, normalized_name, university, city, state, country, category, verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, cleanName, norm, String(university).trim(), String(city).trim(), String(state).trim(), String(country).trim(), safeCat, Date.now()]
    );
    const created = await db.get('SELECT id, name, category, verified FROM colleges WHERE id = ?', [id]);
    res.status(201).json({ institution: created, duplicate: false });
  })
);

const listMatesHandler = asyncHandler(async (req, res) => {
  const {
    q = '',
    college = '',
    university = '',
    country = '',
    state = '',
    city = '',
    course = '',
    branch = '',
    department = '',
    year = '',
    semester = '',
    role = '',
    subject = '',
    page = '1',
    limit = '20',
  } = req.query;
  const cleanStr = (v, max = 100) => String(v || '').trim().slice(0, max);
  const safeQ = cleanStr(q, 100);
  const safeCollege = cleanStr(college, 120);
  const p = Math.max(1, Number(page) || 1);
  const lim = Math.min(50, Math.max(1, Number(limit) || 20));
  const offset = (p - 1) * lim;

  const where = ['u.id != ?'];
  const params = [req.user.id];

  if (safeCollege) {
    where.push('(LOWER(up.college_name) LIKE LOWER(?) OR LOWER(up.university_name) LIKE LOWER(?) OR LOWER(up.school_name) LIKE LOWER(?))');
    const pat = `%${safeCollege}%`;
    params.push(pat, pat, pat);
  }
  if (university && String(university).trim()) {
    where.push('LOWER(up.university_name) LIKE LOWER(?)');
    params.push(`%${String(university).trim()}%`);
  }
  if (country && String(country).trim()) {
    where.push('LOWER(up.country) = LOWER(?)');
    params.push(String(country).trim());
  }
  if (state && String(state).trim()) {
    where.push('LOWER(up.state) LIKE LOWER(?)');
    params.push(`%${String(state).trim()}%`);
  }
  if (city && String(city).trim()) {
    where.push('LOWER(up.city) LIKE LOWER(?)');
    params.push(`%${String(city).trim()}%`);
  }
  if (course && String(course).trim()) {
    where.push('(LOWER(up.course) LIKE LOWER(?) OR LOWER(up.degree) LIKE LOWER(?))');
    const pat = `%${String(course).trim()}%`;
    params.push(pat, pat);
  }
  if (branch && String(branch).trim()) {
    where.push('(LOWER(up.stream_branch) LIKE LOWER(?) OR LOWER(up.department) LIKE LOWER(?))');
    const pat = `%${String(branch).trim()}%`;
    params.push(pat, pat);
  }
  if (department && String(department).trim()) {
    where.push('LOWER(up.department) LIKE LOWER(?)');
    params.push(`%${String(department).trim()}%`);
  }
  if (year && String(year).trim()) {
    where.push('up.academic_year = ?');
    params.push(String(year).trim());
  }
  if (semester && String(semester).trim()) {
    where.push('up.semester = ?');
    params.push(String(semester).trim());
  }
  if (role && String(role).trim()) {
    where.push('u.role = ?');
    params.push(String(role).trim());
  }
  if (subject && String(subject).trim()) {
    where.push('(LOWER(up.skills_json) LIKE LOWER(?) OR LOWER(up.interests_json) LIKE LOWER(?))');
    const pat = `%${String(subject).trim()}%`;
    params.push(pat, pat);
  }

  const rawQ = safeQ.replace(/^@+/, '');
  if (rawQ) {
    where.push(`(
      LOWER(u.full_name) LIKE LOWER(?) OR
      LOWER(COALESCE(u.username, '')) LIKE LOWER(?) OR
      LOWER(up.college_name) LIKE LOWER(?) OR
      LOWER(up.university_name) LIKE LOWER(?) OR
      LOWER(up.school_name) LIKE LOWER(?) OR
      LOWER(up.course) LIKE LOWER(?) OR
      LOWER(up.degree) LIKE LOWER(?) OR
      LOWER(up.stream_branch) LIKE LOWER(?) OR
      LOWER(up.department) LIKE LOWER(?) OR
      LOWER(up.country) LIKE LOWER(?) OR
      LOWER(up.state) LIKE LOWER(?) OR
      LOWER(up.city) LIKE LOWER(?) OR
      LOWER(up.skills_json) LIKE LOWER(?)
    )`);
    const pat = `%${rawQ}%`;
    params.push(pat, pat, pat, pat, pat, pat, pat, pat, pat, pat, pat, pat, pat);
  }

  const rows = await db.all(
    `SELECT u.id, u.full_name, u.username, u.role, u.avatar_url,
            up.college_name, up.university_name, up.school_name, up.education_level,
            up.country, up.state, up.city, up.course, up.stream_branch, up.department, up.degree,
            up.academic_year, up.semester, up.bio, up.skills_json, up.interests_json, up.langs_json,
            up.availability, up.is_verified_helper, up.privacy_json, up.online_status,
            ug.xp, ug.reputation, ug.level, ug.title
     FROM users u
     JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN user_gamification ug ON ug.user_id = u.id
     WHERE ${where.join(' AND ')}
     ORDER BY COALESCE(ug.xp, 0) DESC, u.created_at DESC`,
    params
  );

  const seenIds = new Set();
  const visible = rows.filter((r) => {
    if (seenIds.has(r.id)) return false;
    seenIds.add(r.id);
    const priv = JSON.parse(r.privacy_json || '{}');
    return priv.showInSearch !== false;
  });

  const pageSlice = visible.slice(offset, offset + lim);

  const myConns = await db.all(
    'SELECT requester_id, receiver_id, status, id FROM connections WHERE requester_id = ? OR receiver_id = ?',
    [req.user.id, req.user.id]
  );
  const connMap = new Map();
  for (const c of myConns) {
    const other = c.requester_id === req.user.id ? c.receiver_id : c.requester_id;
    connMap.set(other, { id: c.id, status: c.status, direction: c.requester_id === req.user.id ? 'outgoing' : 'incoming' });
  }

  // Batch fetch badges for visible page users (no N+1)
  const badgeMap = new Map();
  if (pageSlice.length > 0) {
    const ids = pageSlice.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(', ');
    const badgeRows = await db.all(
      `SELECT ub.user_id, b.name, b.rarity FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id IN (${placeholders})
       ORDER BY ub.unlocked_at DESC`,
      ids
    );
    for (const br of badgeRows) {
      if (!badgeMap.has(br.user_id)) badgeMap.set(br.user_id, []);
      if (badgeMap.get(br.user_id).length < 4) badgeMap.get(br.user_id).push({ name: br.name, rarity: br.rarity });
    }
  }

  const mates = pageSlice.map((r) => {
    const priv = JSON.parse(r.privacy_json || '{}');
    return {
      id: r.id,
      full_name: r.full_name,
      username: r.username || null,
      role: r.role,
      avatar_url: r.avatar_url,
      education_level: r.education_level || '',
      college_name: r.college_name || r.school_name || r.university_name || '',
      university_name: r.university_name || '',
      country: r.country || '',
      state: r.state || '',
      city: r.city || '',
      course: r.course || r.degree || '',
      stream_branch: r.stream_branch || '',
      department: r.department || '',
      degree: r.degree || '',
      academic_year: r.academic_year || '',
      semester: r.semester || '',
      bio: priv.publicProfile === false ? '' : r.bio,
      skills: JSON.parse(r.skills_json || '[]'),
      interests: JSON.parse(r.interests_json || '[]'),
      langs: JSON.parse(r.langs_json || '[]'),
      badges: badgeMap.get(r.id) || [],
      availability: r.availability,
      is_verified_helper: Boolean(r.is_verified_helper),
      online_status: priv.showOnline === false ? null : Boolean(r.online_status),
      allow_requests: priv.allowRequests !== false,
      xp: r.xp || 0,
      reputation: r.reputation || 0,
      level: r.level || 1,
      title: r.title || 'Curious Learner',
      connection: connMap.get(r.id) || null,
    };
  });

  res.json({
    total: visible.length,
    page: p,
    limit: lim,
    mates,
  });
});

router.get('/mates', requireAuth, listMatesHandler);
router.get('/students', requireAuth, listMatesHandler);

router.get(
  '/profile/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const user = await db.get('SELECT id, full_name, role, avatar_url, created_at FROM users WHERE id = ?', [targetId]);
    if (!user) return res.status(404).json({ error: 'Student not found' });
    const prof = await db.get('SELECT * FROM user_profiles WHERE user_id = ?', [targetId]);
    const priv = JSON.parse(prof?.privacy_json || '{}');
    if (priv.publicProfile === false && targetId !== req.user.id) {
      return res.status(403).json({ error: 'This student profile is private.' });
    }
    const gam = await db.get('SELECT * FROM user_gamification WHERE user_id = ?', [targetId]);
    const expertise = await db.all('SELECT subject, xp, level, verified_external FROM user_expertise WHERE user_id = ?', [
      targetId,
    ]);
    const badges = await db.all(
      `SELECT b.*, ub.unlocked_at FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id WHERE ub.user_id = ? ORDER BY ub.unlocked_at DESC`,
      [targetId]
    );
    const quizStats = await db.get(
      "SELECT COUNT(*) AS played, COALESCE(AVG(accuracy), 0) AS avgAcc, COALESCE(MAX(score), 0) AS best FROM game_scores WHERE user_id = ? AND game_slug = 'quiz-arena'",
      [targetId]
    );
    const codeStats = await db.get(
      "SELECT COUNT(*) AS played, COALESCE(AVG(accuracy), 0) AS avgAcc, COALESCE(MAX(score), 0) AS best FROM game_scores WHERE user_id = ? AND game_slug = 'coding-challenge'",
      [targetId]
    );

    res.json({
      user,
      profile: {
        college_name: prof?.college_name || '',
        university_name: prof?.university_name || '',
        city: prof?.city || '',
        course: prof?.course || '',
        department: prof?.department || '',
        degree: prof?.degree || '',
        academic_year: prof?.academic_year || '',
        semester: prof?.semester || '',
        bio: prof?.bio || '',
        skills: JSON.parse(prof?.skills_json || '[]'),
        langs: JSON.parse(prof?.langs_json || '[]'),
        availability: prof?.availability || 'Available',
        is_verified_helper: Boolean(prof?.is_verified_helper),
        online_status: priv.showOnline === false ? null : Boolean(prof?.online_status),
        featured_badges: JSON.parse(prof?.featured_badges_json || '[]'),
        active_frame: prof?.active_frame || 'default',
        active_theme: prof?.active_theme || 'indigo',
      },
      gamification: gam,
      expertise,
      badges,
      quizStats,
      codeStats,
    });
  })
);

router.put(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      fullName,
      collegeName,
      universityName,
      schoolName,
      educationLevel,
      city,
      district,
      state,
      country,
      postalCode,
      address,
      course,
      streamBranch,
      department,
      degree,
      academicYear,
      semester,
      graduationYear,
      preferredLanguage,
      interests,
      bio,
      skills,
      langs,
      availability,
      privacy,
      featuredBadges,
      activeFrame,
      activeTheme,
    } = req.body || {};

    if (fullName && String(fullName).trim().length >= 2) {
      await db.run('UPDATE users SET full_name = ? WHERE id = ?', [String(fullName).trim(), req.user.id]);
    }
    const cur = await db.get('SELECT * FROM user_profiles WHERE user_id = ?', [req.user.id]);
    let collegeId = cur?.college_id || null;
    if (collegeName && String(collegeName).trim()) {
      const colName = String(collegeName).trim().replace(/\s+/g, ' ');
      const norm = normalizeInstitutionName(colName);
      const existingCol = await db.get(
        'SELECT id FROM colleges WHERE normalized_name = ? OR LOWER(name) = LOWER(?)',
        [norm, colName]
      );
      if (existingCol) {
        collegeId = existingCol.id;
      } else {
        collegeId = uid('col');
        await db.run(
          'INSERT INTO colleges (id, name, normalized_name, university, city, state, country, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
          [
            collegeId,
            colName,
            norm,
            String(universityName || '').trim(),
            String(city || '').trim(),
            String(state || '').trim(),
            String(country || '').trim(),
            Date.now(),
          ]
        );
      }
    }

    await db.run(
      `UPDATE user_profiles SET
        college_id = ?, college_name = ?, university_name = ?, school_name = ?, education_level = ?,
        city = ?, district = ?, state = ?, country = ?, postal_code = ?, address = ?,
        course = ?, stream_branch = ?, department = ?, degree = ?, academic_year = ?, semester = ?, graduation_year = ?,
        preferred_language = ?, interests_json = ?, bio = ?, skills_json = ?, langs_json = ?, availability = ?,
        privacy_json = ?, featured_badges_json = ?, active_frame = ?, active_theme = ?
       WHERE user_id = ?`,
      [
        collegeId,
        collegeName !== undefined ? String(collegeName).trim() : cur.college_name,
        universityName !== undefined ? String(universityName).trim() : cur.university_name,
        schoolName !== undefined ? String(schoolName).trim() : cur.school_name,
        educationLevel !== undefined ? String(educationLevel).trim() : cur.education_level,
        city !== undefined ? String(city).trim() : cur.city,
        district !== undefined ? String(district).trim() : cur.district,
        state !== undefined ? String(state).trim() : cur.state,
        country !== undefined ? String(country).trim() : cur.country,
        postalCode !== undefined ? String(postalCode).trim() : cur.postal_code,
        address !== undefined ? String(address).trim() : cur.address,
        course !== undefined ? String(course).trim() : cur.course,
        streamBranch !== undefined ? String(streamBranch).trim() : cur.stream_branch,
        department !== undefined ? String(department).trim() : cur.department,
        degree !== undefined ? String(degree).trim() : cur.degree,
        academicYear !== undefined ? String(academicYear).trim() : cur.academic_year,
        semester !== undefined ? String(semester).trim() : cur.semester,
        graduationYear !== undefined ? String(graduationYear).trim() : cur.graduation_year,
        preferredLanguage !== undefined ? String(preferredLanguage).trim() : cur.preferred_language,
        Array.isArray(interests) ? JSON.stringify(interests.slice(0, 20)) : cur.interests_json,
        bio !== undefined ? String(bio).slice(0, 500) : cur.bio,
        skills !== undefined ? JSON.stringify((Array.isArray(skills) ? skills : []).slice(0, 20)) : cur.skills_json,
        langs !== undefined ? JSON.stringify((Array.isArray(langs) ? langs : []).slice(0, 10)) : cur.langs_json,
        ['Available', 'Busy', 'Offline'].includes(availability) ? availability : cur.availability,
        privacy ? JSON.stringify(privacy) : cur.privacy_json,
        Array.isArray(featuredBadges) ? JSON.stringify(featuredBadges.slice(0, 5)) : cur.featured_badges_json,
        activeFrame || cur.active_frame,
        activeTheme || cur.active_theme,
        req.user.id,
      ]
    );
    res.json({ ok: true });
  })
);

router.get(
  '/connections',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db.all(
      `SELECT c.*,
        u1.full_name AS req_name, u1.avatar_url AS req_avatar, p1.college_name AS req_college, p1.course AS req_course,
        u2.full_name AS rec_name, u2.avatar_url AS rec_avatar, p2.college_name AS rec_college, p2.course AS rec_course
       FROM connections c
       JOIN users u1 ON u1.id = c.requester_id
       LEFT JOIN user_profiles p1 ON p1.user_id = u1.id
       JOIN users u2 ON u2.id = c.receiver_id
       LEFT JOIN user_profiles p2 ON p2.user_id = u2.id
       WHERE c.requester_id = ? OR c.receiver_id = ?
       ORDER BY c.updated_at DESC`,
      [req.user.id, req.user.id]
    );
    res.json({ connections: rows });
  })
);

router.post(
  '/connections/request',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { receiverId } = req.body || {};
    if (!receiverId || receiverId === req.user.id) return res.status(400).json({ error: 'Invalid receiver' });
    const targetProf = await db.get('SELECT privacy_json FROM user_profiles WHERE user_id = ?', [receiverId]);
    if (!targetProf) return res.status(404).json({ error: 'Student not found' });
    const priv = JSON.parse(targetProf.privacy_json || '{}');
    if (priv.allowRequests === false) {
      return res.status(403).json({ error: 'This student is not accepting connection requests.' });
    }

    const existing = await db.get(
      'SELECT * FROM connections WHERE (requester_id = ? AND receiver_id = ?) OR (requester_id = ? AND receiver_id = ?)',
      [req.user.id, receiverId, receiverId, req.user.id]
    );
    if (existing) return res.status(409).json({ error: 'Connection or request already exists.' });

    const now = Date.now();
    const id = uid('conn');
    await db.run(
      'INSERT INTO connections (id, requester_id, receiver_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, req.user.id, receiverId, 'pending', now, now]
    );
    await createNotification(receiverId, 'connection_request', 'New connection request', `${req.user.full_name} wants to connect with you.`, {
      connectionId: id,
      fromId: req.user.id,
    });
    res.status(201).json({ id, status: 'pending' });
  })
);

router.post(
  '/connections/:id/respond',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { accept } = req.body || {};
    const conn = await db.get('SELECT * FROM connections WHERE id = ?', [req.params.id]);
    if (!conn || conn.receiver_id !== req.user.id) return res.status(404).json({ error: 'Request not found' });
    const status = accept ? 'accepted' : 'rejected';
    await db.run('UPDATE connections SET status = ?, updated_at = ? WHERE id = ?', [status, Date.now(), conn.id]);
    await db.run(
      "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND type = 'connection_request' AND meta_json LIKE ?",
      [req.user.id, `%${conn.id}%`]
    );
    if (accept) {
      await createNotification(
        conn.requester_id,
        'connection_accepted',
        'Connection accepted',
        `${req.user.full_name} accepted your connection request.`,
        { connectionId: conn.id, fromId: req.user.id }
      );
      await awardXpAndReputation(req.user.id, { xp: 10 });
      await awardXpAndReputation(conn.requester_id, { xp: 10 });
    }
    res.json({ ok: true, status });
  })
);

router.delete(
  '/connections/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const conn = await db.get('SELECT * FROM connections WHERE id = ?', [req.params.id]);
    if (!conn || (conn.requester_id !== req.user.id && conn.receiver_id !== req.user.id)) {
      return res.status(404).json({ error: 'Connection not found' });
    }
    await db.run('DELETE FROM connections WHERE id = ?', [conn.id]);
    res.json({ ok: true });
  })
);

module.exports = router;
