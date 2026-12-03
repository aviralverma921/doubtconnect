const express = require('express');
const multer = require('multer');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, UPLOAD_DIR, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { createNotification, awardXpAndReputation, recordAnswerStreak } = require('../gamification');
const { emitToUser } = require('../ws');

const router = express.Router();

const RATING_XP = { 1: 0, 2: 2, 3: 5, 4: 10, 5: 15 };
const RATING_LABELS = { 1: 'Not Helpful', 2: 'Needs Improvement', 3: 'Average', 4: 'Very Helpful', 5: 'Excellent' };
const REPORT_CATEGORIES = new Set(['Spam', 'Incorrect information', 'Abusive content', 'Copied content', 'Other']);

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
  const answer = await db.get('SELECT * FROM answers WHERE doubt_id = ? ORDER BY is_accepted DESC, created_at DESC LIMIT 1', [row.id]);
  const cntRow = await db.get('SELECT COUNT(*) AS c FROM answers WHERE doubt_id = ?', [row.id]);
  const accRow = await db.get('SELECT COUNT(*) AS c FROM answers WHERE doubt_id = ? AND is_accepted = 1', [row.id]);
  const { attachment_data: _ignored, ...safeRow } = row;
  return {
    ...safeRow,
    author_id: hideAuthor ? null : row.author_id,
    author_name: hideAuthor ? 'Anonymous Student' : author?.full_name || 'Student',
    helper_name: helper?.full_name || null,
    declined: JSON.parse(row.declined_json || '[]'),
    answer: answer || null,
    answers_count: Number(cntRow?.c || 0),
    has_accepted_answer: Number(accRow?.c || 0) > 0,
  };
}

async function enrichAnswers(doubtId, viewerId) {
  const rows = await db.all(
    `SELECT a.*,
            u.full_name AS author_name,
            u.username AS author_username,
            u.avatar_url AS author_avatar,
            up.college_name AS author_college,
            up.course AS author_course,
            up.active_frame AS author_frame,
            COALESCE(ug.level, 1) AS author_level,
            COALESCE(ug.title, 'Beginner') AS author_title,
            COALESCE(ug.xp, 0) AS author_xp,
            COALESCE(ug.reputation, 0) AS author_reputation,
            (SELECT COUNT(*) FROM answers a2 WHERE a2.author_id = a.author_id AND a2.is_accepted = 1) AS author_accepted_count
     FROM answers a
     JOIN users u ON u.id = a.author_id
     LEFT JOIN user_profiles up ON up.user_id = a.author_id
     LEFT JOIN user_gamification ug ON ug.user_id = a.author_id
     WHERE a.doubt_id = ?
     ORDER BY a.is_accepted DESC, a.helpful_count DESC, COALESCE(a.avg_rating, 0) DESC, a.created_at ASC`,
    [doubtId]
  );

  if (rows.length === 0) return [];

  const myRatings = await db.all(
    'SELECT answer_id, rating, feedback FROM answer_ratings WHERE doubt_id = ? AND rater_id = ?',
    [doubtId, viewerId]
  );
  const myRatingMap = new Map(myRatings.map((r) => [r.answer_id, r]));

  const myVotes = await db.all(
    'SELECT v.answer_id FROM answer_votes v JOIN answers a ON a.id = v.answer_id WHERE a.doubt_id = ? AND v.user_id = ?',
    [doubtId, viewerId]
  );
  const myVoteSet = new Set(myVotes.map((v) => v.answer_id));

  const comments = await db.all(
    `SELECT c.*, u.full_name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar, COALESCE(ug.level, 1) AS author_level
     FROM answer_comments c
     JOIN users u ON u.id = c.author_id
     LEFT JOIN user_gamification ug ON ug.user_id = c.author_id
     WHERE c.doubt_id = ?
     ORDER BY c.created_at ASC`,
    [doubtId]
  );
  const commentsByAnswer = new Map();
  for (const c of comments) {
    const list = commentsByAnswer.get(c.answer_id) || [];
    list.push(c);
    commentsByAnswer.set(c.answer_id, list);
  }

  return rows.map((r) => {
    const mr = myRatingMap.get(r.id);
    const avg = Number(r.avg_rating || (r.rating ? r.rating : 0));
    const count = Number(r.rating_count || (r.rating ? 1 : 0));
    return {
      ...r,
      avg_rating: Number(avg.toFixed(1)),
      rating_count: count,
      helpful_count: Number(r.helpful_count || 0),
      my_rating: mr ? mr.rating : null,
      my_feedback: mr ? mr.feedback : '',
      my_helpful_vote: myVoteSet.has(r.id),
      comments: commentsByAnswer.get(r.id) || [],
    };
  });
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { mine = '', history = '', status = '', subject = '', q = '', page = '1', limit = '20' } = req.query;
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.min(50, Math.max(1, Number(limit) || 20));
    const offset = (p - 1) * lim;

    let rows = await db.all('SELECT * FROM doubts ORDER BY created_at DESC');
    if (history === '1') {
      rows = rows.filter((r) => r.author_id === req.user.id && r.status === 'Resolved');
    } else if (mine === '1') {
      rows = rows.filter((r) => r.author_id === req.user.id);
      if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
    } else {
      if (status === 'all') {
        // Explicit all-status filter
      } else if (status) {
        rows = rows.filter((r) => r.status === status);
      } else {
        // Active doubts feed hides resolved doubts while preserving them in DB
        rows = rows.filter((r) => r.status !== 'Resolved');
      }
    }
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
    const attData = req.file && fs.existsSync(req.file.path) ? fs.readFileSync(req.file.path).toString('base64') : '';
    const attMime = req.file ? req.file.mimetype || 'application/octet-stream' : '';
    const anon = isAnonymous === true || isAnonymous === 'true' || isAnonymous === '1' ? 1 : 0;

    await db.run(
      `INSERT INTO doubts (
        id, author_id, subject, topic, title, body, stuck_point, language, difficulty, is_anonymous, attachment_url, attachment_name, attachment_data, attachment_mime, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Matching', ?)`,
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
        attData,
        attMime,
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
    const [doubt, answers] = await Promise.all([sanitizeDoubt(row, req.user), enrichAnswers(row.id, req.user.id)]);
    res.json({ doubt, answers });
  })
);

