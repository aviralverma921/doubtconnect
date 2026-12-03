const express = require('express');
const { db, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { awardXpAndReputation } = require('../gamification');
const { emitToUser } = require('../ws');
const { CURRENT_WHATS_NEW_VERSION, getCurrentReleaseId, getWhatsNewConfig } = require('../release');

const router = express.Router();

router.get(
  '/planner',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tasks = await db.all(
      'SELECT * FROM study_planner WHERE user_id = ? ORDER BY done ASC, due_date ASC, created_at DESC',
      [req.user.id]
    );
    res.json({ tasks });
  })
);

router.post(
  '/planner',
  requireAuth,
  asyncHandler(async (req, res) => {
    const title = String(req.body?.title || '').trim();
    const dueDate = String(req.body?.dueDate || '').trim();
    if (title.length < 2) return res.status(400).json({ error: 'Task title is required.' });
    const id = uid('tsk');
    await db.run('INSERT INTO study_planner (id, user_id, title, due_date, done, created_at) VALUES (?, ?, ?, ?, 0, ?)', [
      id,
      req.user.id,
      title.slice(0, 160),
      dueDate,
      Date.now(),
    ]);
    res.status(201).json({ task: await db.get('SELECT * FROM study_planner WHERE id = ?', [id]) });
  })
);

router.patch(
  '/planner/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const task = await db.get('SELECT * FROM study_planner WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    const nextDone = task.done ? 0 : 1;
    await db.run('UPDATE study_planner SET done = ? WHERE id = ?', [nextDone, task.id]);
    if (nextDone) await awardXpAndReputation(req.user.id, { xp: 5 });
    res.json({ ok: true, done: Boolean(nextDone) });
  })
);

router.delete(
  '/planner/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.run('DELETE FROM study_planner WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ ok: true });
  })
);

router.get(
  '/focus',
  requireAuth,
  asyncHandler(async (req, res) => {
    const weekAgo = Date.now() - 7 * 86400000;
    const sessions = await db.all(
      'SELECT * FROM focus_sessions WHERE user_id = ? AND created_at >= ? ORDER BY created_at DESC',
      [req.user.id, weekAgo]
    );
    res.json({ sessions });
  })
);

router.post(
  '/focus',
  requireAuth,
  asyncHandler(async (req, res) => {
    const mins = Math.max(1, Math.min(180, Math.round(Number(req.body?.minutes) || 25)));
    const id = uid('foc');
    await db.run('INSERT INTO focus_sessions (id, user_id, minutes, created_at) VALUES (?, ?, ?, ?)', [
      id,
      req.user.id,
      mins,
      Date.now(),
    ]);
    const unlocked = (await awardXpAndReputation(req.user.id, { xp: Math.min(30, mins) })) || [];
    res.status(201).json({ id, minutes: mins, unlocked });
  })
);

router.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const filter = String(req.query.filter || 'all').toLowerCase();
    const list = await db.all(
      `SELECT n.*,
              u.full_name AS sender_name,
              u.username AS sender_username,
              u.avatar_url AS sender_avatar,
              COALESCE(up.college_name, up.school_name, '') AS sender_college
       FROM notifications n
       LEFT JOIN users u ON u.id = n.sender_id
       LEFT JOIN user_profiles up ON up.user_id = n.sender_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC
       LIMIT 100`,
      [req.user.id]
    );

    const connIds = [];
    const parsed = list.map((n) => {
      const meta = (() => {
        try {
          return JSON.parse(n.meta_json || '{}');
        } catch {
          return {};
        }
      })();
      if (meta.connectionId) connIds.push(meta.connectionId);
      return { ...n, meta, is_read: Boolean(n.is_read) };
    });

    const connMap = new Map();
    if (connIds.length > 0) {
      const placeholders = connIds.map(() => '?').join(', ');
      const rows = await db.all(`SELECT id, status FROM connections WHERE id IN (${placeholders})`, connIds);
      for (const r of rows) connMap.set(r.id, r.status);
    }

    const enriched = parsed.map((n) => ({
      ...n,
      connection_status: n.meta?.connectionId ? connMap.get(n.meta.connectionId) || null : null,
    }));

    const unreadCount = enriched.filter((n) => !n.is_read).length;
    const filtered = enriched.filter((n) => {
      if (filter === 'unread') return !n.is_read;
      if (filter === 'messages') return n.type === 'direct_message' || n.type === 'message';
      if (filter === 'connections') return n.type === 'connection_request' || n.type === 'connection_accepted';
      if (filter === 'quizzes') return n.type === 'quiz_result' || n.type === 'challenge_invite' || n.type === 'challenge_won';
      return true;
    });

    res.json({ notifications: filtered, unreadCount });
  })
);

