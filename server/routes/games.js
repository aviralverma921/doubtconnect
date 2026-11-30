const express = require('express');
const { db, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { awardXpAndReputation, createNotification } = require('../gamification');

const router = express.Router();

const DAILY_MISSION_TARGET = 3;
const lastSubmit = new Map();

router.get(
  '/stats',
  requireAuth,
  asyncHandler(async (req, res) => {
    const bests = await db.all(
      `SELECT game_slug, MAX(score) AS best_score, COUNT(*) AS plays, AVG(accuracy) AS avg_accuracy
       FROM game_scores WHERE user_id = ? GROUP BY game_slug`,
      [req.user.id]
    );

    const recent = await db.all('SELECT * FROM game_scores WHERE user_id = ? ORDER BY created_at DESC LIMIT 15', [
      req.user.id,
    ]);

    const todayStart = new Date().setHours(0, 0, 0, 0);
    const todayPlays = (
      await db.get('SELECT COUNT(*) AS c FROM game_scores WHERE user_id = ? AND created_at >= ?', [
        req.user.id,
        todayStart,
      ])
    ).c;
    const dailyDone =
      (
        await db.get('SELECT COUNT(*) AS c FROM game_scores WHERE user_id = ? AND is_daily = 1 AND created_at >= ?', [
          req.user.id,
          todayStart,
        ])
      ).c > 0;

    res.json({
      bests,
      recent,
      dailyChallengeCompleted: dailyDone,
      dailyMissions: {
        gamesPlayedToday: todayPlays,
        target: DAILY_MISSION_TARGET,
        completed: todayPlays >= DAILY_MISSION_TARGET,
      },
    });
  })
);

router.post(
  '/submit',
  requireAuth,
  asyncHandler(async (req, res) => {
    const now = Date.now();
    const prev = lastSubmit.get(req.user.id) || 0;
    if (now - prev < 3000) {
      return res.status(429).json({ error: 'Please wait a moment before submitting another score.' });
    }
    lastSubmit.set(req.user.id, now);

    const { gameSlug, category = '', difficulty = 'beginner', score = 0, accuracy = 100, durationSec = 0, isDaily = false } =
      req.body || {};
    const validSlugs = ['memory-challenge', 'formula-master', 'quick-maths', 'logic-master', 'coding-challenge', 'quiz-arena'];
    if (!validSlugs.includes(gameSlug)) {
      return res.status(400).json({ error: 'Invalid game slug' });
    }

    const safeScore = Math.max(0, Math.min(2000, Math.round(Number(score) || 0)));
    const safeAcc = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)));
    const safeDur = Math.max(1, Math.min(3600, Math.round(Number(durationSec) || 10)));

    const diffMult = difficulty === 'advanced' ? 1.5 : difficulty === 'intermediate' ? 1.25 : 1;
    const baseXp = Math.min(80, Math.round((safeScore / 15 + safeAcc * 0.25) * diffMult));
    const dailyBonus = isDaily ? 30 : 0;
    const xpAwarded = Math.max(5, Math.min(120, baseXp + dailyBonus));

    const id = uid('gs');
    await db.run(
      `INSERT INTO game_scores (id, user_id, game_slug, category, difficulty, score, accuracy, duration_sec, xp_awarded, is_daily, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, gameSlug, String(category), String(difficulty), safeScore, safeAcc, safeDur, xpAwarded, isDaily ? 1 : 0, now]
    );

    await db.run('UPDATE user_gamification SET games_completed = games_completed + 1 WHERE user_id = ?', [req.user.id]);
    if (gameSlug === 'formula-master') {
      if (safeAcc >= 70) {
        await db.run('UPDATE user_gamification SET formula_streak = formula_streak + 1 WHERE user_id = ?', [req.user.id]);
      } else {
        await db.run('UPDATE user_gamification SET formula_streak = 0 WHERE user_id = ?', [req.user.id]);
      }
    }
    if (gameSlug === 'quiz-arena') {
      if (safeAcc >= 80) {
        await db.run('UPDATE user_gamification SET quizzes_won = quizzes_won + 1, quiz_streak = quiz_streak + 1 WHERE user_id = ?', [
          req.user.id,
        ]);
      } else {
        await db.run('UPDATE user_gamification SET quiz_streak = 0 WHERE user_id = ?', [req.user.id]);
      }
    }

    const subjectMap = {
      'quick-maths': 'Mathematics',
      'formula-master': category || 'Mathematics',
      'coding-challenge': category || 'Data Structures & Algorithms',
      'quiz-arena': category || 'Computer Science',
    };
    const unlocked = await awardXpAndReputation(req.user.id, {
      xp: xpAwarded,
      reputation: safeAcc >= 80 ? 3 : 1,
      subject: subjectMap[gameSlug] || null,
    });

    const gam = await db.get('SELECT * FROM user_gamification WHERE user_id = ?', [req.user.id]);
    res.status(201).json({ id, xpAwarded, gamification: gam, newlyUnlocked: unlocked || [] });
  })
);

router.get(
  '/challenges',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db.all(
      `SELECT fc.*, u1.full_name AS challenger_name, u2.full_name AS opponent_name
       FROM friend_challenges fc
       JOIN users u1 ON u1.id = fc.challenger_id
       JOIN users u2 ON u2.id = fc.opponent_id
       WHERE fc.challenger_id = ? OR fc.opponent_id = ?
       ORDER BY fc.created_at DESC LIMIT 30`,
      [req.user.id, req.user.id]
    );
    res.json({ challenges: rows });
  })
);

router.post(
  '/challenges',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { opponentId, gameType, challengerScore = null } = req.body || {};
    if (!opponentId || opponentId === req.user.id || !gameType) {
      return res.status(400).json({ error: 'Opponent and gameType are required.' });
    }
    const opp = await db.get('SELECT id, full_name FROM users WHERE id = ?', [opponentId]);
    if (!opp) return res.status(404).json({ error: 'Opponent not found.' });

    const id = uid('chg');
    const now = Date.now();
    await db.run(
      `INSERT INTO friend_challenges (id, challenger_id, opponent_id, game_type, questions_json, challenger_score, status, created_at)
       VALUES (?, ?, ?, ?, '[]', ?, 'pending', ?)`,
      [id, req.user.id, opponentId, String(gameType), challengerScore !== null ? Number(challengerScore) : null, now]
    );
    await createNotification(opponentId, 'challenge_invite', 'New Friend Challenge!', `${req.user.full_name} challenged you to ${gameType}.`, {
      challengeId: id,
    });
    res.status(201).json({ id, status: 'pending' });
  })
);

router.post(
  '/challenges/:id/respond',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { accept } = req.body || {};
    const ch = await db.get('SELECT * FROM friend_challenges WHERE id = ?', [req.params.id]);
    if (!ch || ch.opponent_id !== req.user.id) return res.status(404).json({ error: 'Challenge not found' });
    const status = accept ? 'accepted' : 'declined';
    await db.run('UPDATE friend_challenges SET status = ? WHERE id = ?', [status, ch.id]);
    res.json({ ok: true, status });
  })
);

router.post(
  '/challenges/:id/submit',
  requireAuth,
  asyncHandler(async (req, res) => {
    const score = Math.max(0, Math.min(2000, Math.round(Number(req.body?.score) || 0)));
    const ch = await db.get('SELECT * FROM friend_challenges WHERE id = ?', [req.params.id]);
    if (!ch || (ch.challenger_id !== req.user.id && ch.opponent_id !== req.user.id)) {
      return res.status(404).json({ error: 'Challenge not found' });
    }
    if (ch.challenger_id === req.user.id) {
      await db.run('UPDATE friend_challenges SET challenger_score = ? WHERE id = ?', [score, ch.id]);
    } else {
      await db.run('UPDATE friend_challenges SET opponent_score = ? WHERE id = ?', [score, ch.id]);
    }
    const updated = await db.get('SELECT * FROM friend_challenges WHERE id = ?', [ch.id]);
    if (updated.challenger_score !== null && updated.opponent_score !== null && updated.status !== 'completed') {
      const winnerId =
        updated.challenger_score > updated.opponent_score
          ? updated.challenger_id
          : updated.opponent_score > updated.challenger_score
            ? updated.opponent_id
            : null;
      await db.run('UPDATE friend_challenges SET status = ?, winner_id = ?, completed_at = ? WHERE id = ?', [
        'completed',
        winnerId,
        Date.now(),
        ch.id,
      ]);
      if (winnerId) {
        await awardXpAndReputation(winnerId, { xp: 50, reputation: 5 });
        await createNotification(winnerId, 'challenge_won', 'Challenge Won!', `You won the ${ch.game_type} friend challenge! (+50 XP)`);
      }
    }
    res.json({ ok: true, challenge: await db.get('SELECT * FROM friend_challenges WHERE id = ?', [ch.id]) });
  })
);

module.exports = router;
