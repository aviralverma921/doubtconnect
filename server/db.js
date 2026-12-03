const fs = require('node:fs');
const path = require('node:path');
const { Pool, types } = require('pg');

// Parse PostgreSQL BIGINT (OID 20) as JavaScript Number (safe for Date.now() ms and COUNT(*))
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'doubtconnect.db');
const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
const IS_PROD = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
const isPg = Boolean(DATABASE_URL);

if (IS_PROD && !isPg) {
  throw new Error(
    'FATAL: DATABASE_URL environment variable is required in production. Refusing to fall back to ephemeral SQLite.'
  );
}

/**
 * State-machine SQL lexer that converts unquoted `?` positional placeholders
 * to PostgreSQL `$1, $2, ...` without touching string literals, identifiers,
 * dollar-quoted blocks, or SQL comments.
 */
function toPgPlaceholders(sql) {
  let out = '';
  let idx = 0;
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];

    // Single-quoted string literal
    if (ch === "'") {
      out += ch;
      i++;
      while (i < n) {
        out += sql[i];
        if (sql[i] === "'") {
          if (i + 1 < n && sql[i + 1] === "'") {
            out += sql[i + 1];
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // Double-quoted identifier
    if (ch === '"') {
      out += ch;
      i++;
      while (i < n) {
        out += sql[i];
        if (sql[i] === '"') {
          if (i + 1 < n && sql[i + 1] === '"') {
            out += sql[i + 1];
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // Line comment --
    if (ch === '-' && i + 1 < n && sql[i + 1] === '-') {
      while (i < n && sql[i] !== '\n') {
        out += sql[i++];
      }
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && i + 1 < n && sql[i + 1] === '*') {
      out += '/*';
      i += 2;
      while (i < n) {
        if (sql[i] === '*' && i + 1 < n && sql[i + 1] === '/') {
          out += '*/';
          i += 2;
          break;
        }
        out += sql[i++];
      }
      continue;
    }

    // Dollar-quoted string $tag$...$tag$
    if (ch === '$') {
      let j = i + 1;
      while (j < n && ((sql[j] >= 'a' && sql[j] <= 'z') || (sql[j] >= 'A' && sql[j] <= 'Z') || (sql[j] >= '0' && sql[j] <= '9') || sql[j] === '_')) {
        j++;
      }
      if (j < n && sql[j] === '$') {
        const tag = sql.slice(i, j + 1);
        out += tag;
        i = j + 1;
        const end = sql.indexOf(tag, i);
        if (end === -1) {
          out += sql.slice(i);
          i = n;
        } else {
          out += sql.slice(i, end + tag.length);
          i = end + tag.length;
        }
        continue;
      }
    }

    // Unquoted placeholder
    if (ch === '?') {
      idx++;
      out += `$${idx}`;
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

const SCHEMA_STATEMENTS = (pgMode) => {
  const INT_TS = pgMode ? 'BIGINT' : 'INTEGER';
  const BOOL_INT = pgMode ? 'SMALLINT' : 'INTEGER';
  return [
    `CREATE TABLE IF NOT EXISTS colleges (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      normalized_name TEXT DEFAULT '',
      university TEXT DEFAULT '',
      city TEXT DEFAULT '',
      state TEXT DEFAULT '',
      country TEXT DEFAULT '',
      category TEXT DEFAULT 'college',
      source TEXT DEFAULT '',
      total_points INTEGER DEFAULT 0,
      verified ${BOOL_INT} DEFAULT 0,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      username TEXT UNIQUE,
      password_hash TEXT,
      full_name TEXT NOT NULL,
      mobile_country_code TEXT DEFAULT '',
      mobile_number TEXT DEFAULT '',
      date_of_birth TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student',
      provider TEXT NOT NULL DEFAULT 'email',
      provider_id TEXT,
      telegram_id TEXT UNIQUE,
      email_verified ${BOOL_INT} NOT NULL DEFAULT 0,
      avatar_url TEXT DEFAULT '',
      created_at ${INT_TS} NOT NULL,
      last_login_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT REFERENCES colleges(id),
      college_name TEXT DEFAULT '',
      university_name TEXT DEFAULT '',
      school_name TEXT DEFAULT '',
      education_level TEXT DEFAULT '',
      city TEXT DEFAULT '',
      district TEXT DEFAULT '',
      state TEXT DEFAULT '',
      country TEXT DEFAULT '',
      postal_code TEXT DEFAULT '',
      address TEXT DEFAULT '',
      course TEXT DEFAULT '',
      stream_branch TEXT DEFAULT '',
      department TEXT DEFAULT '',
      degree TEXT DEFAULT '',
      academic_year TEXT DEFAULT '',
      semester TEXT DEFAULT '',
      graduation_year TEXT DEFAULT '',
      student_id_card TEXT DEFAULT '',
      preferred_language TEXT DEFAULT '',
      interests_json TEXT DEFAULT '[]',
      bio TEXT DEFAULT '',
      skills_json TEXT DEFAULT '[]',
      langs_json TEXT DEFAULT '[]',
      availability TEXT DEFAULT 'Available',
      is_verified_helper ${BOOL_INT} DEFAULT 0,
      privacy_json TEXT DEFAULT '{"showInSearch":true,"allowRequests":true,"showOnline":true,"publicProfile":true}',
      online_status ${BOOL_INT} DEFAULT 1,
      last_seen_at ${INT_TS} NOT NULL,
      featured_badges_json TEXT DEFAULT '[]',
      active_frame TEXT DEFAULT 'default',
      active_theme TEXT DEFAULT 'indigo'
    )`,
    `CREATE TABLE IF NOT EXISTS auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      type TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at ${INT_TS} NOT NULL,
      used_at ${INT_TS},
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at ${INT_TS} NOT NULL,
      updated_at ${INT_TS} NOT NULL,
      UNIQUE(requester_id, receiver_id)
    )`,
    `CREATE TABLE IF NOT EXISTS doubts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      stuck_point TEXT DEFAULT '',
      language TEXT DEFAULT '',
      difficulty TEXT DEFAULT 'Intermediate',
      is_anonymous ${BOOL_INT} DEFAULT 0,
      attachment_url TEXT DEFAULT '',
      attachment_name TEXT DEFAULT '',
      attachment_data TEXT DEFAULT '',
      attachment_mime TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Matching',
      helper_id TEXT REFERENCES users(id),
      declined_json TEXT DEFAULT '[]',
      created_at ${INT_TS} NOT NULL,
      resolved_at ${INT_TS}
    )`,
    `CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      doubt_id TEXT NOT NULL REFERENCES doubts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      is_accepted ${BOOL_INT} DEFAULT 0,
      rating DOUBLE PRECISION,
      avg_rating DOUBLE PRECISION DEFAULT 0,
      rating_count INTEGER NOT NULL DEFAULT 0,
      helpful_count INTEGER NOT NULL DEFAULT 0,
      helpful_reward_given ${BOOL_INT} NOT NULL DEFAULT 0,
      feedback TEXT DEFAULT '',
      created_at ${INT_TS} NOT NULL,
      updated_at ${INT_TS}
    )`,
    `CREATE TABLE IF NOT EXISTS answer_ratings (
      id TEXT PRIMARY KEY,
      answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
      doubt_id TEXT NOT NULL REFERENCES doubts(id) ON DELETE CASCADE,
      rater_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      feedback TEXT DEFAULT '',
      xp_awarded INTEGER NOT NULL DEFAULT 0,
      created_at ${INT_TS} NOT NULL,
      updated_at ${INT_TS} NOT NULL,
      UNIQUE(answer_id, rater_id)
    )`,
    `CREATE TABLE IF NOT EXISTS answer_votes (
      id TEXT PRIMARY KEY,
      answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at ${INT_TS} NOT NULL,
      UNIQUE(answer_id, user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS answer_comments (
      id TEXT PRIMARY KEY,
      answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
      doubt_id TEXT NOT NULL REFERENCES doubts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS xp_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      description TEXT NOT NULL,
      doubt_id TEXT REFERENCES doubts(id) ON DELETE SET NULL,
      answer_id TEXT REFERENCES answers(id) ON DELETE SET NULL,
      meta_json TEXT DEFAULT '{}',
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS content_reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      category TEXT NOT NULL,
      details TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at ${INT_TS} NOT NULL,
      UNIQUE(reporter_id, target_type, target_id)
    )`,
    `CREATE TABLE IF NOT EXISTS contribution_streaks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_date TEXT NOT NULL,
      answers_count INTEGER NOT NULL DEFAULT 0,
      created_at ${INT_TS} NOT NULL,
      UNIQUE(user_id, activity_date)
    )`,
    `CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      doubt_id TEXT,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      meta_json TEXT DEFAULT '{}',
      is_read ${BOOL_INT} DEFAULT 0,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS game_scores (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_slug TEXT NOT NULL,
      category TEXT DEFAULT '',
      difficulty TEXT DEFAULT 'beginner',
      score INTEGER NOT NULL,
      accuracy DOUBLE PRECISION DEFAULT 100,
      duration_sec INTEGER DEFAULT 0,
      xp_awarded INTEGER DEFAULT 0,
      is_daily ${BOOL_INT} DEFAULT 0,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS badges (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      rarity TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      xp_reward INTEGER NOT NULL,
      is_secret ${BOOL_INT} DEFAULT 0,
      condition_type TEXT NOT NULL,
      condition_target INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS user_badges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_id TEXT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      unlocked_at ${INT_TS} NOT NULL,
      UNIQUE(user_id, badge_id)
    )`,
    `CREATE TABLE IF NOT EXISTS badge_progress (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_id TEXT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      progress INTEGER NOT NULL DEFAULT 0,
      updated_at ${INT_TS} NOT NULL,
      PRIMARY KEY(user_id, badge_id)
    )`,
    `CREATE TABLE IF NOT EXISTS user_gamification (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp INTEGER DEFAULT 0,
      reputation INTEGER DEFAULT 0,
      level INTEGER DEFAULT 1,
      title TEXT DEFAULT 'Curious Learner',
      streak_days INTEGER DEFAULT 0,
      last_active_date TEXT DEFAULT '',
      doubts_solved INTEGER DEFAULT 0,
      students_helped INTEGER DEFAULT 0,
      games_completed INTEGER DEFAULT 0,
      quizzes_won INTEGER DEFAULT 0,
      formula_streak INTEGER DEFAULT 0,
      quiz_streak INTEGER DEFAULT 0,
      daily_missions_json TEXT DEFAULT '{}',
      unlocked_cosmetics_json TEXT DEFAULT '["default","indigo"]'
    )`,
    `CREATE TABLE IF NOT EXISTS user_expertise (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      xp INTEGER DEFAULT 0,
      level TEXT DEFAULT 'Beginner',
      verified_external ${BOOL_INT} DEFAULT 0,
      UNIQUE(user_id, subject)
    )`,
    `CREATE TABLE IF NOT EXISTS friend_challenges (
      id TEXT PRIMARY KEY,
      challenger_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      opponent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_type TEXT NOT NULL,
      questions_json TEXT NOT NULL,
      challenger_score INTEGER,
      opponent_score INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      winner_id TEXT,
      created_at ${INT_TS} NOT NULL,
      completed_at ${INT_TS}
    )`,
    `CREATE TABLE IF NOT EXISTS ai_interactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      doubt_id TEXT,
      mode TEXT NOT NULL,
      prompt TEXT NOT NULL,
      response TEXT NOT NULL,
      provider TEXT NOT NULL,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS study_planner (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      done ${BOOL_INT} DEFAULT 0,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS focus_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      minutes INTEGER NOT NULL,
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS notice_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      original_filename TEXT DEFAULT '',
      mime_type TEXT DEFAULT '',
      extracted_content TEXT DEFAULT '',
      analysis_json TEXT NOT NULL,
      created_at ${INT_TS} NOT NULL,
      updated_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS conversation_states (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      archived ${BOOL_INT} NOT NULL DEFAULT 0,
      marked_unread ${BOOL_INT} NOT NULL DEFAULT 0,
      cleared_before ${INT_TS} NOT NULL DEFAULT 0,
      updated_at ${INT_TS} NOT NULL,
      PRIMARY KEY(user_id, peer_id)
    )`,
    `CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      creator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      education_level TEXT DEFAULT 'All',
      class_grade TEXT DEFAULT '',
      institution TEXT DEFAULT '',
      course TEXT DEFAULT '',
      branch_stream TEXT DEFAULT '',
      semester TEXT DEFAULT '',
      subject TEXT NOT NULL DEFAULT 'General',
      chapter TEXT DEFAULT '',
      topic TEXT DEFAULT '',
      subtopic TEXT DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'Medium',
      question_count INTEGER NOT NULL DEFAULT 5,
      time_limit_sec INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL DEFAULT 'practice',
      practice_immediate_feedback ${BOOL_INT} NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'public',
      min_participants INTEGER NOT NULL DEFAULT 1,
      shuffle_questions ${BOOL_INT} NOT NULL DEFAULT 1,
      shuffle_options ${BOOL_INT} NOT NULL DEFAULT 1,
      is_system ${BOOL_INT} NOT NULL DEFAULT 0,
      start_at ${INT_TS},
      end_at ${INT_TS},
      created_at ${INT_TS} NOT NULL,
      updated_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS quiz_questions (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL,
      explanation TEXT DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'Medium',
      subject TEXT DEFAULT '',
      chapter TEXT DEFAULT '',
      topic TEXT DEFAULT '',
      created_at ${INT_TS} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress',
      question_order_json TEXT NOT NULL,
      option_maps_json TEXT NOT NULL,
      answers_json TEXT NOT NULL DEFAULT '{}',
      review_flags_json TEXT NOT NULL DEFAULT '[]',
      score INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      incorrect_count INTEGER NOT NULL DEFAULT 0,
      unanswered_count INTEGER NOT NULL DEFAULT 0,
      accuracy DOUBLE PRECISION NOT NULL DEFAULT 0,
      time_taken_sec INTEGER NOT NULL DEFAULT 0,
      analytics_json TEXT NOT NULL DEFAULT '{}',
      started_at ${INT_TS} NOT NULL,
      expires_at ${INT_TS},
      submitted_at ${INT_TS}
    )`,
    `CREATE TABLE IF NOT EXISTS user_tours (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      onboarding_completed ${BOOL_INT} NOT NULL DEFAULT 0,
      onboarding_skipped ${BOOL_INT} NOT NULL DEFAULT 0,
      onboarding_step INTEGER NOT NULL DEFAULT 0,
      last_seen_release TEXT DEFAULT '',
      last_seen_whats_new_version TEXT DEFAULT '',
      whats_new_skipped ${BOOL_INT} NOT NULL DEFAULT 0,
      updated_at ${INT_TS} NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_users_provider ON users(provider, provider_id)',
    'CREATE INDEX IF NOT EXISTS idx_profiles_college ON user_profiles(college_id)',
    'CREATE INDEX IF NOT EXISTS idx_tokens_email_type ON auth_tokens(email, type)',
    'CREATE INDEX IF NOT EXISTS idx_doubts_status_created ON doubts(status, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_messages_doubt ON messages(doubt_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_game_scores_user ON game_scores(user_id, game_slug, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_answers_doubt ON answers(doubt_id, is_accepted DESC, created_at ASC)',
    'CREATE INDEX IF NOT EXISTS idx_answer_ratings_ans ON answer_ratings(answer_id)',
    'CREATE INDEX IF NOT EXISTS idx_answer_votes_ans ON answer_votes(answer_id)',
    'CREATE INDEX IF NOT EXISTS idx_answer_comments_ans ON answer_comments(answer_id, created_at ASC)',
    'CREATE INDEX IF NOT EXISTS idx_xp_tx_user ON xp_transactions(user_id, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_reports_status ON content_reports(status, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_streaks_user_date ON contribution_streaks(user_id, activity_date DESC)',
    'CREATE INDEX IF NOT EXISTS idx_notice_docs_user ON notice_documents(user_id, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_conv_states_user ON conversation_states(user_id, archived)',
    'CREATE INDEX IF NOT EXISTS idx_messages_direct ON messages(sender_id, recipient_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_quizzes_filters ON quizzes(subject, difficulty, class_grade)',
    'CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz ON quiz_questions(quiz_id)',
    'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user ON quiz_attempts(user_id, quiz_id, status)',
  ];
};

let pool = null;
let sqliteDb = null;

if (isPg) {
  const needsSsl =
    process.env.PG_SSL === 'true' ||
    (process.env.PG_SSL !== 'false' && (IS_PROD || /render\.com|sslmode=require/i.test(DATABASE_URL)));
  pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err?.message || 'Unknown error');
  });
} else {
  const { DatabaseSync } = require('node:sqlite');
  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
}

function makePgExecutor(client) {
  return {
    async get(sql, params = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows[0];
    },
    async all(sql, params = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows;
    },
    async run(sql, params = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return { changes: res.rowCount || 0 };
    },
  };
}

let initialized = false;
const db = {
  isPg,
  async init() {
    if (initialized) return;
    const alterCols = [
      ['colleges', 'normalized_name', "TEXT DEFAULT ''"],
      ['colleges', 'state', "TEXT DEFAULT ''"],
      ['colleges', 'country', "TEXT DEFAULT ''"],
      ['colleges', 'category', "TEXT DEFAULT 'college'"],
      ['colleges', 'source', "TEXT DEFAULT ''"],
      ['users', 'username', 'TEXT'],
      ['users', 'mobile_country_code', "TEXT DEFAULT ''"],
      ['users', 'mobile_number', "TEXT DEFAULT ''"],
      ['users', 'date_of_birth', "TEXT DEFAULT ''"],
      ['users', 'telegram_id', 'TEXT'],
      ['user_profiles', 'school_name', "TEXT DEFAULT ''"],
      ['user_profiles', 'education_level', "TEXT DEFAULT ''"],
      ['user_profiles', 'district', "TEXT DEFAULT ''"],
      ['user_profiles', 'state', "TEXT DEFAULT ''"],
      ['user_profiles', 'country', "TEXT DEFAULT ''"],
      ['user_profiles', 'postal_code', "TEXT DEFAULT ''"],
      ['user_profiles', 'address', "TEXT DEFAULT ''"],
      ['user_profiles', 'stream_branch', "TEXT DEFAULT ''"],
      ['user_profiles', 'graduation_year', "TEXT DEFAULT ''"],
      ['user_profiles', 'student_id_card', "TEXT DEFAULT ''"],
      ['user_profiles', 'preferred_language', "TEXT DEFAULT ''"],
      ['user_profiles', 'interests_json', "TEXT DEFAULT '[]'"],
      ['auth_tokens', 'attempts', 'INTEGER NOT NULL DEFAULT 0'],
      ['answers', 'avg_rating', 'DOUBLE PRECISION DEFAULT 0'],
      ['answers', 'rating_count', 'INTEGER NOT NULL DEFAULT 0'],
      ['answers', 'helpful_count', 'INTEGER NOT NULL DEFAULT 0'],
      ['answers', 'helpful_reward_given', `${isPg ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0`],
      ['answers', 'updated_at', isPg ? 'BIGINT' : 'INTEGER'],
      ['user_gamification', 'longest_streak', 'INTEGER NOT NULL DEFAULT 0'],
      ['doubts', 'attachment_data', "TEXT DEFAULT ''"],
      ['doubts', 'attachment_mime', "TEXT DEFAULT ''"],
      ['notifications', 'sender_id', 'TEXT'],
      ['messages', 'is_read', 'INTEGER NOT NULL DEFAULT 0'],
      ['messages', 'deleted_for_sender', 'INTEGER NOT NULL DEFAULT 0'],
      ['messages', 'deleted_for_recipient', 'INTEGER NOT NULL DEFAULT 0'],
      ['messages', 'edited_at', isPg ? 'BIGINT' : 'INTEGER'],
    ];

    if (isPg) {
      for (const stmt of SCHEMA_STATEMENTS(true)) {
        await pool.query(stmt);
      }
      for (const [tbl, col, def] of alterCols) {
        await pool.query(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS ${col} ${def}`);
      }
      await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(LOWER(username)) WHERE username IS NOT NULL');
      await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id) WHERE telegram_id IS NOT NULL');
      await pool.query('CREATE INDEX IF NOT EXISTS idx_colleges_norm ON colleges(normalized_name)');
      await pool.query('CREATE INDEX IF NOT EXISTS idx_colleges_loc ON colleges(country, state, category)');
      await pool.query('CREATE INDEX IF NOT EXISTS idx_profiles_loc ON user_profiles(country, state, city)');
    } else {
      for (const stmt of SCHEMA_STATEMENTS(false)) {
        sqliteDb.exec(stmt);
      }
      for (const [tbl, col, def] of alterCols) {
        const cols = sqliteDb.prepare(`PRAGMA table_info(${tbl})`).all();
        if (!cols.some((c) => c.name === col)) {
          sqliteDb.exec(`ALTER TABLE ${tbl} ADD COLUMN ${col} ${def}`);
        }
      }
      sqliteDb.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(LOWER(username)) WHERE username IS NOT NULL');
      sqliteDb.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id) WHERE telegram_id IS NOT NULL');
      sqliteDb.exec('CREATE INDEX IF NOT EXISTS idx_colleges_norm ON colleges(normalized_name)');
      sqliteDb.exec('CREATE INDEX IF NOT EXISTS idx_colleges_loc ON colleges(country, state, category)');
      sqliteDb.exec('CREATE INDEX IF NOT EXISTS idx_profiles_loc ON user_profiles(country, state, city)');
    }
    initialized = true;
  },
  async get(sql, params = []) {
    await db.init();
    if (isPg) {
      const res = await pool.query(toPgPlaceholders(sql), params);
      return res.rows[0];
    }
    return sqliteDb.prepare(sql).get(...params);
  },
  async all(sql, params = []) {
    await db.init();
    if (isPg) {
      const res = await pool.query(toPgPlaceholders(sql), params);
      return res.rows;
    }
    return sqliteDb.prepare(sql).all(...params);
  },
  async run(sql, params = []) {
    await db.init();
    if (isPg) {
      const res = await pool.query(toPgPlaceholders(sql), params);
      return { changes: res.rowCount || 0 };
    }
    const info = sqliteDb.prepare(sql).run(...params);
    return { changes: info.changes || 0 };
  },
  async transaction(fn) {
    await db.init();
    if (isPg) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(makePgExecutor(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      sqliteDb.exec('BEGIN');
      try {
        const result = await fn(db);
        sqliteDb.exec('COMMIT');
        return result;
      } catch (err) {
        sqliteDb.exec('ROLLBACK');
        throw err;
      }
    }
  },
  async close() {
    if (pool) await pool.end();
    if (sqliteDb) sqliteDb.close();
  },
};

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = {
  db,
  pool,
  DATA_DIR,
  UPLOAD_DIR,
  DB_PATH,
  toPgPlaceholders,
  asyncHandler,
};
