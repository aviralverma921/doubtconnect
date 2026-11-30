const express = require('express');
const multer = require('multer');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, UPLOAD_DIR, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { createNotification, awardXpAndReputation } = require('../gamification');
const { emitToUser } = require('../ws');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    cb(null, `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt', '.md'];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(ext));
  },
});

async function sanitizeDoubt(row, viewer) {
  const hideAuthor = Boolean(row.is_anonymous) && row.author_id !== viewer.id && viewer.role !== 'admin';
  const author = hideAuthor
    ? null
    : await db.get('SELECT id, full_name, avatar_url FROM users WHERE id = ?', [row.author_id]);
  const helper = row.helper_id
    ? await db.get('SELECT id, full_name, avatar_url FROM users WHERE id = ?', [row.helper_id])
    : null;
  const answer = await db.get('SELECT * FROM answers WHERE doubt_id = ? ORDER BY created_at DESC LIMIT 1', [row.id]);
  return {
    ...row,
    author_id: hideAuthor ? null : row.author_id,
    author_name: hideAuthor ? 'Anonymous Student' : author?.full_name || 'Student',
    helper_name: helper?.full_name || null,
    declined: JSON.parse(row.declined_json || '[]'),
    answer: answer || null,
  };
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { mine = '', status = '', subject = '', q = '', page = '1', limit = '20' } = req.query;
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.min(50, Math.max(1, Number(limit) || 20));
    const offset = (p - 1) * lim;

    let rows = await db.all('SELECT * FROM doubts ORDER BY created_at DESC');
    if (mine === '1') rows = rows.filter((r) => r.author_id === req.user.id);
    if (status) rows = rows.filter((r) => r.status === status);
    if (subject) rows = rows.filter((r) => r.subject.toLowerCase().includes(String(subject).toLowerCase()));
    if (q) {
      const ql = String(q).toLowerCase();
      rows = rows.filter((r) => `${r.title} ${r.body} ${r.subject} ${r.topic}`.toLowerCase().includes(ql));
    }

    const slice = rows.slice(offset, offset + lim);
    const doubts = await Promise.all(slice.map((r) => sanitizeDoubt(r, req.user)));
    res.json({ total: rows.length, page: p, limit: lim, doubts });
  })
);

router.post(
  '/',
  requireAuth,
  upload.single('attachment'),
  asyncHandler(async (req, res) => {
    const { subject, topic, title, body, stuckPoint = '', language = '', difficulty = 'Intermediate', isAnonymous = false } =
      req.body || {};
    if (!title || String(title).trim().length < 5 || !body || String(body).trim().length < 10) {
      return res.status(400).json({ error: 'Please provide a clear title (5+ chars) and description (10+ chars).' });
    }
    const id = uid('dbt');
    const now = Date.now();
    const attUrl = req.file ? `/uploads/${req.file.filename}` : '';
    const attName = req.file ? req.file.originalname : '';
    const anon = isAnonymous === true || isAnonymous === 'true' || isAnonymous === '1' ? 1 : 0;

    await db.run(
      `INSERT INTO doubts (
        id, author_id, subject, topic, title, body, stuck_point, language, difficulty, is_anonymous, attachment_url, attachment_name, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Matching', ?)`,
      [
        id,
        req.user.id,
        String(subject || 'General').trim(),
        String(topic || 'General').trim(),
        String(title).trim(),
        String(body).trim(),
        String(stuckPoint).trim(),
        String(language).trim(),
        String(difficulty).trim(),
        anon,
        attUrl,
        attName,
        now,
      ]
    );

    await awardXpAndReputation(req.user.id, { xp: 10, subject: String(subject || '').trim() || null });
    const row = await db.get('SELECT * FROM doubts WHERE id = ?', [id]);
    res.status(201).json({ doubt: await sanitizeDoubt(row, req.user) });
  })
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const row = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Doubt not found' });
    res.json({ doubt: await sanitizeDoubt(row, req.user) });
  })
);

