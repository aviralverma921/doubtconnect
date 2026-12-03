// Safe, idempotent, transaction-wrapped SQLite -> PostgreSQL migration script.
// Usage: DATABASE_URL=postgres://... node scripts/migrate-sqlite-to-pg.js
require('dotenv').config();
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Pool, types } = require('pg');

types.setTypeParser(20, (val) => (val === null ? null : Number(val)));

const SQLITE_PATH = process.env.SQLITE_PATH || path.join(__dirname, '..', 'data', 'doubtconnect.db');
const DATABASE_URL = (process.env.DATABASE_URL || '').trim();

if (!DATABASE_URL) {
  console.error('ERROR: DATABASE_URL is required to run migration.');
  process.exit(1);
}

// Topological foreign-key order for all 19 tables
const TABLES = [
  { name: 'colleges', pk: ['id'] },
  { name: 'users', pk: ['id'] },
  { name: 'user_profiles', pk: ['user_id'] },
  { name: 'auth_tokens', pk: ['id'] },
  { name: 'connections', pk: ['id'] },
  { name: 'doubts', pk: ['id'] },
  { name: 'answers', pk: ['id'] },
  { name: 'messages', pk: ['id'] },
  { name: 'notifications', pk: ['id'] },
  { name: 'game_scores', pk: ['id'] },
  { name: 'badges', pk: ['id'] },
  { name: 'user_badges', pk: ['id'] },
  { name: 'badge_progress', pk: ['user_id', 'badge_id'] },
  { name: 'user_gamification', pk: ['user_id'] },
  { name: 'user_expertise', pk: ['id'] },
  { name: 'friend_challenges', pk: ['id'] },
  { name: 'ai_interactions', pk: ['id'] },
  { name: 'study_planner', pk: ['id'] },
  { name: 'focus_sessions', pk: ['id'] },
  { name: 'answer_ratings', pk: ['id'] },
  { name: 'answer_votes', pk: ['id'] },
  { name: 'answer_comments', pk: ['id'] },
  { name: 'xp_transactions', pk: ['id'] },
  { name: 'content_reports', pk: ['id'] },
  { name: 'contribution_streaks', pk: ['id'] },
  { name: 'notice_documents', pk: ['id'] },
  { name: 'conversation_states', pk: ['user_id', 'peer_id'] },
  { name: 'quizzes', pk: ['id'] },
  { name: 'quiz_questions', pk: ['id'] },
  { name: 'quiz_attempts', pk: ['id'] },
];

function rowsEqual(a, b, cols) {
  for (const c of cols) {
    const va = a[c] === undefined ? null : a[c];
    const vb = b[c] === undefined ? null : b[c];
    if (va !== vb && String(va) !== String(vb)) return false;
  }
  return true;
}

async function migrate() {
  // Open SQLite strictly read-only
  const sqlite = new DatabaseSync(SQLITE_PATH, { readOnly: true });
  const { db } = require('../server/db');
  await db.init();

  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  const client = await pool.connect();
  const summary = [];

  try {
    await client.query('BEGIN');

    for (const t of TABLES) {
      const hasTable = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
        .get(t.name);
      if (!hasTable) {
        summary.push({ table: t.name, sqlite: 0, inserted: 0, verifiedExisting: 0 });
        continue;
      }
      const rows = sqlite.prepare(`SELECT * FROM ${t.name}`).all();
      let inserted = 0;
      let verifiedExisting = 0;

      if (rows.length > 0) {
        const cols = Object.keys(rows[0]);
        const colList = cols.join(', ');
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const pkWhere = t.pk.map((k, i) => `${k} = $${i + 1}`).join(' AND ');

        for (const row of rows) {
          const pkVals = t.pk.map((k) => row[k]);
          const existing = await client.query(`SELECT ${colList} FROM ${t.name} WHERE ${pkWhere}`, pkVals);
          if (existing.rows.length > 0) {
            if (!rowsEqual(row, existing.rows[0], cols)) {
              throw new Error(`Conflict detected in table "${t.name}" for key ${JSON.stringify(pkVals)}: existing PostgreSQL row differs from SQLite.`);
            }
            verifiedExisting++;
          } else {
            const vals = cols.map((c) => row[c]);
            await client.query(`INSERT INTO ${t.name} (${colList}) VALUES (${placeholders})`, vals);
            inserted++;
          }
        }
      }

      summary.push({ table: t.name, sqlite: rows.length, inserted, verifiedExisting });
    }

    // Reset any serial/identity sequences if present
    const seqRows = await client.query(`
      SELECT table_name, column_name, pg_get_serial_sequence(table_name, column_name) AS seq
      FROM information_schema.columns
      WHERE table_schema = 'public'
    `);
    for (const s of seqRows.rows) {
      if (s.seq) {
        await client.query(`SELECT setval($1, COALESCE((SELECT MAX(${s.column_name}) FROM ${s.table_name}), 1))`, [s.seq]);
      }
    }

    await client.query('COMMIT');

    // Post-migration verification across all 19 tables
    for (const item of summary) {
      const pgCount = (await client.query(`SELECT COUNT(*) AS c FROM ${item.table}`)).rows[0].c;
      if (pgCount < item.sqlite) {
        throw new Error(`Verification failed for ${item.table}: SQLite=${item.sqlite}, PostgreSQL=${pgCount}`);
      }
      item.pg = pgCount;
    }

    // Foreign-key integrity checks
    const fkChecks = [
      ['user_profiles', 'SELECT COUNT(*) AS c FROM user_profiles up LEFT JOIN users u ON u.id = up.user_id WHERE u.id IS NULL'],
      ['doubts', 'SELECT COUNT(*) AS c FROM doubts d LEFT JOIN users u ON u.id = d.author_id WHERE u.id IS NULL'],
      ['answers', 'SELECT COUNT(*) AS c FROM answers a LEFT JOIN doubts d ON d.id = a.doubt_id WHERE d.id IS NULL'],
      ['user_badges', 'SELECT COUNT(*) AS c FROM user_badges ub LEFT JOIN badges b ON b.id = ub.badge_id WHERE b.id IS NULL'],
    ];
    for (const [name, q] of fkChecks) {
      const orphans = (await client.query(q)).rows[0].c;
      if (orphans > 0) throw new Error(`Foreign key integrity check failed on ${name}: ${orphans} orphan rows.`);
    }

    console.table(summary);
    console.log('Migration and verification of all 19 tables completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Migration aborted and rolled back:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
    await db.close();
    sqlite.close();
  }
}

migrate();
