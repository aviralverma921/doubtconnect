require('dotenv').config();
const express = require('express');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, UPLOAD_DIR } = require('./server/db');
const { attachUser } = require('./server/security');
const { isEmailConfigured, buildOtpEmailHtml, sendMail } = require('./server/mailer');
const { initWebSocket } = require('./server/ws');
const { seedBadges } = require('./server/gamification');
const { getCurrentReleaseId } = require('./server/release');

const authRoutes = require('./server/routes/auth');
const communityRoutes = require('./server/routes/community');
const gamesRoutes = require('./server/routes/games');
const gamificationRoutes = require('./server/routes/gamification');
const doubtsRoutes = require('./server/routes/doubts');
const aiRoutes = require('./server/routes/ai');
const notice2actionRoutes = require('./server/routes/notice2action');
const { router: quizRoutes, seedStarterQuizzes } = require('./server/routes/quizzes');
const learningRoutes = require('./server/routes/learning');

const PORT = process.env.PORT || 3000;
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

function buildCsp() {
  return "default-src 'self'; script-src 'self' 'unsafe-inline' https://telegram.org; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' ws: wss:; frame-src https://oauth.telegram.org;";
}

app.use((req, res, next) => {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': buildCsp(),
  };
  if (process.env.NODE_ENV === 'production') {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  res.set(headers);
  next();
});

const hits = new Map();
app.use('/api', (req, res, next) => {
  const now = Date.now();
  const k = req.ip;
  const h = (hits.get(k) || []).filter((t) => now - t < 60000);
  h.push(now);
  hits.set(k, h);
  if (h.length > 300) return res.status(429).json({ error: 'Too many requests' });
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use(attachUser);

app.get('/api/health', async (_req, res) => {
  try {
    await db.get('SELECT 1 AS ok');
    res.json({ ok: true, database: db.isPg ? 'postgresql' : 'sqlite' });
  } catch (err) {
    console.error('Health check database error:', err?.message || 'Unknown error');
    res.status(503).json({ ok: false, error: 'Database connectivity check failed' });
  }
});

const resendTestHits = new Map();
app.post('/api/debug/test-resend', async (req, res) => {
  const secret = (process.env.RESEND_TEST_SECRET || '').trim();
  const headerSecret = String(req.headers['x-test-secret'] || '');
  const hasValidSecret =
    Boolean(secret) &&
    headerSecret.length === secret.length &&
    crypto.timingSafeEqual(Buffer.from(headerSecret), Buffer.from(secret));

  if (!req.user && !hasValidSecret) {
    return res.status(401).json({ error: 'Authentication required to run the Resend delivery test.' });
  }

  const now = Date.now();
  const rateKey = req.user?.id || req.ip;
  const recent = (resendTestHits.get(rateKey) || []).filter((t) => now - t < 5 * 60 * 1000);
  if (recent.length >= 5) {
    return res.status(429).json({ error: 'Too many test email requests. Please wait a few minutes.' });
  }
  recent.push(now);
  resendTestHits.set(rateKey, recent);

  const TEST_RECIPIENT = 'aviralverma2050@gmail.com';
  const configuredFrom = process.env.EMAIL_FROM || process.env.RESEND_FROM || 'DoubtConnect <onboarding@resend.dev>';
  const fromMatch = String(configuredFrom).match(/@([a-zA-Z0-9.-]+)/);
  const fromDomain = fromMatch ? fromMatch[1] : 'unknown';

  const result = await sendMail({
    to: TEST_RECIPIENT,
    subject: 'DoubtConnect Resend Delivery Test',
    text: 'This is a safe test email from DoubtConnect confirming Resend API delivery.',
    html: buildOtpEmailHtml({
      title: 'Resend Delivery Test',
      subtitle: 'This is a safe diagnostic email from DoubtConnect confirming that Resend API delivery is working.',
      code: 'TEST01',
      expiresMinutes: 5,
    }),
  });

  res.status(result.sent ? 200 : result.configured ? 502 : 503).json({
    ok: result.sent,
    to: TEST_RECIPIENT,
    fromDomain,
    emailConfigured: isEmailConfigured(),
    sent: result.sent,
    id: result.id || null,
    errorName: result.errorName || null,
    statusCode: result.statusCode || null,
    reason: result.reason || null,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/games', gamesRoutes);
app.use('/api/gamification', gamificationRoutes);
app.use('/api/doubts', doubtsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/notice2action', notice2actionRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/learning', learningRoutes);

app.use('/uploads', express.static(UPLOAD_DIR));
app.get('/uploads/:filename', async (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!filename) return res.status(404).end();
  try {
    const row = await db.get(
      'SELECT attachment_data, attachment_mime, attachment_name FROM doubts WHERE attachment_url = ?',
      [`/uploads/${filename}`]
    );
    if (!row || !row.attachment_data) return res.status(404).json({ error: 'Attachment not found' });
    const buf = Buffer.from(row.attachment_data, 'base64');
    res.setHeader('Content-Type', row.attachment_mime || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch {
    res.status(404).end();
  }
});

const clientDist = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.status(503).send('Frontend build missing. Run npm run build.');
  });
}

// Express 4 centralized async error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Internal server error' });
});

const server = http.createServer(app);
initWebSocket(server);

async function initApp() {
  getCurrentReleaseId();
  await db.init();
  await seedBadges();
  await seedStarterQuizzes();
}

if (require.main === module) {
  initApp()
    .then(() => {
      console.log(`DoubtConnect active release: ${getCurrentReleaseId()}`);
      server.listen(PORT, () => console.log(`DoubtConnect running on http://localhost:${PORT} (${db.isPg ? 'PostgreSQL' : 'SQLite'})`));
    })
    .catch((err) => {
      console.error('Failed to initialize application:', err);
      process.exit(1);
    });
}

module.exports = { app, server, initApp };
