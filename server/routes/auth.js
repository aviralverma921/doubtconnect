const express = require('express');
const crypto = require('node:crypto');
const { db, asyncHandler } = require('../db');
const {
  uid,
  hashPassword,
  verifyPassword,
  hashToken,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  verifyTelegramAuth,
} = require('../security');
const { isSmtpConfigured, sendMail } = require('../mailer');

const router = express.Router();
const APP_URL = () => process.env.APP_URL || 'http://localhost:3000';

const authHits = new Map();
function limitAuth(key, max, windowMs) {
  const now = Date.now();
  const list = (authHits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) return false;
  list.push(now);
  authHits.set(key, list);
  return true;
}

function normalizeInstName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function validatePostalCode(country, postalCode) {
  const code = String(postalCode || '').trim();
  if (!code) return { ok: false, error: 'Postal / PIN code is required.' };
  const c = String(country || '').trim().toLowerCase();
  if (c === 'india') {
    if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Indian PIN code must be exactly 6 digits.' };
    return { ok: true };
  }
  if (c === 'united states' || c === 'usa' || c === 'us') {
    if (!/^\d{5}(-\d{4})?$/.test(code)) return { ok: false, error: 'US ZIP code must be 5 digits (or ZIP+4).' };
    return { ok: true };
  }
  if (c === 'united kingdom' || c === 'uk') {
    if (!/^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i.test(code)) return { ok: false, error: 'Invalid UK postcode format.' };
    return { ok: true };
  }
  if (c === 'canada') {
    if (!/^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i.test(code)) return { ok: false, error: 'Invalid Canadian postal code (e.g. K1A 0B1).' };
    return { ok: true };
  }
  if (!/^[A-Za-z0-9\s-]{3,12}$/.test(code)) {
    return { ok: false, error: 'Postal code must be 3-12 alphanumeric characters.' };
  }
  return { ok: true };
}