router.get(
  '/:id/helpers',
  requireAuth,
  asyncHandler(async (req, res) => {
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });
    const declined = new Set(JSON.parse(doubt.declined_json || '[]'));
    const myProf = await db.get('SELECT college_name FROM user_profiles WHERE user_id = ?', [req.user.id]);

    const helpers = await db.all(
      `SELECT u.id, u.full_name, u.avatar_url, up.college_name, up.course, up.skills_json, up.langs_json,
              up.availability, up.is_verified_helper, ug.xp, ug.reputation, ug.level, ug.title, ug.doubts_solved
       FROM users u
       JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN user_gamification ug ON ug.user_id = u.id
       WHERE u.id != ? AND (u.role = 'helper' OR length(up.skills_json) > 2)`,
      [doubt.author_id]
    );

    const ranked = helpers
      .filter((h) => !declined.has(h.id))
      .map((h) => {
        const skills = JSON.parse(h.skills_json || '[]').map((s) => s.toLowerCase());
        const langs = JSON.parse(h.langs_json || '[]').map((l) => l.toLowerCase());
        const topicMatch = skills.some((s) => s.includes(doubt.topic.toLowerCase()) || doubt.subject.toLowerCase().includes(s))
          ? 1
          : 0.25;
        const langMatch = !doubt.language || langs.includes(doubt.language.toLowerCase()) ? 1 : 0.2;
        const availScore = { Available: 1, Busy: 0.4, Offline: 0.1 }[h.availability] || 0.2;
        const repScore = Math.min(1, (h.reputation || 0) / 100);
        const collegeBonus =
          myProf?.college_name && h.college_name.toLowerCase() === myProf.college_name.toLowerCase() ? 0.08 : 0;
        const pct = Math.min(
          99,
          Math.round(100 * (0.4 * topicMatch + 0.2 * langMatch + 0.15 * availScore + 0.15 * repScore + 0.1 * 0.7 + collegeBonus))
        );
        return {
          id: h.id,
          full_name: h.full_name,
          college_name: h.college_name,
          course: h.course,
          skills: JSON.parse(h.skills_json || '[]'),
          langs: JSON.parse(h.langs_json || '[]'),
          availability: h.availability,
          is_verified_helper: Boolean(h.is_verified_helper),
          reputation: h.reputation || 0,
          doubts_solved: h.doubts_solved || 0,
          matchPct: pct,
        };
      })
      .sort((a, b) => b.matchPct - a.matchPct);

    res.json({ helpers: ranked });
  })
);

router.post(
  '/:id/request',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { helperId } = req.body || {};
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt || doubt.author_id !== req.user.id) return res.status(404).json({ error: 'Doubt not found' });
    if (!helperId || helperId === req.user.id) return res.status(400).json({ error: 'Invalid helper' });

    await db.run("UPDATE doubts SET status = 'Help requested', helper_id = ? WHERE id = ?", [helperId, doubt.id]);
    await createNotification(helperId, 'help_request', 'New help request', `A peer needs help with: ${doubt.title}`, {
      doubtId: doubt.id,
    });
    res.json({ ok: true });
  })
);

router.post(
  '/:id/respond',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { accept } = req.body || {};
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt || doubt.helper_id !== req.user.id) return res.status(404).json({ error: 'Request not found' });

    if (accept) {
      await db.run("UPDATE doubts SET status = 'In progress' WHERE id = ?", [doubt.id]);
      const msgId = uid('msg');
      const now = Date.now();
      await db.run(
        'INSERT INTO messages (id, doubt_id, sender_id, recipient_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          msgId,
          doubt.id,
          req.user.id,
          doubt.author_id,
          'Hi! I accepted your request. Share where you are stuck and we will solve it together.',
          now,
        ]
      );
      await createNotification(
        doubt.author_id,
        'request_accepted',
        'Helper accepted!',
        `${req.user.full_name} accepted your doubt: ${doubt.title}`,
        { doubtId: doubt.id }
      );
    } else {
      const dec = JSON.parse(doubt.declined_json || '[]');
      dec.push(req.user.id);
      await db.run("UPDATE doubts SET status = 'Matching', helper_id = NULL, declined_json = ? WHERE id = ?", [
        JSON.stringify(dec),
        doubt.id,
      ]);
      await createNotification(doubt.author_id, 'request_declined', 'Helper unavailable', 'Please pick another helper for your doubt.', {
        doubtId: doubt.id,
      });
    }
    res.json({ ok: true });
  })
);

router.post(
  '/:id/resolve',
  requireAuth,
  asyncHandler(async (req, res) => {
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt || doubt.author_id !== req.user.id) return res.status(404).json({ error: 'Doubt not found' });
    if (doubt.status === 'Resolved') return res.json({ ok: true, alreadyResolved: true });

    const now = Date.now();
    await db.run("UPDATE doubts SET status = 'Resolved', resolved_at = ? WHERE id = ?", [now, doubt.id]);

    let unlocked = [];
    if (doubt.helper_id && doubt.helper_id !== doubt.author_id) {
      const distinctHelped = (
        await db.get("SELECT COUNT(DISTINCT author_id) AS c FROM doubts WHERE helper_id = ? AND status = 'Resolved'", [
          doubt.helper_id,
        ])
      ).c;
      await db.run('UPDATE user_gamification SET doubts_solved = doubts_solved + 1, students_helped = ? WHERE user_id = ?', [
        distinctHelped,
        doubt.helper_id,
      ]);
      unlocked = (await awardXpAndReputation(doubt.helper_id, { xp: 40, reputation: 10, subject: doubt.subject })) || [];
      await createNotification(
        doubt.helper_id,
        'doubt_resolved',
        'Doubt marked resolved!',
        `${doubt.title} was marked resolved (+40 XP, +10 Reputation).`,
        { doubtId: doubt.id }
      );
    }
    res.json({ ok: true, unlocked });
  })
);

