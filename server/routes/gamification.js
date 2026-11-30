const express = require('express');
const { db, asyncHandler } = require('../db');
const { requireAuth } = require('../security');
const { LEVELS, computeLevel } = require('../gamification');

const router = express.Router();

router.get(
  '/badges',
  requireAuth,
  asyncHandler(async (req, res) => {
    const all = await db.all('SELECT * FROM badges ORDER BY category, xp_reward ASC');
    const owned = await db.all('SELECT badge_id, unlocked_at FROM user_badges WHERE user_id = ?', [req.user.id]);
    const progress = await db.all('SELECT badge_id, progress FROM badge_progress WHERE user_id = ?', [req.user.id]);
    const ownedMap = new Map(owned.map((r) => [r.badge_id, r.unlocked_at]));
    const progMap = new Map(progress.map((r) => [r.badge_id, r.progress]));

    const badges = all.map((b) => {
      const unlockedAt = ownedMap.get(b.id) || null;
      const isHidden = Boolean(b.is_secret) && !unlockedAt;
      return {
        id: b.id,
        slug: b.slug,
        name: isHidden ? 'Secret Achievement' : b.name,
        category: b.category,
        rarity: b.rarity,
        description: isHidden ? 'Complete a special hidden milestone to reveal this badge.' : b.description,
        icon: isHidden ? 'Lock' : b.icon,
        xp_reward: b.xp_reward,
        is_secret: Boolean(b.is_secret),
        unlocked: Boolean(unlockedAt),
        unlocked_at: unlockedAt,
        progress: progMap.get(b.id) || 0,
        target: b.condition_target,
      };
    });

    res.json({ badges, levels: LEVELS });
  })
);

router.get(
  '/leaderboards',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { type = 'global', college = '', course = '', department = '', subject = '' } = req.query;
    const weekAgo = Date.now() - 7 * 86400000;
    const monthAgo = Date.now() - 30 * 86400000;

    // Single aggregated query (eliminates N+1 per-user queries)
    const rows = await db.all(
      `SELECT u.id, u.full_name, u.username, u.avatar_url, u.role,
              up.college_name, up.course, up.department,
              ug.xp, ug.reputation, ug.level, ug.title, ug.doubts_solved, ug.students_helped, ug.games_completed, ug.quizzes_won,
              COALESCE(cs.coding_score, 0) AS coding_score,
              COALESCE(ws.weekly_xp, 0) AS weekly_xp,
              COALESCE(ms.monthly_xp, 0) AS monthly_xp,
              COALESCE(acc.accepted_answers, 0) AS accepted_answers
       FROM users u
       JOIN user_profiles up ON up.user_id = u.id
       JOIN user_gamification ug ON ug.user_id = u.id
       LEFT JOIN (
         SELECT user_id, SUM(score) AS coding_score FROM game_scores WHERE game_slug = 'coding-challenge' GROUP BY user_id
       ) cs ON cs.user_id = u.id
       LEFT JOIN (
         SELECT user_id, SUM(amount) AS weekly_xp FROM xp_transactions WHERE created_at >= ? AND amount > 0 GROUP BY user_id
       ) ws ON ws.user_id = u.id
       LEFT JOIN (
         SELECT user_id, SUM(amount) AS monthly_xp FROM xp_transactions WHERE created_at >= ? AND amount > 0 GROUP BY user_id
       ) ms ON ms.user_id = u.id
       LEFT JOIN (
         SELECT author_id, COUNT(*) AS accepted_answers FROM answers WHERE is_accepted = 1 GROUP BY author_id
       ) acc ON acc.author_id = u.id`,
      [weekAgo, monthAgo]
    );

    let subMap = null;
    if (subject) {
      const subRows = await db.all(
        'SELECT user_id, xp FROM user_expertise WHERE LOWER(subject) LIKE LOWER(?)',
        [`%${String(subject)}%`]
      );
      subMap = new Map(subRows.map((s) => [s.user_id, s.xp]));
    }

    const filtered = rows.filter((r) => {
      if (college && !r.college_name.toLowerCase().includes(String(college).toLowerCase())) return false;
      if (course && !r.course.toLowerCase().includes(String(course).toLowerCase())) return false;
      if (department && !r.department.toLowerCase().includes(String(department).toLowerCase())) return false;
      if (type === 'helper' && r.role !== 'helper') return false;
      return true;
    });

    const enriched = filtered.map((r) => {
      let score = r.xp;
      if (type === 'solver') score = r.doubts_solved * 50 + r.reputation;
      else if (type === 'helper') score = r.students_helped * 40 + r.reputation;
      else if (type === 'academic') score = r.quizzes_won * 50 + r.xp;
      else if (type === 'coding') score = Number(r.coding_score) || 0;
      else if (type === 'weekly') score = Number(r.weekly_xp) || 0;
      else if (type === 'monthly') score = Number(r.monthly_xp) || 0;
      if (subMap) score = subMap.get(r.id) || 0;
      return { ...r, rank_score: score };
    });

    enriched.sort((a, b) => b.rank_score - a.rank_score);
    res.json({ type, entries: enriched.slice(0, 50) });
  })
);

