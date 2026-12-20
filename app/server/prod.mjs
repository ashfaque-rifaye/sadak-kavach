// Production server (Cloud Run): serves the built app from dist/, the Gemini / Chirp 3 API (/api/*) and the
// realtime WebSocket relay (/relay) — the same things the Vite dev/preview server provides locally.
// Run:  npm run build && node server/prod.mjs   (PORT defaults to 8080)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { loadEnv } from './googleai.mjs';
import { aiMiddleware } from './aiApi.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
loadEnv(path.join(ROOT, '.env'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.webmanifest': 'application/manifest+json' };
const api = aiMiddleware();

async function serveStatic(req, res) {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  let file = path.join(DIST, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(DIST)) { res.statusCode = 403; return res.end(); }
  try { if (!(await stat(file)).isFile()) throw 0; } catch { file = path.join(DIST, 'index.html'); }
  const ext = path.extname(file).toLowerCase();
  res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.end(await readFile(file));
}

const server = http.createServer((req, res) => {
  api(req, res, () => serveStatic(req, res).catch(() => { res.statusCode = 500; res.end('error'); }));
});
const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  if (!req.url?.startsWith('/relay')) return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});
wss.on('connection', (ws) => ws.on('message', (d) => { for (const c of wss.clients) if (c !== ws && c.readyState === WebSocket.OPEN) c.send(d.toString()); }));
const port = Number(process.env.PORT || 8080);
server.listen(port, () => console.log(`Sadak Kavach on http://localhost:${port}`));