async function ensureProfileAndGamification(userId, opts = {}) {
  const now = Date.now();
  let collegeId = opts.institutionId || null;
  const instName = (opts.collegeName || opts.schoolName || opts.universityName || '').trim().replace(/\s+/g, ' ');
  const instCategory =
    opts.educationLevel === 'School Student'
      ? 'school'
      : opts.educationLevel === 'University Student'
        ? 'university'
        : 'college';

  if (collegeId) {
    const byId = await db.get('SELECT id FROM colleges WHERE id = ?', [collegeId]);
    if (!byId) collegeId = null;
  }

  if (!collegeId && instName) {
    const norm = normalizeInstName(instName);
    const existingCol = await db.get(
      'SELECT id FROM colleges WHERE normalized_name = ? OR LOWER(name) = LOWER(?)',
      [norm, instName]
    );
    if (existingCol) {
      collegeId = existingCol.id;
    } else {
      collegeId = uid('col');
      await db.run(
        `INSERT INTO colleges (id, name, normalized_name, university, city, state, country, category, verified, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          collegeId,
          instName,
          norm,
          (opts.universityName || '').trim(),
          (opts.city || '').trim(),
          (opts.state || '').trim(),
          (opts.country || '').trim(),
          instCategory,
          now,
        ]
      );
    }
  }

  const prof = await db.get('SELECT user_id FROM user_profiles WHERE user_id = ?', [userId]);
  if (!prof) {
    const skillsArr = Array.isArray(opts.skills)
      ? opts.skills
      : String(opts.skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const interestsArr = Array.isArray(opts.interests)
      ? opts.interests
      : String(opts.interests || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const langsArr = opts.preferredLanguage ? [String(opts.preferredLanguage).trim()] : [];

    await db.run(
      `INSERT INTO user_profiles (
        user_id, college_id, college_name, university_name, school_name, education_level,
        city, district, state, country, postal_code, address,
        course, stream_branch, department, degree, academic_year, semester, graduation_year, student_id_card,
        preferred_language, interests_json, bio, skills_json, langs_json, last_seen_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        collegeId,
        (opts.collegeName || '').trim(),
        (opts.universityName || '').trim(),
        (opts.schoolName || '').trim(),
        (opts.educationLevel || '').trim(),
        (opts.city || '').trim(),
        (opts.district || '').trim(),
        (opts.state || '').trim(),
        (opts.country || '').trim(),
        (opts.postalCode || '').trim(),
        (opts.address || '').trim(),
        (opts.course || '').trim(),
        (opts.streamBranch || '').trim(),
        (opts.department || '').trim(),
        (opts.degree || '').trim(),
        (opts.academicYear || '').trim(),
        (opts.semester || '').trim(),
        (opts.graduationYear || '').trim(),
        (opts.studentIdCard || '').trim(),
        (opts.preferredLanguage || '').trim(),
        JSON.stringify(interestsArr.slice(0, 20)),
        String(opts.bio || '').trim().slice(0, 500),
        JSON.stringify(skillsArr.slice(0, 20)),
        JSON.stringify(langsArr),
        now,
      ]
    );
  }
  const gam = await db.get('SELECT user_id FROM user_gamification WHERE user_id = ?', [userId]);
  if (!gam) {
    await db.run('INSERT INTO user_gamification (user_id, last_active_date) VALUES (?, ?)', [
      userId,
      new Date().toISOString().slice(0, 10),
    ]);
  }
}

const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const OTP_HOURLY_LIMIT = 5;
const OTP_MAX_ATTEMPTS = 5;

async function issueOtpToken(userId, email, type, { skipLimits = false } = {}) {
  const cleanEmail = String(email).trim().toLowerCase();
  const rawToken = crypto.randomBytes(24).toString('hex');
  const code = String(crypto.randomInt(100000, 999999));
  const now = Date.now();
  const expiresAt = now + OTP_EXPIRY_MS;

  return db.transaction(async (tx) => {
    if (db.isPg) {
      await tx.get('SELECT pg_advisory_xact_lock(hashtext(?))', [`otp_issue:${type}:${cleanEmail}`]);
    }

    if (!skipLimits) {
      const latest = await tx.get(
        'SELECT created_at FROM auth_tokens WHERE email = ? AND type = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1',
        [cleanEmail, type, now - OTP_COOLDOWN_MS]
      );
      if (latest) {
        const retryAfter = Math.max(1, Math.ceil((latest.created_at + OTP_COOLDOWN_MS - now) / 1000));
        return {
          limited: true,
          status: 429,
          retryAfter,
          error: `Please wait ${retryAfter} seconds before requesting another OTP.`,
        };
      }

      const hourly = await tx.get(
        'SELECT COUNT(*) AS c FROM auth_tokens WHERE email = ? AND type = ? AND created_at > ?',
        [cleanEmail, type, now - 60 * 60 * 1000]
      );
      if ((hourly?.c || 0) >= OTP_HOURLY_LIMIT) {
        return {
          limited: true,
          status: 429,
          retryAfter: 3600,
          error: 'Too many OTP requests. Maximum 5 requests per hour allowed. Please try again later.',
        };
      }
    }

    // Invalidate all previous unused OTPs so only the latest OTP remains valid
    await tx.run('UPDATE auth_tokens SET used_at = ? WHERE email = ? AND type = ? AND used_at IS NULL', [
      now,
      cleanEmail,
      type,
    ]);

    await tx.run(
      `INSERT INTO auth_tokens (id, user_id, email, type, token_hash, code_hash, attempts, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [uid('tok'), userId, cleanEmail, type, hashToken(rawToken), hashToken(code), expiresAt, now]
    );

    return { limited: false, rawToken, code, expiresAt, cooldownSeconds: 60 };
  });
}

async function verifyOtpToken({ email, code, token, type }) {
  const now = Date.now();
  const cleanEmail = email ? String(email).trim().toLowerCase() : '';
  const cleanCode = code ? String(code).trim() : '';

  return db.transaction(async (tx) => {
    if (db.isPg) {
      await tx.get('SELECT pg_advisory_xact_lock(hashtext(?))', [`otp_verify:${type}:${cleanEmail || token || ''}`]);
    }

    if (token) {
      const row = await tx.get(
        'SELECT * FROM auth_tokens WHERE type = ? AND token_hash = ? AND used_at IS NULL AND expires_at > ?',
        [type, hashToken(token), now]
      );
      if (!row) return { ok: false, status: 400, error: 'Invalid or expired verification link.' };
      await tx.run('UPDATE auth_tokens SET used_at = ? WHERE id = ?', [now, row.id]);
      return { ok: true, row };
    }

    if (!cleanEmail || !cleanCode) {
      return { ok: false, status: 400, error: 'Email and OTP code are required.' };
    }

    // Only the latest unused OTP is valid
    const row = await tx.get(
      'SELECT * FROM auth_tokens WHERE type = ? AND email = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1',
      [type, cleanEmail]
    );
    if (!row || row.expires_at <= now) {
      return { ok: false, status: 400, error: 'Invalid or expired OTP.' };
    }
    if ((row.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      await tx.run('UPDATE auth_tokens SET used_at = ? WHERE id = ?', [now, row.id]);
      return {
        ok: false,
        status: 429,
        error: 'Maximum verification attempts (5) exceeded. Please request a new OTP.',
      };
    }

    const expectedBuf = Buffer.from(row.code_hash, 'hex');
    const actualBuf = Buffer.from(hashToken(cleanCode), 'hex');
    const match = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!match) {
      const nextAttempts = (row.attempts || 0) + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await tx.run('UPDATE auth_tokens SET attempts = ?, used_at = ? WHERE id = ?', [nextAttempts, now, row.id]);
        return {
          ok: false,
          status: 429,
          error: 'Maximum verification attempts (5) exceeded. Please request a new OTP.',
        };
      }
      await tx.run('UPDATE auth_tokens SET attempts = ? WHERE id = ?', [nextAttempts, row.id]);
      return {
        ok: false,
        status: 400,
        error: `Invalid OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      };
    }

    await tx.run('UPDATE auth_tokens SET used_at = ? WHERE id = ?', [now, row.id]);
    return { ok: true, row };
  });
}