// Open Community Answering: any registered user can answer any other user's doubt
router.post(
  '/:id/answers',
  requireAuth,
  asyncHandler(async (req, res) => {
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [req.params.id]);
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });
    if (doubt.author_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot answer your own question.' });
    }
    const content = String(req.body?.content || '').trim();
    if (content.length < 10 || content.length > 10000) {
      return res.status(400).json({ error: 'Answer must be between 10 and 10,000 characters.' });
    }
    const localDate = req.body?.localDate ? String(req.body.localDate).trim() : null;

    const existing = await db.get('SELECT id FROM answers WHERE doubt_id = ? AND author_id = ?', [doubt.id, req.user.id]);
    if (existing) {
      return res.status(409).json({
        error: 'You have already answered this question. Edit your existing answer or add a comment instead.',
      });
    }

    const answerId = uid('ans');
    const now = Date.now();
    const out = await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO answers (id, doubt_id, author_id, content, is_accepted, avg_rating, rating_count, helpful_count, helpful_reward_given, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?)`,
        [answerId, doubt.id, req.user.id, content, now, now]
      );
      const unlocked = await awardXpAndReputation(
        req.user.id,
        {
          xp: 5,
          subject: doubt.subject || null,
          reason: 'answer_submitted',
          description: `Answered "${doubt.title}"`,
          doubtId: doubt.id,
          answerId,
          notifyXp: true,
        },
        tx
      );
      await recordAnswerStreak(req.user.id, localDate, tx);
      return { unlocked };
    });

    await createNotification(
      doubt.author_id,
      'new_answer',
      'New answer to your doubt!',
      `${req.user.full_name} answered "${doubt.title}".`,
      { doubtId: doubt.id, answerId }
    );

    const answers = await enrichAnswers(doubt.id, req.user.id);
    const created = answers.find((a) => a.id === answerId);
    res.status(201).json({ answer: created, answers, unlocked: out.unlocked || [] });
  })
);

router.put(
  '/answers/:answerId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    if (answer.author_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own answers.' });
    }
    const content = String(req.body?.content || '').trim();
    if (content.length < 10 || content.length > 10000) {
      return res.status(400).json({ error: 'Answer must be between 10 and 10,000 characters.' });
    }
    await db.run('UPDATE answers SET content = ?, updated_at = ? WHERE id = ?', [content, Date.now(), answer.id]);
    const answers = await enrichAnswers(answer.doubt_id, req.user.id);
    res.json({ answers });
  })
);

router.delete(
  '/answers/:answerId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    if (answer.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own answers.' });
    }
    await db.transaction(async (tx) => {
      const txSumRow = await tx.get(
        'SELECT COALESCE(SUM(amount), 0) AS total FROM xp_transactions WHERE answer_id = ? AND user_id = ?',
        [answer.id, answer.author_id]
      );
      const earnedOnAnswer = Number(txSumRow?.total || 0);
      if (earnedOnAnswer > 0) {
        await awardXpAndReputation(
          answer.author_id,
          {
            xp: -earnedOnAnswer,
            reason: 'answer_deleted',
            description: 'Reversed XP for deleted answer',
            doubtId: answer.doubt_id,
            answerId: answer.id,
          },
          tx
        );
      }
      await tx.run('DELETE FROM answers WHERE id = ?', [answer.id]);
    });
    res.json({ ok: true });
  })
);

// Star Rating System: Only question owner can rate; 1..5 stars; supports create/update/remove with XP delta
router.post(
  '/answers/:answerId/rate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const numRating = Number(req.body?.rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }
    const feedback = String(req.body?.feedback || '').trim().slice(0, 500);
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [answer.doubt_id]);
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });

    if (answer.author_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot rate your own answer.' });
    }
    if (doubt.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the person who asked the question can rate answers.' });
    }

    const newXp = RATING_XP[numRating];
    const now = Date.now();

    const result = await db.transaction(async (tx) => {
      const existing = await tx.get(
        'SELECT * FROM answer_ratings WHERE answer_id = ? AND rater_id = ?',
        [answer.id, req.user.id]
      );
      let deltaXp = newXp;
      let isUpdate = false;

      if (existing) {
        isUpdate = true;
        deltaXp = newXp - Number(existing.xp_awarded || 0);
        await tx.run(
          'UPDATE answer_ratings SET rating = ?, feedback = ?, xp_awarded = ?, updated_at = ? WHERE id = ?',
          [numRating, feedback, newXp, now, existing.id]
        );
      } else {
        await tx.run(
          `INSERT INTO answer_ratings (id, answer_id, doubt_id, rater_id, rating, feedback, xp_awarded, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [uid('rat'), answer.id, doubt.id, req.user.id, numRating, feedback, newXp, now, now]
        );
      }

      if (deltaXp !== 0) {
        await awardXpAndReputation(
          answer.author_id,
          {
            xp: deltaXp,
            reputation: !isUpdate && numRating >= 4 ? 5 : 0,
            subject: doubt.subject || null,
            reason: isUpdate ? 'answer_rating_updated' : 'answer_rating',
            description: `${isUpdate ? 'Updated' : 'Received'} ${numRating}-star (${RATING_LABELS[numRating]}) rating on "${doubt.title}"`,
            doubtId: doubt.id,
            answerId: answer.id,
            notifyXp: deltaXp > 0,
          },
          tx
        );
      }

      const agg = await tx.get(
        'SELECT COALESCE(AVG(rating), 0) AS avg_r, COUNT(*) AS cnt FROM answer_ratings WHERE answer_id = ?',
        [answer.id]
      );
      const avgRating = Number(Number(agg?.avg_r || 0).toFixed(2));
      const ratingCount = Number(agg?.cnt || 0);
      await tx.run(
        'UPDATE answers SET avg_rating = ?, rating_count = ?, rating = ?, updated_at = ? WHERE id = ?',
        [avgRating, ratingCount, avgRating, now, answer.id]
      );

      return { avgRating, ratingCount, deltaXp, isUpdate };
    });

    await createNotification(
      answer.author_id,
      'rating_received',
      `Received ${numRating}★ (${RATING_LABELS[numRating]})`,
      `Your answer on "${doubt.title}" was rated ${numRating}/5${newXp > 0 ? ` (+${newXp} XP)` : ''}.`,
      { doubtId: doubt.id, answerId: answer.id, rating: numRating }
    );

    const answers = await enrichAnswers(doubt.id, req.user.id);
    res.status(result.isUpdate ? 200 : 201).json({
      ok: true,
      rating: numRating,
      avg_rating: Number(result.avgRating.toFixed(1)),
      rating_count: result.ratingCount,
      answers,
    });
  })
);

