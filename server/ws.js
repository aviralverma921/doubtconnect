const { WebSocketServer } = require('ws');
const { verifySessionDetailed } = require('./security');

const clients = new Map(); // userId -> Set<WebSocket>

function parseCookieToken(cookieHeader = '') {
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === 'dc_session') {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function initWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws, req) => {
    const token = parseCookieToken(req.headers.cookie || '');
    const check = verifySessionDetailed(token);
    if (!check.valid) {
      ws.close(1008, check.reason === 'release_updated' ? 'RELEASE_UPDATED' : 'Unauthorized');
      return;
    }

    const userId = check.data.uid;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(ws);

    ws.on('close', () => {
      const set = clients.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) clients.delete(userId);
      }
    });
  });
}

function emitToUser(userId, event, data) {
  const set = clients.get(userId);
  if (!set) return;
  const msg = JSON.stringify({ event, data });
  for (const ws of set) {
    if (ws.readyState === 1) ws.send(msg);
  }
}

module.exports = { initWebSocket, emitToUser };