router.get('/providers', (_req, res) => {
  res.json({
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME),
    telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || '',
    smtp: isSmtpConfigured(),
    ai: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
  });
});

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    if (!req.user) return res.json({ user: null });
    const profile = await db.get('SELECT * FROM user_profiles WHERE user_id = ?', [req.user.id]);
    const gamification = await db.get('SELECT * FROM user_gamification WHERE user_id = ?', [req.user.id]);
    const unreadRow = await db.get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [
      req.user.id,
    ]);
    res.json({ user: req.user, profile, gamification, unreadNotifications: unreadRow?.c || 0 });
  })
);

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const {
      fullName,
      username,
      email,
      mobileCountryCode = '',
      mobileNumber = '',
      dateOfBirth = '',
      avatarUrl = '',
      password,
      confirmPassword,
      educationLevel = 'College Student',
      schoolName = '',
      college = '',
      university = '',
      institutionId = '',
      city = '',
      district = '',
      state = '',
      country = '',
      postalCode = '',
      address = '',
      course = '',
      streamBranch = '',
      department = '',
      degree = '',
      academicYear = '',
      semester = '',
      graduationYear = '',
      studentIdCard = '',
      preferredLanguage = '',
      skills = [],
      interests = [],
      bio = '',
      role,
      termsAccepted,
    } = req.body || {};

    if (!fullName || String(fullName).trim().length < 2) {
      return res.status(400).json({ error: 'Full name is required (at least 2 characters).' });
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    const cleanUsername = username !== undefined && String(username).trim() !== '' ? String(username).trim() : null;
    if (cleanUsername !== null && !/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username must be 3-24 characters (letters, numbers, underscores).' });
    }
    const cleanMobile = String(mobileNumber || '').trim();
    if (cleanMobile && !/^\d{6,15}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Mobile number must be 6-15 digits.' });
    }
    if (!password || String(password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (!termsAccepted) {
      return res.status(400).json({ error: 'You must accept the Terms and Conditions.' });
    }

    if (educationLevel === 'School Student') {
      if (!schoolName || !academicYear) {
        return res.status(400).json({ error: 'School name and class are required for school students.' });
      }
    } else if (educationLevel === 'College Student' || educationLevel === 'University Student') {
      if ((!college && !university && !institutionId) || !course || !academicYear) {
        return res.status(400).json({ error: 'Institution, course, and academic year are required.' });
      }
    }

    if (country && postalCode) {
      const pcCheck = validatePostalCode(country, postalCode);
      if (!pcCheck.ok) return res.status(400).json({ error: pcCheck.error });
    }

    const safeRole = role === 'helper' ? 'helper' : 'student';

    const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    if (cleanUsername) {
      const existingUn = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [cleanUsername]);
      if (existingUn) {
        return res.status(409).json({ error: 'This username is already taken. Please choose another.' });
      }
    }

    const now = Date.now();
    const userId = uid(safeRole[0]);
    const pwHash = hashPassword(String(password));

    await db.run(
      `INSERT INTO users (id, email, username, password_hash, full_name, mobile_country_code, mobile_number, date_of_birth, role, provider, email_verified, avatar_url, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'email', 0, ?, ?, ?)`,
      [
        userId,
        cleanEmail,
        cleanUsername,
        pwHash,
        String(fullName).trim(),
        String(mobileCountryCode || '').trim(),
        cleanMobile,
        String(dateOfBirth || '').trim(),
        safeRole,
        String(avatarUrl || '').trim(),
        now,
        now,
      ]
    );

    await ensureProfileAndGamification(userId, {
      institutionId,
      collegeName: college || (educationLevel === 'School Student' ? schoolName : university),
      universityName: university,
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
      studentIdCard,
      preferredLanguage,
      skills,
      interests,
      bio,
    });

    const { rawToken, code } = await issueOtpToken(userId, cleanEmail, 'verify_email', { skipLimits: true });
    const verifyUrl = `${APP_URL()}/verify-email?token=${rawToken}`;
    const mailResult = await sendMail({
      to: cleanEmail,
      subject: 'Verify your DoubtConnect email',
      text: `Welcome to DoubtConnect! Your verification OTP is ${code} (expires in 5 minutes), or open: ${verifyUrl}`,
      html: `<p>Welcome to <strong>DoubtConnect</strong>!</p><p>Your verification OTP is: <strong>${code}</strong> (expires in 5 minutes).</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
    }).catch((err) => ({ sent: false, configured: true, reason: err.message }));

    setSessionCookie(res, userId, false);
    const user = await db.get(
      'SELECT id, email, full_name, role, provider, email_verified, avatar_url, created_at FROM users WHERE id = ?',
      [userId]
    );
    res.status(201).json({
      user,
      emailSent: mailResult.sent,
      smtpConfigured: isSmtpConfigured(),
      cooldownSeconds: 60,
      mailMessage: mailResult.sent ? 'Verification OTP sent. Please check your inbox.' : mailResult.reason,
    });
  })
);

router.post(
  '/verify-email',
  asyncHandler(async (req, res) => {
    const { email, code, token } = req.body || {};
    const result = await verifyOtpToken({ email, code, token, type: 'verify_email' });
    if (!result.ok) return res.status(result.status).json({ error: result.error });

    await db.run('UPDATE users SET email_verified = 1 WHERE id = ?', [result.row.user_id]);
    setSessionCookie(res, result.row.user_id, false);
    const user = await db.get(
      'SELECT id, email, full_name, role, provider, email_verified, avatar_url, created_at FROM users WHERE id = ?',
      [result.row.user_id]
    );
    res.json({ ok: true, user });
  })
);

router.post(
  '/resend-verification',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.user.email_verified) return res.json({ ok: true, alreadyVerified: true });
    const issued = await issueOtpToken(req.user.id, req.user.email, 'verify_email');
    if (issued.limited) {
      return res.status(issued.status).json({ error: issued.error, retryAfter: issued.retryAfter });
    }
    const verifyUrl = `${APP_URL()}/verify-email?token=${issued.rawToken}`;
    const mailResult = await sendMail({
      to: req.user.email,
      subject: 'DoubtConnect verification OTP',
      text: `Your new verification OTP is ${issued.code} (expires in 5 minutes), or open: ${verifyUrl}`,
    }).catch((err) => ({ sent: false, configured: true, reason: err.message }));

    res.json({
      ok: true,
      emailSent: mailResult.sent,
      cooldownSeconds: issued.cooldownSeconds,
      mailMessage: mailResult.reason || 'Verification OTP sent.',
    });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password, rememberMe } = req.body || {};
    if (!limitAuth(`login:${req.ip}`, 20, 5 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many login attempts. Try again shortly.' });
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const user = await db.get('SELECT * FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (!user || !user.password_hash || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const now = Date.now();
    await db.run('UPDATE users SET last_login_at = ? WHERE id = ?', [now, user.id]);
    await db.run('UPDATE user_profiles SET online_status = 1, last_seen_at = ? WHERE user_id = ?', [now, user.id]);
    setSessionCookie(res, user.id, Boolean(rememberMe));
    const safeUser = await db.get(
      'SELECT id, email, full_name, role, provider, email_verified, avatar_url, created_at FROM users WHERE id = ?',
      [user.id]
    );
    res.json({ user: safeUser });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    if (req.user) {
      await db.run('UPDATE user_profiles SET online_status = 0, last_seen_at = ? WHERE user_id = ?', [
        Date.now(),
        req.user.id,
      ]);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  })
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!limitAuth(`reset_cd:${cleanEmail}`, 1, OTP_COOLDOWN_MS)) {
      return res.status(429).json({
        error: 'Please wait 60 seconds before requesting another password reset OTP.',
        retryAfter: 60,
      });
    }
    if (!limitAuth(`reset_hr:${req.ip}:${cleanEmail}`, OTP_HOURLY_LIMIT, 60 * 60 * 1000)) {
      return res.status(429).json({
        error: 'Too many password reset requests. Maximum 5 requests per hour allowed.',
        retryAfter: 3600,
      });
    }
    const genericMsg = 'If an account is registered with that email, a password reset OTP has been sent.';
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.json({ ok: true, message: genericMsg, cooldownSeconds: 60 });
    }
    const user = await db.get('SELECT id, email FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (!user) {
      return res.json({ ok: true, message: genericMsg, smtpConfigured: isSmtpConfigured(), cooldownSeconds: 60 });
    }
    const issued = await issueOtpToken(user.id, user.email, 'reset_password');
    if (issued.limited) {
      return res.status(issued.status).json({ error: issued.error, retryAfter: issued.retryAfter });
    }
    const resetUrl = `${APP_URL()}/reset-password?token=${issued.rawToken}`;
    const mailResult = await sendMail({
      to: user.email,
      subject: 'Reset your DoubtConnect password',
      text: `Your password reset OTP is ${issued.code} (valid for 5 minutes, single-use), or open: ${resetUrl}`,
    }).catch(() => ({ sent: false }));

    res.json({
      ok: true,
      cooldownSeconds: issued.cooldownSeconds,
      message: mailResult.sent
        ? genericMsg
        : `${genericMsg} (Note: SMTP is not configured in .env, so no email could be dispatched.)`,
      smtpConfigured: isSmtpConfigured(),
    });
  })
);

router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const { email, code, token, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    const result = await verifyOtpToken({ email, code, token, type: 'reset_password' });
    if (!result.ok) return res.status(result.status).json({ error: result.error });

    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(String(newPassword)), result.row.user_id]);
    res.json({ ok: true, message: 'Password has been reset successfully.' });
  })
);

router.get('/google', (_req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({
      error: 'Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_CALLBACK_URL in .env.',
    });
  }
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000 });
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_CALLBACK_URL || `${APP_URL()}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    try {
      const { code, state } = req.query;
      const cookies = parseCookies(req);
      res.clearCookie('oauth_state');
      if (!code || !state || !cookies.oauth_state || cookies.oauth_state !== String(state)) {
        return res.redirect('/login?error=oauth_state_invalid');
      }
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(code),
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: process.env.GOOGLE_CALLBACK_URL || `${APP_URL()}/api/auth/google/callback`,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) return res.redirect('/login?error=google_token_failed');

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const g = await profileRes.json();
      if (!g.email) return res.redirect('/login?error=google_no_email');

      const now = Date.now();
      let user = await db.get('SELECT * FROM users WHERE LOWER(email) = ?', [g.email.toLowerCase()]);
      if (!user) {
        const userId = uid('s');
        await db.run(
          `INSERT INTO users (id, email, full_name, role, provider, provider_id, email_verified, avatar_url, created_at, last_login_at)
           VALUES (?, ?, ?, 'student', 'google', ?, 1, ?, ?, ?)`,
          [userId, g.email.toLowerCase(), g.name || g.email.split('@')[0], String(g.id), g.picture || '', now, now]
        );
        await ensureProfileAndGamification(userId);
        user = { id: userId };
      } else {
        await db.run(
          "UPDATE users SET last_login_at = ?, email_verified = 1, avatar_url = COALESCE(NULLIF(avatar_url, ''), ?) WHERE id = ?",
          [now, g.picture || '', user.id]
        );
        await ensureProfileAndGamification(user.id);
      }
      setSessionCookie(res, user.id, true);
      res.redirect('/dashboard');
    } catch {
      res.redirect('/login?error=google_oauth_error');
    }
  })
);

