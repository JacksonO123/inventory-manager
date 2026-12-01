import http from 'http';
import { WebSocketServer } from 'ws';
import { env } from './env';
import { PushListener } from './listen';
import { WsHub } from './ws';
import { verifyStreamToken } from '@invm/push-service';
import { sendJson } from './util';

const hub = new WsHub();
const listener = new PushListener();
listener.on('event', (event) => hub.fanout(event));

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }
  sendJson(res, 404, { message: 'Not found' });
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (socket, req) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const token = url.searchParams.get('token');

  const payload = token === null ? null : verifyStreamToken(token, env.BETTER_AUTH_SECRET);
  if (payload === null) {
    socket.close(4401, 'unauthorized');
    return;
  }

  hub.addSocket(payload.userId, payload.scopes, socket);
});

server.listen(env.PORT, () => {
  console.log(`[push-server] listening on port ${env.PORT}`);
  listener.start();
});

function shutdown() {
  console.log('[push-server] shutting down');
  listener.stop();
  hub.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
