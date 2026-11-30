require('dotenv').config();
const express = require('express');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { db, UPLOAD_DIR } = require('./server/db');
const { attachUser } = require('./server/security');
const { initWebSocket } = require('./server/ws');
const { seedBadges } = require('./server/gamification');

const authRoutes = require('./server/routes/auth');
const communityRoutes = require('./server/routes/community');
const gamesRoutes = require('./server/routes/games');
const gamificationRoutes = require('./server/routes/gamification');
const doubtsRoutes = require('./server/routes/doubts');
const aiRoutes = require('./server/routes/ai');
const learningRoutes = require('./server/routes/learning');

const PORT = process.env.PORT || 3000;
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const TELEGRAM_CSP_PATHS = new Set(['/login', '/settings']);

function buildCsp(allowEval) {
  const scriptSrc = allowEval
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://telegram.org"
    : "script-src 'self' 'unsafe-inline' https://telegram.org";
  return `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' ws: wss:; frame-src https://oauth.telegram.org;`;
}

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': buildCsp(TELEGRAM_CSP_PATHS.has(req.path)),
  });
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

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/games', gamesRoutes);
app.use('/api/gamification', gamificationRoutes);
app.use('/api/doubts', doubtsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/learning', learningRoutes);

app.use('/uploads', express.static(UPLOAD_DIR));

const clientDist = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.use(express.static(path.join(__dirname, 'public')));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
  await db.init();
  await seedBadges();
}

if (require.main === module) {
  initApp()
    .then(() => {
      server.listen(PORT, () => console.log(`DoubtConnect running on http://localhost:${PORT} (${db.isPg ? 'PostgreSQL' : 'SQLite'})`));
    })
    .catch((err) => {
      console.error('Failed to initialize application:', err);
      process.exit(1);
    });
}

module.exports = { app, server, initApp };