router.delete(
  '/answers/:answerId/rate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [answer.doubt_id]);
    if (!doubt || doubt.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the question author can remove their rating.' });
    }

    const removed = await db.transaction(async (tx) => {
      const existing = await tx.get(
        'SELECT * FROM answer_ratings WHERE answer_id = ? AND rater_id = ?',
        [answer.id, req.user.id]
      );
      if (!existing) return false;
      await tx.run('DELETE FROM answer_ratings WHERE id = ?', [existing.id]);
      const oldXp = Number(existing.xp_awarded || 0);
      if (oldXp > 0) {
        await awardXpAndReputation(
          answer.author_id,
          {
            xp: -oldXp,
            reason: 'answer_rating_removed',
            description: `Rating removed on "${doubt.title}"`,
            doubtId: doubt.id,
            answerId: answer.id,
          },
          tx
        );
      }
      const agg = await tx.get(
        'SELECT COALESCE(AVG(rating), 0) AS avg_r, COUNT(*) AS cnt FROM answer_ratings WHERE answer_id = ?',
        [answer.id]
      );
      const avgRating = Number(Number(agg?.avg_r || 0).toFixed(2));
      const ratingCount = Number(agg?.cnt || 0);
      await tx.run(
        'UPDATE answers SET avg_rating = ?, rating_count = ?, rating = ? WHERE id = ?',
        [avgRating, ratingCount, ratingCount > 0 ? avgRating : null, answer.id]
      );
      return true;
    });

    if (!removed) return res.status(404).json({ error: 'Rating not found' });
    const answers = await enrichAnswers(doubt.id, req.user.id);
    res.json({ ok: true, answers });
  })
);