router.get('/github', (_req, res) => {
  if (!process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
    return res.status(503).json({
      error: 'GitHub OAuth is not configured. Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, and GITHUB_CALLBACK_URL in .env.',
    });
  }
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000 });
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: process.env.GITHUB_CALLBACK_URL || `${APP_URL()}/api/auth/github/callback`,
    scope: 'read:user user:email',
    state,
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

router.get(
  '/github/callback',
  asyncHandler(async (req, res) => {
    try {
      const { code, state } = req.query;
      const cookies = parseCookies(req);
      res.clearCookie('oauth_state');
      if (!code || !state || !cookies.oauth_state || cookies.oauth_state !== String(state)) {
        return res.redirect('/login?error=oauth_state_invalid');
      }
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code: String(code),
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) return res.redirect('/login?error=github_token_failed');

      const ghHeaders = { Authorization: `Bearer ${tokenData.access_token}`, 'User-Agent': 'DoubtConnect' };
      const ghUser = await (await fetch('https://api.github.com/user', { headers: ghHeaders })).json();
      let email = ghUser.email;
      if (!email) {
        const emails = await (await fetch('https://api.github.com/user/emails', { headers: ghHeaders })).json();
        const primary = Array.isArray(emails) ? emails.find((e) => e.primary && e.verified) || emails[0] : null;
        email = primary?.email;
      }
      if (!email) return res.redirect('/login?error=github_no_email');

      const now = Date.now();
      let user = await db.get(
        "SELECT * FROM users WHERE LOWER(email) = ? OR (provider = 'github' AND provider_id = ?)",
        [email.toLowerCase(), String(ghUser.id)]
      );
      if (!user) {
        const userId = uid('s');
        await db.run(
          `INSERT INTO users (id, email, full_name, role, provider, provider_id, email_verified, avatar_url, created_at, last_login_at)
           VALUES (?, ?, ?, 'student', 'github', ?, 1, ?, ?, ?)`,
          [userId, email.toLowerCase(), ghUser.name || ghUser.login, String(ghUser.id), ghUser.avatar_url || '', now, now]
        );
        await ensureProfileAndGamification(userId);
        user = { id: userId };
      } else {
        await db.run('UPDATE users SET last_login_at = ?, email_verified = 1 WHERE id = ?', [now, user.id]);
        await ensureProfileAndGamification(user.id);
      }
      setSessionCookie(res, user.id, true);
      res.redirect('/dashboard');
    } catch {
      res.redirect('/login?error=github_oauth_error');
    }
  })
);

