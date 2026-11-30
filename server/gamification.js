const { db } = require('./db');
const { uid } = require('./security');
const { emitToUser } = require('./ws');

const LEVELS = [
  { level: 1, minXp: 0, title: 'Curious Learner' },
  { level: 2, minXp: 150, title: 'Active Explorer' },
  { level: 3, minXp: 400, title: 'Knowledge Seeker' },
  { level: 4, minXp: 800, title: 'Skilled Thinker' },
  { level: 5, minXp: 1400, title: 'Problem Solver' },
  { level: 6, minXp: 2300, title: 'Mastermind' },
  { level: 7, minXp: 3600, title: 'Academic Legend' },
  { level: 8, minXp: 5500, title: 'Grandmaster' },
];

const BADGE_SEED = [
  ['beginner-solver', 'Beginner Solver', 'Problem Solver', 'Common', 'Solve 5 approved doubts.', 'CheckCircle2', 50, 0, 'doubts_solved', 5],
  ['rising-solver', 'Rising Solver', 'Problem Solver', 'Uncommon', 'Solve 25 approved doubts.', 'Sparkles', 150, 0, 'doubts_solved', 25],
  ['problem-solver-pro', 'Problem Solver Pro', 'Problem Solver', 'Rare', 'Solve 100 approved doubts.', 'Award', 400, 0, 'doubts_solved', 100],
  ['elite-solver', 'Elite Solver', 'Problem Solver', 'Epic', 'Solve 250 approved doubts.', 'ShieldCheck', 800, 0, 'doubts_solved', 250],
  ['master-problem-solver', 'Master Problem Solver', 'Problem Solver', 'Legendary', 'Solve 500 approved doubts.', 'Crown', 1500, 0, 'doubts_solved', 500],
  ['instant-helper', 'Instant Helper', 'Problem Solver', 'Uncommon', 'Help your first peer solve a doubt.', 'Zap', 40, 0, 'doubts_solved', 1],
  ['perfect-solution', 'Perfect Solution', 'Problem Solver', 'Rare', 'Receive a 5/5 rating on a resolved doubt.', 'Star', 100, 0, 'perfect_rating', 1],

  ['mathematics-wizard', 'Mathematics Wizard', 'Academic', 'Rare', 'Reach Intermediate expertise in Mathematics.', 'Calculator', 120, 0, 'math_xp', 200],
  ['physics-master', 'Physics Master', 'Academic', 'Rare', 'Complete 5 Physics formula challenges.', 'Atom', 120, 0, 'physics_games', 5],
  ['formula-genius', 'Formula Genius', 'Academic', 'Epic', 'Complete 10 consecutive Formula Master rounds.', 'FlaskConical', 250, 0, 'formula_streak', 10],
  ['coding-ninja', 'Coding Ninja', 'Academic', 'Rare', 'Complete 10 coding challenges.', 'Code2', 180, 0, 'coding_games', 10],
  ['dsa-expert', 'DSA Expert', 'Academic', 'Epic', 'Reach Advanced expertise in Data Structures & Algorithms.', 'GitBranch', 300, 0, 'dsa_xp', 500],
  ['quiz-champion', 'Quiz Champion', 'Academic', 'Rare', 'Win 5 Quiz Arena sessions with >= 80% accuracy.', 'Trophy', 200, 0, 'quizzes_won', 5],
  ['knowledge-explorer', 'Knowledge Explorer', 'Academic', 'Common', 'Complete your first Brain Gym game.', 'Compass', 30, 0, 'games_completed', 1],

  ['friendly-face', 'Friendly Face', 'Community', 'Common', 'Connect with 3 college mates.', 'Users', 40, 0, 'connections', 3],
  ['community-hero', 'Community Hero', 'Community', 'Epic', 'Help 50 different students.', 'HeartHandshake', 500, 0, 'students_helped', 50],
  ['helpful-senior', 'Helpful Senior', 'Community', 'Uncommon', 'Help 5 different students.', 'GraduationCap', 100, 0, 'students_helped', 5],
  ['discussion-master', 'Discussion Master', 'Community', 'Rare', 'Send 50 helpful messages in doubt chats.', 'MessageSquare', 120, 0, 'messages_sent', 50],
  ['study-partner-pro', 'Study Partner Pro', 'Community', 'Rare', 'Win 3 Friend Challenges.', 'Swords', 150, 0, 'challenges_won', 3],
  ['campus-legend', 'Campus Legend', 'Community', 'Legendary', 'Connect with 25 college mates.', 'Building2', 600, 0, 'connections', 25],

  ['first-step', 'First Step', 'Consistency', 'Common', 'Complete your first day of activity.', 'Footprints', 25, 0, 'streak_days', 1],
  ['7-day-streak', '7-Day Streak', 'Consistency', 'Uncommon', 'Maintain a 7-day learning streak.', 'Flame', 150, 0, 'streak_days', 7],
  ['30-day-warrior', '30-Day Warrior', 'Consistency', 'Epic', 'Maintain a 30-day learning streak.', 'CalendarCheck', 500, 0, 'streak_days', 30],
  ['100-day-legend', '100-Day Legend', 'Consistency', 'Mythic', 'Maintain a 100-day learning streak.', 'Sun', 2000, 0, 'streak_days', 100],
  ['early-bird', 'Early Bird', 'Consistency', 'Uncommon', 'Complete a study session or game before 8 AM.', 'Sunrise', 75, 1, 'early_bird', 1],
  ['night-owl', 'Night Owl', 'Consistency', 'Uncommon', 'Solve a doubt around midnight (11 PM - 2 AM).', 'Moon', 75, 1, 'night_owl', 1],
  ['never-give-up', 'Never Give Up', 'Consistency', 'Rare', 'Complete 25 Brain Gym sessions.', 'Repeat', 160, 0, 'games_completed', 25],

  ['legendary-mind', 'Legendary Mind', 'Rare', 'Legendary', 'Reach Level 7 (Academic Legend).', 'Brain', 700, 0, 'level', 7],
  ['diamond-contributor', 'Diamond Contributor', 'Rare', 'Epic', 'Reach 500 Reputation.', 'Gem', 450, 0, 'reputation', 500],
  ['global-problem-solver', 'Global Problem Solver', 'Rare', 'Mythic', 'Reach Grandmaster Level 8.', 'Globe', 1500, 0, 'level', 8],
  ['innovation-master', 'Innovation Master', 'Rare', 'Epic', 'Use all 6 AI Study Buddy modes.', 'Sparkle', 200, 1, 'ai_modes', 6],
  ['community-guardian', 'Community Guardian', 'Rare', 'Legendary', 'Help 10 different students in a single day.', 'Shield', 500, 1, 'daily_helped', 10],
  ['ultimate-learning-machine', 'Ultimate Learning Machine', 'Rare', 'Mythic', 'Win 5 consecutive Quiz Arena sessions.', 'Cpu', 800, 1, 'quiz_streak', 5],
];