// Helpful Voting System: toggle vote; prevent self-voting; +10 XP once at 10 votes
router.post(
  '/answers/:answerId/vote',
  requireAuth,
  asyncHandler(async (req, res) => {
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    if (answer.author_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot vote on your own answer.' });
    }
    const doubt = await db.get('SELECT id, title, subject FROM doubts WHERE id = ?', [answer.doubt_id]);

    const resData = await db.transaction(async (tx) => {
      const existing = await tx.get(
        'SELECT id FROM answer_votes WHERE answer_id = ? AND user_id = ?',
        [answer.id, req.user.id]
      );
      let voted = false;
      if (existing) {
        await tx.run('DELETE FROM answer_votes WHERE id = ?', [existing.id]);
      } else {
        voted = true;
        await tx.run('INSERT INTO answer_votes (id, answer_id, user_id, created_at) VALUES (?, ?, ?, ?)', [
          uid('vot'),
          answer.id,
          req.user.id,
          Date.now(),
        ]);
      }
      const cntRow = await tx.get('SELECT COUNT(*) AS c FROM answer_votes WHERE answer_id = ?', [answer.id]);
      const helpfulCount = Number(cntRow?.c || 0);
      await tx.run('UPDATE answers SET helpful_count = ? WHERE id = ?', [helpfulCount, answer.id]);

      const freshAns = await tx.get('SELECT helpful_reward_given FROM answers WHERE id = ?', [answer.id]);
      let milestoneAwarded = false;
      if (helpfulCount >= 10 && Number(freshAns?.helpful_reward_given || 0) === 0) {
        await tx.run('UPDATE answers SET helpful_reward_given = 1 WHERE id = ?', [answer.id]);
        milestoneAwarded = true;
        await awardXpAndReputation(
          answer.author_id,
          {
            xp: 10,
            reputation: 5,
            subject: doubt?.subject || null,
            reason: 'helpful_milestone_10',
            description: `Answer reached 10 helpful votes on "${doubt?.title || 'a doubt'}"`,
            doubtId: answer.doubt_id,
            answerId: answer.id,
            notifyXp: true,
          },
          tx
        );
      }

      return { voted, helpfulCount, milestoneAwarded };
    });

    if (resData.voted) {
      await createNotification(
        answer.author_id,
        'helpful_vote',
        'Your answer was marked Helpful!',
        `${req.user.full_name} found your answer helpful (${resData.helpfulCount} total votes).`,
        { doubtId: answer.doubt_id, answerId: answer.id }
      );
    }

    const answers = await enrichAnswers(answer.doubt_id, req.user.id);
    res.json({ ok: true, voted: resData.voted, helpful_count: resData.helpfulCount, answers });
  })
);