async function upsertTelegramUser(payload) {
  const now = Date.now();
  const tgId = String(payload.id);
  const fullName =
    [payload.first_name, payload.last_name].filter(Boolean).join(' ').trim() ||
    (payload.username ? String(payload.username).trim() : '') ||
    `Telegram User ${tgId}`;
  const photoUrl = payload.photo_url ? String(payload.photo_url).trim() : '';
  const candidateUsername =
    payload.username && /^[a-zA-Z0-9_]{3,24}$/.test(String(payload.username).trim())
      ? String(payload.username).trim()
      : null;

  let user = await db.get(
    "SELECT * FROM users WHERE telegram_id = ? OR (provider = 'telegram' AND provider_id = ?)",
    [tgId, tgId]
  );
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    const userId = uid('s');
    let safeUsername = null;
    if (candidateUsername) {
      const taken = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [candidateUsername]);
      if (!taken) safeUsername = candidateUsername;
    }
    await db.run(
      `INSERT INTO users (id, email, username, full_name, role, provider, provider_id, telegram_id, email_verified, avatar_url, created_at, last_login_at)
       VALUES (?, NULL, ?, ?, 'student', 'telegram', ?, ?, 1, ?, ?, ?)`,
      [userId, safeUsername, fullName, tgId, tgId, photoUrl, now, now]
    );
    await ensureProfileAndGamification(userId);
    user = { id: userId };
  } else {
    let usernameToSet = user.username || null;
    if (!usernameToSet && candidateUsername) {
      const taken = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?', [
        candidateUsername,
        user.id,
      ]);
      if (!taken) usernameToSet = candidateUsername;
    }
    await db.run(
      `UPDATE users SET
        last_login_at = ?,
        telegram_id = COALESCE(telegram_id, ?),
        username = COALESCE(username, ?),
        avatar_url = CASE WHEN ? != '' THEN ? ELSE avatar_url END
       WHERE id = ?`,
      [now, tgId, usernameToSet, photoUrl, photoUrl, user.id]
    );
    await ensureProfileAndGamification(user.id);
  }

  const safeUser = await db.get(
    'SELECT id, email, username, full_name, role, provider, telegram_id, email_verified, avatar_url, created_at FROM users WHERE id = ?',
    [user.id]
  );
  const prof = await db.get('SELECT college_name, school_name, course FROM user_profiles WHERE user_id = ?', [user.id]);
  const needsOnboarding = !prof?.college_name && !prof?.school_name && !prof?.course;
  return { user: safeUser, isNewUser, needsOnboarding };
}