async function seedBadges() {
  for (const b of BADGE_SEED) {
    await db.run(
      `INSERT INTO badges (id, slug, name, category, rarity, description, icon, xp_reward, is_secret, condition_type, condition_target)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (slug) DO NOTHING`,
      [`bdg_${b[0]}`, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9]]
    );
  }
}

function computeLevel(xp) {
  let current = LEVELS[0];
  for (const lvl of LEVELS) {
    if (xp >= lvl.minXp) current = lvl;
  }
  const next = LEVELS.find((l) => l.level === current.level + 1) || null;
  return {
    level: current.level,
    title: current.title,
    currentMinXp: current.minXp,
    nextLevelXp: next ? next.minXp : current.minXp,
  };
}

async function createNotification(userId, type, title, body, meta = {}) {
  const id = uid('ntf');
  const now = Date.now();
  await db.run(
    'INSERT INTO notifications (id, user_id, type, title, body, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, userId, type, title, body, JSON.stringify(meta), now]
  );
  emitToUser(userId, 'notification', { id, type, title, body, meta, created_at: now });
}

async function updateStreak(userId) {
  const g = await db.get('SELECT streak_days, last_active_date FROM user_gamification WHERE user_id = ?', [userId]);
  if (!g) return;
  const today = new Date().toISOString().slice(0, 10);
  if (g.last_active_date === today) return;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const nextStreak = g.last_active_date === yesterday ? g.streak_days + 1 : 1;
  await db.run('UPDATE user_gamification SET streak_days = ?, last_active_date = ? WHERE user_id = ?', [
    nextStreak,
    today,
    userId,
  ]);
}