// Accepted Answer System: only question owner; one accepted answer per question; +25 XP (reversible on change/unaccept)
router.post(
  '/answers/:answerId/accept',
  requireAuth,
  asyncHandler(async (req, res) => {
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [answer.doubt_id]);
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });

    if (doubt.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the question owner can accept an answer.' });
    }
    if (answer.author_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot accept your own answer.' });
    }

    const now = Date.now();
    const out = await db.transaction(async (tx) => {
      const wasAccepted = Number(answer.is_accepted) === 1;
      const prevAccepted = await tx.get(
        'SELECT * FROM answers WHERE doubt_id = ? AND is_accepted = 1',
        [doubt.id]
      );

      if (prevAccepted) {
        await tx.run('UPDATE answers SET is_accepted = 0 WHERE id = ?', [prevAccepted.id]);
        await tx.run(
          'UPDATE user_gamification SET doubts_solved = CASE WHEN doubts_solved > 0 THEN doubts_solved - 1 ELSE 0 END WHERE user_id = ?',
          [prevAccepted.author_id]
        );
        await awardXpAndReputation(
          prevAccepted.author_id,
          {
            xp: -25,
            reputation: -10,
            reason: 'answer_unaccepted',
            description: `Accepted status removed on "${doubt.title}"`,
            doubtId: doubt.id,
            answerId: prevAccepted.id,
          },
          tx
        );
      }

      if (wasAccepted) {
        return { accepted: false };
      }

      await tx.run('UPDATE answers SET is_accepted = 1 WHERE id = ?', [answer.id]);
      await tx.run("UPDATE doubts SET status = 'Resolved', resolved_at = COALESCE(resolved_at, ?) WHERE id = ?", [
        now,
        doubt.id,
      ]);
      await tx.run('UPDATE user_gamification SET doubts_solved = doubts_solved + 1 WHERE user_id = ?', [
        answer.author_id,
      ]);
      const unlocked = await awardXpAndReputation(
        answer.author_id,
        {
          xp: 25,
          reputation: 10,
          subject: doubt.subject || null,
          reason: 'answer_accepted',
          description: `Answer accepted as best solution on "${doubt.title}"`,
          doubtId: doubt.id,
          answerId: answer.id,
          notifyXp: true,
        },
        tx
      );
      return { accepted: true, unlocked: unlocked || [] };
    });

    if (out.accepted) {
      await createNotification(
        answer.author_id,
        'answer_accepted',
        'Your answer was accepted!',
        `Your answer to "${doubt.title}" was marked as the Accepted Answer (+25 XP).`,
        { doubtId: doubt.id, answerId: answer.id }
      );
    }

    const [updatedDoubt, answers] = await Promise.all([
      db.get('SELECT * FROM doubts WHERE id = ?', [doubt.id]).then((r) => sanitizeDoubt(r, req.user)),
      enrichAnswers(doubt.id, req.user.id),
    ]);
    res.json({ ok: true, accepted: out.accepted, doubt: updatedDoubt, answers, unlocked: out.unlocked || [] });
  })
);

// Comments below answers
router.post(
  '/answers/:answerId/comments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || '').trim();
    if (content.length < 2 || content.length > 1000) {
      return res.status(400).json({ error: 'Comment must be between 2 and 1,000 characters.' });
    }
    const answer = await db.get('SELECT * FROM answers WHERE id = ?', [req.params.answerId]);
    if (!answer) return res.status(404).json({ error: 'Answer not found' });
    const doubt = await db.get('SELECT id, title FROM doubts WHERE id = ?', [answer.doubt_id]);

    const commentId = uid('cmt');
    const now = Date.now();
    await db.run(
      'INSERT INTO answer_comments (id, answer_id, doubt_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [commentId, answer.id, answer.doubt_id, req.user.id, content, now]
    );

    if (answer.author_id !== req.user.id) {
      await createNotification(
        answer.author_id,
        'answer_comment',
        'New comment on your answer',
        `${req.user.full_name} commented on your answer to "${doubt?.title || 'a doubt'}".`,
        { doubtId: answer.doubt_id, answerId: answer.id, commentId }
      );
    }

    const answers = await enrichAnswers(answer.doubt_id, req.user.id);
    res.status(201).json({ ok: true, answers });
  })
);