router.post(
  '/notifications/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id, ids } = req.body || {};
    if (Array.isArray(ids) && ids.length > 0) {
      const cleanIds = ids.map(String).slice(0, 100);
      const placeholders = cleanIds.map(() => '?').join(', ');
      await db.run(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id IN (${placeholders})`, [
        req.user.id,
        ...cleanIds,
      ]);
    } else if (id) {
      await db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
    } else {
      await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    }
    const unreadRow = await db.get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [
      req.user.id,
    ]);
    const unreadCount = Number(unreadRow?.c || 0);
    emitToUser(req.user.id, 'notifications_updated', { unreadCount });
    res.json({ ok: true, unreadCount });
  })
);

router.delete(
  '/notifications/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await db.get('SELECT id, user_id FROM notifications WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Notification not found' });
    if (existing.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    await db.run('DELETE FROM notifications WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    const unreadRow = await db.get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [
      req.user.id,
    ]);
    const unreadCount = Number(unreadRow?.c || 0);
    emitToUser(req.user.id, 'notifications_updated', { unreadCount });
    res.json({ ok: true, unreadCount });
  })
);

router.post(
  '/notifications/bulk-delete',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { ids, clearRead } = req.body || {};
    if (clearRead) {
      await db.run('DELETE FROM notifications WHERE user_id = ? AND is_read = 1', [req.user.id]);
    } else if (Array.isArray(ids) && ids.length > 0) {
      const cleanIds = ids.map(String).slice(0, 100);
      const placeholders = cleanIds.map(() => '?').join(', ');
      await db.run(`DELETE FROM notifications WHERE user_id = ? AND id IN (${placeholders})`, [req.user.id, ...cleanIds]);
    } else {
      return res.status(400).json({ error: 'Specify ids or clearRead: true.' });
    }
    const unreadRow = await db.get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [
      req.user.id,
    ]);
    const unreadCount = Number(unreadRow?.c || 0);
    emitToUser(req.user.id, 'notifications_updated', { unreadCount });
    res.json({ ok: true, unreadCount });
  })
);

async function getOrInitTour(userId) {
  let tour = await db.get('SELECT * FROM user_tours WHERE user_id = ?', [userId]);
  if (!tour) {
    await db.run(
      `INSERT INTO user_tours (user_id, onboarding_completed, onboarding_skipped, onboarding_step, last_seen_release, last_seen_whats_new_version, whats_new_skipped, updated_at)
       VALUES (?, 1, 0, 0, ?, '', 0, ?)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, getCurrentReleaseId(), Date.now()]
    );
    tour = await db.get('SELECT * FROM user_tours WHERE user_id = ?', [userId]);
  }
  return tour;
}

router.get(
  '/tour',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tour = await getOrInitTour(req.user.id);
    res.json({
      tour,
      whatsNew: getWhatsNewConfig(),
      currentRelease: getCurrentReleaseId(),
    });
  })
);

router.post(
  '/tour',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { action, step = 0, version } = req.body || {};
    const validActions = [
      'step_onboarding',
      'complete_onboarding',
      'skip_onboarding',
      'complete_whats_new',
      'skip_whats_new',
      'restart_onboarding',
    ];
    if (!validActions.includes(action)) {
      return res.status(400).json({ error: 'Invalid tour action.' });
    }

    await getOrInitTour(req.user.id);
    const now = Date.now();
    const rel = getCurrentReleaseId();
    const targetVersion = String(version || CURRENT_WHATS_NEW_VERSION).trim().slice(0, 64);

    if (action === 'step_onboarding') {
      const safeStep = Math.max(0, Math.min(30, Number(step) || 0));
      await db.run('UPDATE user_tours SET onboarding_step = ?, updated_at = ? WHERE user_id = ?', [
        safeStep,
        now,
        req.user.id,
      ]);
    } else if (action === 'complete_onboarding') {
      await db.run(
        `UPDATE user_tours
         SET onboarding_completed = 1, onboarding_skipped = 0, last_seen_release = ?, last_seen_whats_new_version = ?, updated_at = ?
         WHERE user_id = ?`,
        [rel, targetVersion, now, req.user.id]
      );
    } else if (action === 'skip_onboarding') {
      await db.run(
        `UPDATE user_tours
         SET onboarding_skipped = 1, onboarding_completed = 0, last_seen_release = ?, last_seen_whats_new_version = ?, updated_at = ?
         WHERE user_id = ?`,
        [rel, targetVersion, now, req.user.id]
      );
    } else if (action === 'complete_whats_new') {
      await db.run(
        `UPDATE user_tours
         SET last_seen_whats_new_version = ?, whats_new_skipped = 0, last_seen_release = ?, updated_at = ?
         WHERE user_id = ?`,
        [targetVersion, rel, now, req.user.id]
      );
    } else if (action === 'skip_whats_new') {
      await db.run(
        `UPDATE user_tours
         SET last_seen_whats_new_version = ?, whats_new_skipped = 1, last_seen_release = ?, updated_at = ?
         WHERE user_id = ?`,
        [targetVersion, rel, now, req.user.id]
      );
    } else if (action === 'restart_onboarding') {
      await db.run(
        `UPDATE user_tours
         SET onboarding_completed = 0, onboarding_skipped = 0, onboarding_step = 0, updated_at = ?
         WHERE user_id = ?`,
        [now, req.user.id]
      );
    }

    const tour = await db.get('SELECT * FROM user_tours WHERE user_id = ?', [req.user.id]);
    res.json({ ok: true, tour });
  })
);

module.exports = router;