router.post(
  '/:id/rate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rating, feedback = '' } = req.body || {};
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt || doubt.author_id !== req.user.id) return res.status(404).json({ error: 'Doubt not found' });
    if (doubt.status !== 'Resolved') return res.status(400).json({ error: 'Resolve the doubt before rating.' });

    const existing = await db.get('SELECT id FROM answers WHERE doubt_id = ?', [doubt.id]);
    if (existing) return res.status(409).json({ error: 'This doubt has already been rated.' });

    const safeRating = Math.max(1, Math.min(5, Number(rating) || 5));
    await db.run(
      'INSERT INTO answers (id, doubt_id, author_id, content, is_accepted, rating, feedback, created_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)',
      [uid('ans'), doubt.id, doubt.helper_id || req.user.id, String(feedback).slice(0, 500), safeRating, String(feedback).slice(0, 500), Date.now()]
    );

    if (doubt.helper_id && doubt.helper_id !== req.user.id) {
      const repBonus = safeRating >= 4 ? 15 : 5;
      await awardXpAndReputation(doubt.helper_id, { xp: 20, reputation: repBonus, subject: doubt.subject });
      await createNotification(
        doubt.helper_id,
        'rating_received',
        `Rated ${safeRating}/5!`,
        `You received a ${safeRating}/5 rating on "${doubt.title}" (+20 XP).`,
        { doubtId: doubt.id }
      );
    }
    res.status(201).json({ ok: true, rating: safeRating });
  })
);

router.get(
  '/:id/messages',
  requireAuth,
  asyncHandler(async (req, res) => {
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });
    if (doubt.author_id !== req.user.id && doubt.helper_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }
    const msgs = await db.all(
      `SELECT m.*, u.full_name AS sender_name FROM messages m
       JOIN users u ON u.id = m.sender_id WHERE m.doubt_id = ? ORDER BY m.created_at ASC`,
      [doubt.id]
    );
    res.json({
      messages: msgs.map((m) => ({
        ...m,
        sender_name:
          doubt.is_anonymous && m.sender_id === doubt.author_id && req.user.id !== doubt.author_id && req.user.role !== 'admin'
            ? 'Anonymous Student'
            : m.sender_name,
      })),
    });
  })
);

router.post(
  '/:id/messages',
  requireAuth,
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Message cannot be empty' });
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });
    if (doubt.author_id !== req.user.id && doubt.helper_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const recipientId = req.user.id === doubt.author_id ? doubt.helper_id : doubt.author_id;
    if (!recipientId) return res.status(400).json({ error: 'No helper assigned yet' });

    const id = uid('msg');
    const now = Date.now();
    await db.run('INSERT INTO messages (id, doubt_id, sender_id, recipient_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      doubt.id,
      req.user.id,
      recipientId,
      content.slice(0, 2000),
      now,
    ]);
    const payload = {
      id,
      doubt_id: doubt.id,
      sender_id: req.user.id,
      recipient_id: recipientId,
      content: content.slice(0, 2000),
      created_at: now,
      sender_name: doubt.is_anonymous && req.user.id === doubt.author_id ? 'Anonymous Student' : req.user.full_name,
    };
    emitToUser(recipientId, 'chat_message', payload);
    await createNotification(recipientId, 'message', 'New doubt message', `${payload.sender_name}: ${content.slice(0, 60)}`, {
      doubtId: doubt.id,
    });
    res.status(201).json({ message: payload });
  })
);

router.get(
  '/direct/threads',
  requireAuth,
  asyncHandler(async (req, res) => {
    const msgs = await db.all(
      `SELECT m.*, u1.full_name AS sender_name, u2.full_name AS recipient_name
       FROM messages m
       JOIN users u1 ON u1.id = m.sender_id
       JOIN users u2 ON u2.id = m.recipient_id
       WHERE m.doubt_id IS NULL AND (m.sender_id = ? OR m.recipient_id = ?)
       ORDER BY m.created_at ASC`,
      [req.user.id, req.user.id]
    );
    res.json({ messages: msgs });
  })
);

router.post(
  '/direct/send',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { recipientId, content } = req.body || {};
    const clean = String(content || '').trim();
    if (!recipientId || !clean) return res.status(400).json({ error: 'Recipient and message are required.' });
    const id = uid('msg');
    const now = Date.now();
    await db.run('INSERT INTO messages (id, doubt_id, sender_id, recipient_id, content, created_at) VALUES (?, NULL, ?, ?, ?, ?)', [
      id,
      req.user.id,
      recipientId,
      clean.slice(0, 2000),
      now,
    ]);
    const msg = {
      id,
      doubt_id: null,
      sender_id: req.user.id,
      recipient_id: recipientId,
      content: clean.slice(0, 2000),
      created_at: now,
      sender_name: req.user.full_name,
    };
    emitToUser(recipientId, 'direct_message', msg);
    await createNotification(recipientId, 'direct_message', `Message from ${req.user.full_name}`, clean.slice(0, 60), {
      fromId: req.user.id,
    });
    res.status(201).json({ message: msg });
  })
);

module.exports = router;