// Reporting inappropriate answers or comments (does not auto-delete)
router.post(
  '/report',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { targetType, targetId, category, details = '' } = req.body || {};
    if (!['answer', 'comment'].includes(targetType) || !targetId) {
      return res.status(400).json({ error: 'Valid targetType (answer or comment) and targetId are required.' });
    }
    if (!REPORT_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid report category.' });
    }

    const target =
      targetType === 'answer'
        ? await db.get('SELECT id, author_id FROM answers WHERE id = ?', [targetId])
        : await db.get('SELECT id, author_id FROM answer_comments WHERE id = ?', [targetId]);
    if (!target) return res.status(404).json({ error: 'Reported content not found.' });
    if (target.author_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot report your own content.' });
    }

    const existing = await db.get(
      'SELECT id FROM content_reports WHERE reporter_id = ? AND target_type = ? AND target_id = ?',
      [req.user.id, targetType, targetId]
    );
    if (existing) {
      return res.status(409).json({ error: 'You have already reported this content.' });
    }

    const id = uid('rep');
    await db.run(
      'INSERT INTO content_reports (id, reporter_id, target_type, target_id, category, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, req.user.id, targetType, targetId, category, String(details).trim().slice(0, 500), 'pending', Date.now()]
    );
    res.status(201).json({ ok: true, reportId: id, message: 'Report submitted for moderation review.' });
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
    if (!doubt) return res.status(404).json({ error: 'Doubt not found' });
    if (doubt.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the question owner can mark this doubt as resolved.' });
    }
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
    const peerId = String(req.query.peerId || '').trim();
    const msgs = await db.all(
      `SELECT m.*, u1.full_name AS sender_name, u1.username AS sender_username, u1.avatar_url AS sender_avatar,
              u2.full_name AS recipient_name, u2.username AS recipient_username, u2.avatar_url AS recipient_avatar
       FROM messages m
       JOIN users u1 ON u1.id = m.sender_id
       JOIN users u2 ON u2.id = m.recipient_id
       WHERE m.doubt_id IS NULL
         AND (
           (m.sender_id = ? AND m.deleted_for_sender = 0) OR
           (m.recipient_id = ? AND m.deleted_for_recipient = 0)
         )
         ${peerId ? 'AND (m.sender_id = ? OR m.recipient_id = ?)' : ''}
       ORDER BY m.created_at ASC`,
      peerId ? [req.user.id, req.user.id, peerId, peerId] : [req.user.id, req.user.id]
    );

    const states = await db.all('SELECT * FROM conversation_states WHERE user_id = ?', [req.user.id]);
    const clearedMap = new Map(states.map((s) => [s.peer_id, Number(s.cleared_before || 0)]));

    const visible = msgs.filter((m) => {
      const other = m.sender_id === req.user.id ? m.recipient_id : m.sender_id;
      const clearedBefore = clearedMap.get(other) || 0;
      return m.created_at > clearedBefore;
    });

    res.json({ messages: visible });
  })
);

