const express = require('express');
const { db, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { awardXpAndReputation } = require('../gamification');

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
    const list = await db.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [
      req.user.id,
    ]);
    res.json({
      notifications: list.map((n) => ({ ...n, meta: JSON.parse(n.meta_json || '{}'), is_read: Boolean(n.is_read) })),
    });
  })
);

router.post(
  '/notifications/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.body || {};
    if (id) {
      await db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
    } else {
      await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    }
    res.json({ ok: true });
  })
);

module.exports = router;
