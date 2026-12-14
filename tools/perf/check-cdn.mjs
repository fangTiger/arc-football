import { performance } from 'node:perf_hooks';
import { readBoundedBody } from '../../src/chain/bounded-body.js';
import { RECENT_VENUES } from '../../src/chain/recent-contract.js';

// 默认每种快照只读一次，使用线上原始缓存键，不强制刷新。
const origin = new URL(process.env.RECENT_CDN_ORIGIN ?? 'https://nightcity.captain-dock.xyz');
const scopes = process.argv.slice(2);
const routes = scopes.length ? scopes : ['map', 'all', 'curve', 'launchpad'];
const supported = ['map', 'curve', 'curve-latest', 'all', ...RECENT_VENUES];
if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password
    || routes.length > supported.length || routes.some(scope => !supported.includes(scope))) {
  throw new Error('请提供 HTTP(S) 站点和有效的近期快照名称');
}

for (const scope of new Set(routes)) {
  const query = { map: 'map', curve: 'curve=', 'curve-latest': 'curve=latest' }[scope] ?? 'venue=' + scope;
  const url = new URL('/api/recent?' + query, origin);
  const started = performance.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(9000), redirect: 'error' });
    const headersMs = Math.round(performance.now() - started);
    const { text, bytes } = await readBoundedBody(response, 4_500_000);
    const elapsed = Math.round(performance.now() - started);
    const body = JSON.parse(text);
    const generatedAt = Number.isFinite(body.generatedAt) ? new Date(body.generatedAt).toISOString() : '—';
    console.log(`${url.pathname}${url.search} HTTP ${response.status} x-vercel-cache=${response.headers.get('x-vercel-cache') ?? '—'}`
      + ` age=${response.headers.get('age') ?? '—'} 响应头=${headersMs}ms 完成=${elapsed}ms JSON=${bytes}B generatedAt=${generatedAt}`);
    if (!response.ok) process.exitCode = 1;
  } catch (error) {
    console.error(`${url.pathname}${url.search} 请求失败，耗时 ${Math.round(performance.now() - started)}ms（${error.message}）`);
    process.exitCode = 1;
  }
}