router.get(
  '/direct/inbox',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [conns, msgs, states] = await Promise.all([
      db.all(
        `SELECT c.*, u1.full_name AS req_name, u1.username AS req_username, u1.avatar_url AS req_avatar, p1.college_name AS req_college,
                u2.full_name AS rec_name, u2.username AS rec_username, u2.avatar_url AS rec_avatar, p2.college_name AS rec_college
         FROM connections c
         JOIN users u1 ON u1.id = c.requester_id
         LEFT JOIN user_profiles p1 ON p1.user_id = u1.id
         JOIN users u2 ON u2.id = c.receiver_id
         LEFT JOIN user_profiles p2 ON p2.user_id = u2.id
         WHERE (c.requester_id = ? OR c.receiver_id = ?) AND c.status = 'accepted'`,
        [req.user.id, req.user.id]
      ),
      db.all(
        `SELECT m.*, u1.full_name AS sender_name, u1.username AS sender_username, u1.avatar_url AS sender_avatar,
                u2.full_name AS recipient_name, u2.username AS recipient_username, u2.avatar_url AS recipient_avatar
         FROM messages m
         JOIN users u1 ON u1.id = m.sender_id
         JOIN users u2 ON u2.id = m.recipient_id
         WHERE m.doubt_id IS NULL
           AND ((m.sender_id = ? AND m.deleted_for_sender = 0) OR (m.recipient_id = ? AND m.deleted_for_recipient = 0))
         ORDER BY m.created_at ASC`,
        [req.user.id, req.user.id]
      ),
      db.all('SELECT * FROM conversation_states WHERE user_id = ?', [req.user.id]),
    ]);

    const stateMap = new Map(states.map((s) => [s.peer_id, s]));
    const convMap = new Map();

    for (const c of conns) {
      const isReq = c.requester_id === req.user.id;
      const peerId = isReq ? c.receiver_id : c.requester_id;
      convMap.set(peerId, {
        peerId,
        name: isReq ? c.rec_name : c.req_name,
        username: isReq ? c.rec_username : c.req_username,
        avatar_url: isReq ? c.rec_avatar : c.req_avatar,
        college_name: isReq ? c.rec_college : c.req_college,
        lastMessage: null,
        lastTimestamp: 0,
        unreadCount: 0,
      });
    }

    for (const m of msgs) {
      const isSender = m.sender_id === req.user.id;
      const peerId = isSender ? m.recipient_id : m.sender_id;
      const st = stateMap.get(peerId);
      if (st && m.created_at <= Number(st.cleared_before || 0)) continue;

      if (!convMap.has(peerId)) {
        convMap.set(peerId, {
          peerId,
          name: isSender ? m.recipient_name : m.sender_name,
          username: isSender ? m.recipient_username : m.sender_username,
          avatar_url: isSender ? m.recipient_avatar : m.sender_avatar,
          college_name: '',
          lastMessage: null,
          lastTimestamp: 0,
          unreadCount: 0,
        });
      }
      const conv = convMap.get(peerId);
      conv.lastMessage = m.content;
      conv.lastTimestamp = m.created_at;
      if (!isSender && !m.is_read) conv.unreadCount += 1;
    }

    const conversations = Array.from(convMap.values())
      .map((conv) => {
        const st = stateMap.get(conv.peerId);
        const markedUnread = Boolean(st?.marked_unread);
        return {
          ...conv,
          archived: Boolean(st?.archived),
          markedUnread,
          unreadCount: markedUnread && conv.unreadCount === 0 ? 1 : conv.unreadCount,
        };
      })
      .sort((a, b) => (b.lastTimestamp || 0) - (a.lastTimestamp || 0));

    res.json({ conversations });
  })
);

router.post(
  '/direct/send',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { recipientId, content } = req.body || {};
    const clean = String(content || '').trim();
    if (!recipientId || !clean) return res.status(400).json({ error: 'Recipient and message are required.' });
    if (recipientId === req.user.id) return res.status(400).json({ error: 'Cannot message yourself.' });
    const recipient = await db.get('SELECT id FROM users WHERE id = ?', [recipientId]);
    if (!recipient) return res.status(404).json({ error: 'Recipient not found.' });

    const id = uid('msg');
    const now = Date.now();
    await db.run(
      'INSERT INTO messages (id, doubt_id, sender_id, recipient_id, content, is_read, deleted_for_sender, deleted_for_recipient, created_at) VALUES (?, NULL, ?, ?, ?, 0, 0, 0, ?)',
      [id, req.user.id, recipientId, clean.slice(0, 2000), now]
    );
    await db.run(
      `INSERT INTO conversation_states (user_id, peer_id, archived, marked_unread, cleared_before, updated_at)
       VALUES (?, ?, 0, 0, 0, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET archived = 0, updated_at = excluded.updated_at`,
      [recipientId, req.user.id, now]
    );

    const msg = {
      id,
      doubt_id: null,
      sender_id: req.user.id,
      recipient_id: recipientId,
      content: clean.slice(0, 2000),
      is_read: 0,
      created_at: now,
      sender_name: req.user.full_name,
    };
    emitToUser(recipientId, 'direct_message', msg);
    await createNotification(recipientId, 'direct_message', `Message from ${req.user.full_name}`, clean.slice(0, 80), {
      fromId: req.user.id,
      messageId: id,
    });
    res.status(201).json({ message: msg });
  })
);

