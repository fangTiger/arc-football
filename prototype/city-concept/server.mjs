// 概念场景静态服务器：/ → 本目录，/three/ → 项目内 node_modules/three，/app/ → 项目 src/（真实比赛渲染模块，只读）
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const ROOT = new URL('.', import.meta.url).pathname;
const THREE_DIR = new URL('../../node_modules/three/', import.meta.url).pathname;
const APP_DIR = new URL('../../src/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const port = Number(process.argv[2] || 8977);
createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = url.startsWith('/three/') ? join(THREE_DIR, normalize(url.slice(7))) : url.startsWith('/app/') ? join(APP_DIR, normalize(url.slice(5))) : join(ROOT, normalize(url === '/' ? '/index.html' : url));
  try { const b = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); }
  catch { res.writeHead(404); res.end('not found'); }
}).listen(port, '127.0.0.1', () => console.log('概念场景：http://127.0.0.1:' + port));
