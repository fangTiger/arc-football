import { waitUntil } from '@vercel/functions';
import { createRecent } from '../server/recent-core.js';

const handleRecent = createRecent({ alchemyKey: process.env.ALCHEMY_API_KEY });

export async function serveRecent(req, res, handle = handleRecent, background) {
  const { searchParams } = new URL(req.url ?? '/', 'http://localhost');
  const result = await handle({ method: req.method, query: searchParams, waitUntil: background });
  res.statusCode = result.status;
  for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value);
  res.end(JSON.stringify(result.body));
}

export default async function handler(req, res) { await serveRecent(req, res, handleRecent, waitUntil); }
