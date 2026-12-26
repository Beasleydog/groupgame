import { createServer } from 'node:http';
import { createSocket } from 'node:dgram';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAX_MESSAGE_BYTES, WS_PATH, type ServerInfo } from '../shared/protocol';
import { Rooms, validCode } from './rooms';

const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT || 5180);
const host = process.env.HOST || (dev ? '0.0.0.0' : '127.0.0.1');
const root = fileURLToPath(new URL('./public/', import.meta.url));
const rooms = new Rooms();
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

async function lanAddress() {
  // UDP connect asks the routing table for a source address without sending a packet.
  const sock = createSocket('udp4');
  try {
    return await new Promise<string>((ok, fail) => {
      sock.on('error', fail);
      sock.connect(53, '1.1.1.1', () => ok(sock.address().address));
    });
  } catch {
    const ips = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i?.family === 'IPv4' && !i.internal);
    return (ips.find((i) => i?.address.startsWith('192.168.')) ?? ips[0])?.address ?? 'localhost';
  } finally {
    sock.close();
  }
}
const lan = dev ? 'http://' + (await lanAddress()) + ':' + port : '';
const server = createServer(async (req, res) => {
  const missing = () => {
    res.writeHead(404);
    res.end('Not found');
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return missing();
  let path: string;
  try {
    path = decodeURIComponent(req.url!.split('?')[0]);
  } catch {
    return missing();
  }
  if (!path.startsWith('/') || /[\\:\x00]/.test(path) || path.split('/').includes('..'))
    return missing();
  function json(value: object) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  }
  if (path === '/health')
    return json({ ok: true, ...rooms.stats(), uptime: Math.floor(process.uptime()) });
  if (path === '/api/info') {
    const joinUrl = (lan || process.env.PUBLIC_URL || 'http://' + req.headers.host).replace(/\/+$/, '');
    return json({ joinUrl } satisfies ServerInfo);
  }
  if (path === '/host') path = '/host.html';
  else if (path === '/' || validCode(path.slice(1).toUpperCase())) path = '/index.html';
  else if (!extname(path) && !path.startsWith('/@') && !path.startsWith('/node_modules/'))
    return missing();
  if (vite) {
    if (path === '/index.html' || path === '/host.html') req.url = path;
    return vite.middlewares(req, res, missing);
  }
  const file = resolve(root, path.slice(1));
  if (!file.startsWith(resolve(root) + sep)) return missing();
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': /^\/assets\/.+-[\w-]{8,}\.[\w]+$/.test(path)
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    });
    res.end(body);
  } catch {
    missing();
  }
});
const vite = dev
  ? await (
      await import('vite')
    ).createServer({
      appType: 'mpa',
      server: { middlewareMode: true, hmr: { server, path: '/vite-hmr' } },
    })
  : undefined;
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_MESSAGE_BYTES,
  perMessageDeflate: false,
});
server.on('upgrade', (req, socket, head) => {
  if (req.url?.split('?')[0] !== WS_PATH) {
    if (!dev) socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});
const pending = new WeakSet();
wss.on('connection', (ws, req) => {
  req.socket.setNoDelay(true);
  const peer = req.socket.remoteAddress?.replace(/^::ffff:/, '') ?? '';
  const forwarded = req.headers['x-forwarded-for']?.toString().split(',').at(-1)?.trim();
  const ip =
    (peer === '::1' || peer.startsWith('127.')) && forwarded && isIP(forwarded) ? forwarded : peer;
  const session = rooms.connect(ws, ip);
  ws.on('message', (data, binary) => {
    if (!binary) session.receive(data.toString());
  });
  ws.on('pong', () => pending.delete(ws));
  ws.on('error', () => ws.terminate());
  ws.on('close', session.disconnect);
});
const timer = setInterval(() => {
  for (const ws of wss.clients) {
    if (pending.has(ws)) ws.terminate();
    else {
      pending.add(ws);
      ws.ping();
    }
  }
}, 10000);
server.listen(port, host, () => {
  console.log('Local http://localhost:' + port);
  if (dev) console.log('LAN ' + lan);
});
async function stop() {
  clearInterval(timer);
  setTimeout(() => process.exit(0), 3000).unref();
  for (const ws of wss.clients) ws.close(1001);
  await Promise.all([
    vite?.close(),
    new Promise<void>((done) => server.close(() => done())),
    new Promise<void>((done) => wss.close(() => done())),
  ]);
  process.exit(0);
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
