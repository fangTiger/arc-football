// 只读索引代理：密钥仅用于上游请求，错误统一映射，不透传上游信息。
import { createHash } from 'node:crypto';
import { USDC, ZERO } from '../src/config.js';
const address = /^0x[0-9a-fA-F]{40}$/, hashPattern = /^0x[0-9a-fA-F]{64}$/;
export const createQuota = () => ({ day: null, total: 0, perIp: new Map() });
const sharedQuota = createQuota();
const limitOf = (value, fallback) => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : fallback;
function compact(t) {
  if (!hashPattern.test(t.hash) || !address.test(t.from) || !address.test(t.to)) throw new Error('上游数据无效');
  if (!['erc20', 'external', 'internal'].includes(t.category)) throw new Error('上游类型无效');
  const hash = t.hash.toLowerCase(), native = t.category !== 'erc20';
  const decimals = Number(t.rawContract?.decimal ?? (native ? 18 : 6));
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) throw new Error('上游精度无效');
  const raw = BigInt(t.rawContract.value), amountRaw = decimals >= 6 ? raw / 10n ** BigInt(decimals - 6) : raw * 10n ** BigInt(6 - decimals);
  const block = Number(t.blockNum), uniqueId = t.uniqueId;
  if (!Number.isSafeInteger(block) || block < 0 || typeof uniqueId !== 'string' || !uniqueId.startsWith(`${hash}:`)) throw new Error('上游标识无效');
  const suffix = uniqueId.slice(hash.length + 1), log = /^log:(\d+)$/.exec(suffix);
  if ((!native && !log) || suffix.length > 512 || raw < 0n) throw new Error('上游标识无效');
  return { id: native ? `${hash}:native:${suffix}` : `${hash}:${BigInt(log[1])}`, hash, block,
    from: t.from.toLowerCase(), to: t.to.toLowerCase(), amountRaw: amountRaw.toString(), kind: native ? 'native' : 'erc20' };
}

/** 返回平台无关的响应；quota 可注入以隔离实例或测试。 */
export async function handleTransfers({ query = {}, ip = '', env = process.env, fetch = globalThis.fetch, now = Date.now,
  method = 'GET', quota = sharedQuota } = {}) {
  const day = new Date(now()).toISOString().slice(0, 10);
  if (quota.day !== day) { quota.day = day; quota.total = 0; quota.perIp.clear(); }
  const limit = limitOf(env.INDEX_DAILY_CALLS, 7000), ipLimit = limitOf(env.INDEX_IP_DAILY_CALLS, 300);
  const ipHash = createHash('sha256').update(String(ip)).digest('hex').slice(0, 16);
  const info = () => ({ day, used: quota.total, limit, ipUsed: quota.perIp.get(ipHash) ?? 0, ipLimit });
  const reply = (status, body, cache = 'no-store', extra = {}) => ({ status, body,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache,
      'x-index-quota': String(limit ? Math.max(0, Math.floor((limit - quota.total) * 100 / limit)) : 0), ...extra } });
  if (method !== 'GET') return reply(405, { error: 'method' }, 'no-store', { Allow: 'GET' });
  const { addr, dir, cursor, net, limit: pageLimit = '1000' } = query;
  if (pageLimit !== '500' && pageLimit !== '1000') return reply(400, { error: 'limit' });
  if (typeof addr !== 'string' || !address.test(addr) || addr.toLowerCase() === ZERO || !['out', 'in'].includes(dir)
    || (net !== undefined && net !== 'mainnet') || (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 512))) return reply(400, { error: 'params' });
  if (!env.ALCHEMY_API_KEY) return reply(503, { error: 'disabled' });
  if (quota.total >= limit) return reply(429, { error: 'quota', scope: 'global' });
  if ((quota.perIp.get(ipHash) ?? 0) >= ipLimit) return reply(429, { error: 'quota', scope: 'ip' });
  quota.total++;
  if (!quota.perIp.has(ipHash) && quota.perIp.size >= 5000) quota.perIp.delete(quota.perIp.keys().next().value);
  quota.perIp.set(ipHash, (quota.perIp.get(ipHash) ?? 0) + 1);
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
  try {
    const params = { fromBlock: '0x0', toBlock: 'latest', [dir === 'out' ? 'fromAddress' : 'toAddress']: addr.toLowerCase(),
      category: ['erc20', 'external', 'internal'], contractAddresses: [USDC], excludeZeroValue: true,
      maxCount: `0x${Number(pageLimit).toString(16)}`, order: 'desc',
      ...(cursor ? { pageKey: cursor } : {}) };
    const response = await fetch(`https://arc-mainnet.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'alchemy_getAssetTransfers', params: [params] }) });
    if (!response.ok) return reply(503, { error: 'upstream' });
    const data = await response.json();
    if (data.error || !Array.isArray(data.result?.transfers)) return reply(503, { error: 'upstream' });
    const next = data.result.pageKey ?? null;
    if (next !== null && (typeof next !== 'string' || next.length > 512)) return reply(503, { error: 'upstream' });
    const body = { items: data.result.transfers.map(compact), cursor: next, quota: info() };
    // 防止异常上游把请求凭据回显在游标或标识中。
    if (JSON.stringify(body).includes(env.ALCHEMY_API_KEY)) return reply(503, { error: 'upstream' });
    return reply(200, body, `public, s-maxage=${cursor ? 300 : 15}`);
  } catch { return reply(503, { error: 'upstream' }); }
  finally { clearTimeout(timer); }
}