router.get(
  '/student-of-week',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const bestSolver = await db.get(
      'SELECT u.id, u.full_name, ug.doubts_solved AS metric FROM user_gamification ug JOIN users u ON u.id = ug.user_id ORDER BY ug.doubts_solved DESC LIMIT 1'
    );
    const bestHelper = await db.get(
      'SELECT u.id, u.full_name, ug.students_helped AS metric FROM user_gamification ug JOIN users u ON u.id = ug.user_id ORDER BY ug.students_helped DESC LIMIT 1'
    );
    const bestCoder = await db.get(
      "SELECT u.id, u.full_name, COALESCE(SUM(gs.score), 0) AS metric FROM users u LEFT JOIN game_scores gs ON gs.user_id = u.id AND gs.game_slug = 'coding-challenge' GROUP BY u.id, u.full_name ORDER BY metric DESC LIMIT 1"
    );
    const bestAcademic = await db.get(
      'SELECT u.id, u.full_name, ug.quizzes_won AS metric FROM user_gamification ug JOIN users u ON u.id = ug.user_id ORDER BY ug.quizzes_won DESC LIMIT 1'
    );
    const mostConsistent = await db.get(
      'SELECT u.id, u.full_name, ug.streak_days AS metric FROM user_gamification ug JOIN users u ON u.id = ug.user_id ORDER BY ug.streak_days DESC LIMIT 1'
    );
    const communityStar = await db.get(
      'SELECT u.id, u.full_name, ug.reputation AS metric FROM user_gamification ug JOIN users u ON u.id = ug.user_id ORDER BY ug.reputation DESC LIMIT 1'
    );

    res.json({
      awards: [
        { category: 'Best Problem Solver', winner: bestSolver?.metric > 0 ? bestSolver : null },
        { category: 'Best Helper', winner: bestHelper?.metric > 0 ? bestHelper : null },
        { category: 'Best Coder', winner: bestCoder?.metric > 0 ? bestCoder : null },
        { category: 'Best Academic Performer', winner: bestAcademic?.metric > 0 ? bestAcademic : null },
        { category: 'Most Consistent Student', winner: mostConsistent?.metric > 0 ? mostConsistent : null },
        { category: 'Community Star', winner: communityStar?.metric > 0 ? communityStar : null },
      ],
    });
  })
);

router.get(
  '/championship',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const colleges = await db.all(
      `SELECT c.id, c.name, c.university, c.city, c.total_points, c.verified, c.created_at, COUNT(up.user_id) AS members
       FROM colleges c
       LEFT JOIN user_profiles up ON up.college_id = c.id
       GROUP BY c.id, c.name, c.university, c.city, c.total_points, c.verified, c.created_at
       ORDER BY c.total_points DESC LIMIT 25`
    );
    res.json({ colleges });
  })
);