async function awardXpAndReputation(userId, { xp = 0, reputation = 0, subject = null }) {
  await updateStreak(userId);
  const g = await db.get('SELECT * FROM user_gamification WHERE user_id = ?', [userId]);
  if (!g) return null;
  const newXp = Math.max(0, g.xp + xp);
  const newRep = Math.max(0, g.reputation + reputation);
  const lvlInfo = computeLevel(newXp);
  const cosmetics = JSON.parse(g.unlocked_cosmetics_json || '["default","indigo"]');
  if (lvlInfo.level >= 2 && !cosmetics.includes('emerald')) cosmetics.push('emerald');
  if (lvlInfo.level >= 4 && !cosmetics.includes('gold-frame')) cosmetics.push('gold-frame');
  if (lvlInfo.level >= 6 && !cosmetics.includes('cosmic-frame')) cosmetics.push('cosmic-frame');

  await db.run(
    'UPDATE user_gamification SET xp = ?, reputation = ?, level = ?, title = ?, unlocked_cosmetics_json = ? WHERE user_id = ?',
    [newXp, newRep, lvlInfo.level, lvlInfo.title, JSON.stringify(cosmetics), userId]
  );

  if (subject && xp > 0) {
    const ex = await db.get('SELECT * FROM user_expertise WHERE user_id = ? AND subject = ?', [userId, subject]);
    const nextSubXp = (ex?.xp || 0) + xp;
    const subLvl =
      nextSubXp >= 800 ? 'Expert' : nextSubXp >= 400 ? 'Advanced' : nextSubXp >= 150 ? 'Intermediate' : 'Beginner';
    if (ex) {
      await db.run('UPDATE user_expertise SET xp = ?, level = ? WHERE id = ?', [nextSubXp, subLvl, ex.id]);
    } else {
      await db.run('INSERT INTO user_expertise (id, user_id, subject, xp, level) VALUES (?, ?, ?, ?, ?)', [
        uid('exp'),
        userId,
        subject,
        nextSubXp,
        subLvl,
      ]);
    }
  }

  const prof = await db.get('SELECT college_id FROM user_profiles WHERE user_id = ?', [userId]);
  if (prof?.college_id && xp > 0) {
    await db.run('UPDATE colleges SET total_points = total_points + ? WHERE id = ?', [xp, prof.college_id]);
  }

  return checkAndUnlockBadges(userId);
}