router.patch(
  '/direct/messages/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const clean = String(req.body?.content || '').trim();
    if (!clean) return res.status(400).json({ error: 'Message content cannot be empty.' });
    const msg = await db.get('SELECT * FROM messages WHERE id = ? AND doubt_id IS NULL', [req.params.id]);
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (msg.sender_id !== req.user.id) return res.status(403).json({ error: 'You can only edit your own messages.' });
    const editedAt = Date.now();
    await db.run('UPDATE messages SET content = ?, edited_at = ? WHERE id = ?', [clean.slice(0, 2000), editedAt, msg.id]);
    res.json({ ok: true, edited_at: editedAt, content: clean.slice(0, 2000) });
  })
);

router.delete(
  '/direct/messages/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const msg = await db.get('SELECT * FROM messages WHERE id = ? AND doubt_id IS NULL', [req.params.id]);
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (msg.sender_id !== req.user.id && msg.recipient_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (msg.sender_id === req.user.id) {
      await db.run('UPDATE messages SET deleted_for_sender = 1 WHERE id = ?', [msg.id]);
    }
    if (msg.recipient_id === req.user.id) {
      await db.run('UPDATE messages SET deleted_for_recipient = 1 WHERE id = ?', [msg.id]);
    }
    res.json({ ok: true });
  })
);

router.post(
  '/direct/conversations/:peerId/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const peerId = req.params.peerId;
    await db.run('UPDATE messages SET is_read = 1 WHERE doubt_id IS NULL AND sender_id = ? AND recipient_id = ?', [
      peerId,
      req.user.id,
    ]);
    await db.run(
      `INSERT INTO conversation_states (user_id, peer_id, archived, marked_unread, cleared_before, updated_at)
       VALUES (?, ?, 0, 0, 0, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET marked_unread = 0, updated_at = excluded.updated_at`,
      [req.user.id, peerId, Date.now()]
    );
    await db.run(
      "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND sender_id = ? AND type = 'direct_message'",
      [req.user.id, peerId]
    );
    res.json({ ok: true });
  })
);

router.post(
  '/direct/conversations/:peerId/unread',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.run(
      `INSERT INTO conversation_states (user_id, peer_id, archived, marked_unread, cleared_before, updated_at)
       VALUES (?, ?, 0, 1, 0, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET marked_unread = 1, updated_at = excluded.updated_at`,
      [req.user.id, req.params.peerId, Date.now()]
    );
    res.json({ ok: true });
  })
);

router.post(
  '/direct/conversations/:peerId/archive',
  requireAuth,
  asyncHandler(async (req, res) => {
    const cur = await db.get('SELECT archived FROM conversation_states WHERE user_id = ? AND peer_id = ?', [
      req.user.id,
      req.params.peerId,
    ]);
    const nextArchived = req.body?.archived !== undefined ? (req.body.archived ? 1 : 0) : cur?.archived ? 0 : 1;
    await db.run(
      `INSERT INTO conversation_states (user_id, peer_id, archived, marked_unread, cleared_before, updated_at)
       VALUES (?, ?, ?, 0, 0, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET archived = excluded.archived, updated_at = excluded.updated_at`,
      [req.user.id, req.params.peerId, nextArchived, Date.now()]
    );
    res.json({ ok: true, archived: Boolean(nextArchived) });
  })
);

router.delete(
  '/direct/conversations/:peerId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const now = Date.now();
    await db.run(
      `INSERT INTO conversation_states (user_id, peer_id, archived, marked_unread, cleared_before, updated_at)
       VALUES (?, ?, 0, 0, ?, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET cleared_before = excluded.cleared_before, marked_unread = 0, updated_at = excluded.updated_at`,
      [req.user.id, req.params.peerId, now, now]
    );
    res.json({ ok: true });
  })
);

module.exports = router;