router.get(
  '/xp-history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const lim = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const gam = await db.get('SELECT xp, level, title FROM user_gamification WHERE user_id = ?', [req.user.id]);
    const lvl = computeLevel(gam?.xp || 0);
    const transactions = await db.all(
      `SELECT x.*, d.title AS doubt_title
       FROM xp_transactions x
       LEFT JOIN doubts d ON d.id = x.doubt_id
       WHERE x.user_id = ?
       ORDER BY x.created_at DESC
       LIMIT ? OFFSET ?`,
      [req.user.id, lim, offset]
    );
    const totalRow = await db.get('SELECT COUNT(*) AS c FROM xp_transactions WHERE user_id = ?', [req.user.id]);
    res.json({
      xp: gam?.xp || 0,
      ...lvl,
      total: Number(totalRow?.c || 0),
      transactions,
    });
  })
);

async function buildProfileStats(userId) {
  const gam = await db.get('SELECT * FROM user_gamification WHERE user_id = ?', [userId]);
  const totalXp = gam?.xp || 0;
  const lvl = computeLevel(totalXp);

  const [qRow, aRow, accRow, ratRow, votRow, badges, recentXp, subjects, streakRows] = await Promise.all([
    db.get('SELECT COUNT(*) AS c FROM doubts WHERE author_id = ?', [userId]),
    db.get('SELECT COUNT(*) AS c FROM answers WHERE author_id = ?', [userId]),
    db.get('SELECT COUNT(*) AS c FROM answers WHERE author_id = ? AND is_accepted = 1', [userId]),
    db.get(
      'SELECT COALESCE(AVG(ar.rating), 0) AS avg_r, COUNT(*) AS cnt FROM answer_ratings ar JOIN answers a ON a.id = ar.answer_id WHERE a.author_id = ?',
      [userId]
    ),
    db.get('SELECT COALESCE(SUM(helpful_count), 0) AS c FROM answers WHERE author_id = ?', [userId]),
    db.all(
      `SELECT b.id, b.slug, b.name, b.rarity, b.icon, b.xp_reward, ub.unlocked_at
       FROM user_badges ub JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id = ? ORDER BY ub.unlocked_at DESC`,
      [userId]
    ),
    db.all(
      `SELECT x.*, d.title AS doubt_title
       FROM xp_transactions x LEFT JOIN doubts d ON d.id = x.doubt_id
       WHERE x.user_id = ? ORDER BY x.created_at DESC LIMIT 10`,
      [userId]
    ),
    db.all(
      `SELECT subject, xp, level FROM user_expertise WHERE user_id = ? ORDER BY xp DESC LIMIT 6`,
      [userId]
    ),
    db.all(
      `SELECT activity_date, answers_count FROM contribution_streaks WHERE user_id = ? ORDER BY activity_date DESC LIMIT 90`,
      [userId]
    ),
  ]);

  return {
    totalXp,
    reputation: gam?.reputation || 0,
    ...lvl,
    levels: LEVELS,
    questionsAsked: Number(qRow?.c || 0),
    answersSubmitted: Number(aRow?.c || 0),
    acceptedAnswers: Number(accRow?.c || 0),
    avgRatingReceived: Number(Number(ratRow?.avg_r || 0).toFixed(1)),
    totalRatingsReceived: Number(ratRow?.cnt || 0),
    totalHelpfulVotes: Number(votRow?.c || 0),
    currentStreak: gam?.streak_days || 0,
    longestStreak: Math.max(gam?.longest_streak || 0, gam?.streak_days || 0),
    streakCalendar: streakRows,
    badgesEarned: badges,
    recentXpActivity: recentXp,
    mostHelpfulSubjects: subjects,
  };
}

router.get(
  '/profile-stats',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await buildProfileStats(req.user.id));
  })
);

router.get(
  '/profile-stats/:userId',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await buildProfileStats(req.params.userId));
  })
);

module.exports = router;
