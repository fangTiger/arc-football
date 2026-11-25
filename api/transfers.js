// Vercel Node 入口；开发与预览也复用此适配器。
import { handleTransfers } from '../server/transfers-core.js';
export async function serveTransfers(req, res, options = {}) {
  const params = new URL(req.url ?? '/', 'http://localhost').searchParams;
  const query = req.query ?? Object.fromEntries([...new Set(params.keys())].map(key => [key, params.getAll(key).length > 1 ? params.getAll(key) : params.get(key)]));
  const forwarded = req.headers?.['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim() || req.socket?.remoteAddress || '';
  const result = await handleTransfers({ ...options, method: req.method, query, ip });
  res.statusCode = result.status;
  for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value);
  res.end(JSON.stringify(result.body));
}
export default async function handler(req, res) { await serveTransfers(req, res); }
