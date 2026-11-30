// Idempotent institution directory seeder from genuine AISHE dataset.
// Usage: node scripts/seed-institutions.js
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db } = require('../server/db');

const DATA_FILE = path.join(__dirname, '..', 'data', 'seed-indian-colleges.json');
const SOURCE_LABEL = 'AISHE / VarthanV Indian-Colleges-List (2026-11-30)';

function cleanName(raw) {
  return String(raw || '')
    .replace(/\s*\(Id:\s*[^)]+\)\s*$/i, '')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function classifyCategory(name) {
  const l = name.toLowerCase();
  if (/engineering|institute of technology|\biit\b|\bnit\b|polytechnic/.test(l)) return 'Engineering College';
  if (/medical|dental|ayurved|pharmacy|nursing|mbbs/.test(l)) return 'Medical College';
  if (/management|business school|\bmba\b|\biim\b/.test(l)) return 'Management College';
  if (/university/.test(l)) return 'University';
  if (/school/.test(l)) return 'School';
  if (/degree|arts|science|commerce|mahavidyalaya|college/.test(l)) return 'General Degree College';
  return 'Other';
}

function stableId(norm) {
  return 'col_' + crypto.createHash('sha1').update(norm).digest('hex').slice(0, 14);
}

async function seedInstitutions(limit = Infinity) {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`Dataset not found at ${DATA_FILE}`);
  }
  await db.init();
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

  const existingRows = await db.all('SELECT name, normalized_name FROM colleges');
  const seenNorm = new Set(existingRows.map((r) => r.normalized_name || normalizeName(r.name)));
  const seenName = new Set(existingRows.map((r) => r.name.toLowerCase()));

  const toInsert = [];
  const now = Date.now();

  const sourceSlice = Number.isFinite(limit) ? raw.slice(0, limit) : raw;

  // First extract distinct universities, then colleges
  for (const row of sourceSlice) {
    const uniName = cleanName(row.university);
    if (uniName.length >= 3) {
      const norm = normalizeName(uniName);
      if (norm && !seenNorm.has(norm) && !seenName.has(uniName.toLowerCase())) {
        seenNorm.add(norm);
        seenName.add(uniName.toLowerCase());
        toInsert.push({
          id: stableId(norm),
          name: uniName,
          normalized_name: norm,
          university: uniName,
          city: String(row.district || '').trim(),
          state: String(row.state || '').trim(),
          country: 'India',
          category: 'University',
        });
      }
    }
    const colName = cleanName(row.college);
    if (colName.length >= 3) {
      const norm = normalizeName(colName);
      if (norm && !seenNorm.has(norm) && !seenName.has(colName.toLowerCase())) {
        seenNorm.add(norm);
        seenName.add(colName.toLowerCase());
        toInsert.push({
          id: stableId(norm),
          name: colName,
          normalized_name: norm,
          university: uniName,
          city: String(row.district || '').trim(),
          state: String(row.state || '').trim(),
          country: 'India',
          category: classifyCategory(colName),
        });
      }
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    await db.transaction(async (tx) => {
      if (db.isPg) {
        // Batch insert in chunks of 500 for fast PostgreSQL import
        for (let i = 0; i < toInsert.length; i += 500) {
          const chunk = toInsert.slice(i, i + 500);
          const vals = [];
          const placeholders = chunk
            .map((item, idx) => {
              const base = idx * 10;
              vals.push(
                item.id,
                item.name,
                item.normalized_name,
                item.university,
                item.city,
                item.state,
                item.country,
                item.category,
                SOURCE_LABEL,
                now
              );
              return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, 1, $${base + 10})`;
            })
            .join(', ');
          // Use raw pool/client query via tx.run? tx.run runs toPgPlaceholders, so use ? or direct
          // Actually since there are no ? inside values, toPgPlaceholders leaves $N untouched!
          const res = await tx.run(
            `INSERT INTO colleges (id, name, normalized_name, university, city, state, country, category, source, verified, created_at)
             VALUES ${placeholders} ON CONFLICT (name) DO NOTHING`,
            vals
          );
          inserted += res.changes;
        }
      } else {
        for (const item of toInsert) {
          const res = await tx.run(
            `INSERT INTO colleges (id, name, normalized_name, university, city, state, country, category, source, verified, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?) ON CONFLICT (name) DO NOTHING`,
            [
              item.id,
              item.name,
              item.normalized_name,
              item.university,
              item.city,
              item.state,
              item.country,
              item.category,
              SOURCE_LABEL,
              now,
            ]
          );
          inserted += res.changes;
        }
      }
    });
  }

  const totalRow = await db.get('SELECT COUNT(*) AS c FROM colleges');
  return {
    sourceRecords: raw.length,
    attempted: toInsert.length,
    inserted,
    skippedExisting: existingRows.length,
    totalInDb: totalRow.c,
    source: SOURCE_LABEL,
  };
}

if (require.main === module) {
  seedInstitutions()
    .then(async (res) => {
      console.log('Institution directory seed result:', res);
      await db.close();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await db.close();
      process.exit(1);
    });
}

module.exports = { seedInstitutions };