router.get(
  '/telegram/callback',
  asyncHandler(async (req, res) => {
    if (!limitAuth(`tg_login:${req.ip}`, 20, 5 * 60 * 1000)) {
      return res.redirect('/login?error=telegram_rate_limited');
    }
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.redirect('/login?error=telegram_not_configured');
    }
    const payload = req.query || {};
    if (!verifyTelegramAuth(payload, botToken)) {
      return res.redirect('/login?error=telegram_auth_failed');
    }
    const result = await upsertTelegramUser(payload);
    setSessionCookie(res, result.user.id, true);
    res.redirect('/dashboard');
  })
);

router.post(
  '/telegram',
  asyncHandler(async (req, res) => {
    if (!limitAuth(`tg_login:${req.ip}`, 20, 5 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many Telegram login attempts. Please wait and try again.' });
    }
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.status(503).json({
        error: 'Telegram Login is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME in .env.',
      });
    }
    const payload = req.body || {};
    if (!verifyTelegramAuth(payload, botToken)) {
      return res.status(401).json({ error: 'Invalid, incomplete, or expired Telegram authentication payload.' });
    }
    const result = await upsertTelegramUser(payload);
    setSessionCookie(res, result.user.id, true);
    res.json(result);
  })
);

async function linkTelegramToUser(userId, payload) {
  const tgId = String(payload.id);
  const photoUrl = payload.photo_url ? String(payload.photo_url).trim() : '';

  // Prevent linking one Telegram account to multiple users or taking over another account
  const conflict = await db.get(
    "SELECT id FROM users WHERE (telegram_id = ? OR (provider = 'telegram' AND provider_id = ?)) AND id != ?",
    [tgId, tgId, userId]
  );
  if (conflict) {
    return { status: 409, error: 'This Telegram account is already linked to another user.' };
  }

  const current = await db.get('SELECT telegram_id FROM users WHERE id = ?', [userId]);
  if (current?.telegram_id && current.telegram_id !== tgId) {
    return { status: 409, error: 'Your account is already linked to a different Telegram account.' };
  }

  await db.run(
    "UPDATE users SET telegram_id = ?, avatar_url = CASE WHEN avatar_url = '' AND ? != '' THEN ? ELSE avatar_url END WHERE id = ?",
    [tgId, photoUrl, photoUrl, userId]
  );

  const safeUser = await db.get(
    'SELECT id, email, username, full_name, role, provider, telegram_id, email_verified, avatar_url, created_at FROM users WHERE id = ?',
    [userId]
  );
  return { status: 200, user: safeUser };
}

router.get(
  '/telegram/link-callback',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!limitAuth(`tg_link:${req.user.id}`, 10, 5 * 60 * 1000)) {
      return res.redirect('/settings?error=telegram_rate_limited');
    }
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.redirect('/settings?error=telegram_not_configured');
    }
    const payload = req.query || {};
    if (!verifyTelegramAuth(payload, botToken)) {
      return res.redirect('/settings?error=telegram_auth_failed');
    }
    const result = await linkTelegramToUser(req.user.id, payload);
    if (result.error) {
      return res.redirect('/settings?error=telegram_link_conflict');
    }
    res.redirect('/settings?telegram_linked=1');
  })
);

router.post(
  '/telegram/link',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!limitAuth(`tg_link:${req.user.id}`, 10, 5 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many linking attempts. Please wait and try again.' });
    }
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.status(503).json({
        error: 'Telegram Login is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME in .env.',
      });
    }
    const payload = req.body || {};
    if (!verifyTelegramAuth(payload, botToken)) {
      return res.status(401).json({ error: 'Invalid, incomplete, or expired Telegram authentication payload.' });
    }

    const result = await linkTelegramToUser(req.user.id, payload);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({ ok: true, user: result.user });
  })
);

module.exports = router;
