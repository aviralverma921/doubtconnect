const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const outPath = path.join(__dirname, '..', 'server', '.release-meta.json');
const commit = (
  process.env.RENDER_GIT_COMMIT ||
  process.env.SOURCE_VERSION ||
  process.env.GIT_COMMIT ||
  'manual'
)
  .trim()
  .slice(0, 12);
const builtAt = Date.now();
const nonce = crypto.randomBytes(6).toString('hex');
const releaseId = `${commit}-${builtAt}-${nonce}`;

const payload = {
  releaseId,
  commit,
  builtAt,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`Generated release metadata: ${releaseId}`);