async function getMetricValue(userId, conditionType, gam) {
  switch (conditionType) {
    case 'doubts_solved':
      return gam.doubts_solved;
    case 'students_helped':
      return gam.students_helped;
    case 'games_completed':
      return gam.games_completed;
    case 'quizzes_won':
      return gam.quizzes_won;
    case 'formula_streak':
      return gam.formula_streak;
    case 'quiz_streak':
      return gam.quiz_streak;
    case 'streak_days':
      return gam.streak_days;
    case 'level':
      return gam.level;
    case 'reputation':
      return gam.reputation;
    case 'connections':
      return (
        await db.get(
          "SELECT COUNT(*) AS c FROM connections WHERE status = 'accepted' AND (requester_id = ? OR receiver_id = ?)",
          [userId, userId]
        )
      ).c;
    case 'messages_sent':
      return (await db.get('SELECT COUNT(*) AS c FROM messages WHERE sender_id = ?', [userId])).c;
    case 'perfect_rating':
      return (
        await db.get(
          'SELECT COUNT(*) AS c FROM answers a JOIN doubts d ON d.id = a.doubt_id WHERE d.helper_id = ? AND a.rating >= 5',
          [userId]
        )
      ).c;
    case 'coding_games':
      return (
        await db.get("SELECT COUNT(*) AS c FROM game_scores WHERE user_id = ? AND game_slug = 'coding-challenge'", [
          userId,
        ])
      ).c;
    case 'physics_games':
      return (
        await db.get(
          "SELECT COUNT(*) AS c FROM game_scores WHERE user_id = ? AND game_slug = 'formula-master' AND category = 'Physics'",
          [userId]
        )
      ).c;
    case 'challenges_won':
      return (
        await db.get("SELECT COUNT(*) AS c FROM friend_challenges WHERE winner_id = ? AND status = 'completed'", [
          userId,
        ])
      ).c;
    case 'math_xp':
      return (
        (await db.get("SELECT COALESCE(xp, 0) AS x FROM user_expertise WHERE user_id = ? AND subject = 'Mathematics'", [
          userId,
        ]))?.x || 0
      );
    case 'dsa_xp':
      return (
        (
          await db.get(
            "SELECT COALESCE(xp, 0) AS x FROM user_expertise WHERE user_id = ? AND LOWER(subject) LIKE LOWER('%Data Structures%')",
            [userId]
          )
        )?.x || 0
      );
    case 'ai_modes':
      return (await db.get('SELECT COUNT(DISTINCT mode) AS c FROM ai_interactions WHERE user_id = ?', [userId])).c;
    case 'early_bird': {
      const hr = new Date().getHours();
      return hr < 8 ? 1 : 0;
    }
    case 'night_owl': {
      const hr = new Date().getHours();
      return (hr >= 23 || hr < 2) && gam.doubts_solved > 0 ? 1 : 0;
    }
    case 'daily_helped': {
      const startOfDay = new Date().setHours(0, 0, 0, 0);
      return (
        await db.get(
          "SELECT COUNT(DISTINCT author_id) AS c FROM doubts WHERE helper_id = ? AND status = 'Resolved' AND resolved_at >= ?",
          [userId, startOfDay]
        )
      ).c;
    }
    default:
      return 0;
  }
}

async function checkAndUnlockBadges(userId) {
  const gam = await db.get('SELECT * FROM user_gamification WHERE user_id = ?', [userId]);
  if (!gam) return [];
  const allBadges = await db.all('SELECT * FROM badges');
  const ownedRows = await db.all('SELECT badge_id FROM user_badges WHERE user_id = ?', [userId]);
  const ownedSet = new Set(ownedRows.map((r) => r.badge_id));
  const newlyUnlocked = [];
  const now = Date.now();

  for (const b of allBadges) {
    const val = await getMetricValue(userId, b.condition_type, gam);
    await db.run(
      `INSERT INTO badge_progress (user_id, badge_id, progress, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, badge_id) DO UPDATE SET progress = excluded.progress, updated_at = excluded.updated_at`,
      [userId, b.id, Math.min(val, b.condition_target), now]
    );

    if (!ownedSet.has(b.id) && val >= b.condition_target) {
      await db.run('INSERT INTO user_badges (id, user_id, badge_id, unlocked_at) VALUES (?, ?, ?, ?)', [
        uid('ub'),
        userId,
        b.id,
        now,
      ]);
      const latest = await db.get('SELECT xp FROM user_gamification WHERE user_id = ?', [userId]);
      const updatedXp = latest.xp + b.xp_reward;
      const lvlInfo = computeLevel(updatedXp);
      await db.run('UPDATE user_gamification SET xp = ?, level = ?, title = ? WHERE user_id = ?', [
        updatedXp,
        lvlInfo.level,
        lvlInfo.title,
        userId,
      ]);

      newlyUnlocked.push({ ...b, unlocked_at: now, new_level: lvlInfo.level, new_title: lvlInfo.title });
      await createNotification(
        userId,
        'achievement',
        `Congratulations! You unlocked ${b.name}!`,
        `${b.description} (+${b.xp_reward} XP)`,
        { badge: b, xpEarned: b.xp_reward, level: lvlInfo.level, title: lvlInfo.title }
      );
      emitToUser(userId, 'badge_unlocked', { badge: b, xpEarned: b.xp_reward, level: lvlInfo.level, title: lvlInfo.title });
    }
  }
  return newlyUnlocked;
}

module.exports = {
  LEVELS,
  BADGE_SEED,
  seedBadges,
  computeLevel,
  createNotification,
  updateStreak,
  awardXpAndReputation,
  checkAndUnlockBadges,
};
