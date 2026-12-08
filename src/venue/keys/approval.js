import { address, logFields, topicAddress, words } from '../log-fields.js';
import { matchesApproval, PERMIT2_APPROVAL } from './filters.js';

export const MAX_ERC20 = (1n << 256n) - 1n;
export const MAX_PERMIT2 = (1n << 160n) - 1n;

export function parseApproval(log, { now = Date.now(), matches = matchesApproval } = {}) {
  const base = logFields(log, now), emitter = address(log?.address);
  const topics = log?.topics;
  if (!base || !emitter || !Array.isArray(topics) || !matches(log)) return null;
  const permit2 = topics[0].toLowerCase() === PERMIT2_APPROVAL;
  if (topics.length !== (permit2 ? 4 : 3)) return null;
  const owner = topicAddress(topics[1]);
  const token = permit2 ? topicAddress(topics[2]) : emitter;
  const spender = topicAddress(topics[permit2 ? 3 : 2]);
  const data = words(log.data, permit2 ? 2 : 1);
  if (!owner || !token || !spender || !data) return null;
  const [amount, expiration] = data;
  if (permit2 && (amount > MAX_PERMIT2 || expiration >> 48n)) return null;
  return { ...base, permit2, owner, token, spender, amount, expiration: permit2 ? Number(expiration) : null };
}
