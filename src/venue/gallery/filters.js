import { TRANSFER_TOPIC, USDC_NATIVE_LOG, ZERO } from '../../config.js';
import { address, logFields, topicAddress } from '../log-fields.js';
import { isTxHash } from '../rules.js';

const ZERO_TOPIC = '0x' + ZERO.slice(2).padStart(64, '0');
const excluded = new Set([
  USDC_NATIVE_LOG,
  '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432',
  '0x6049c9a0e26405c0985f9e3685c87d0ae917f82b',
]);
export const GALLERY_FILTERS = [{ topics: [TRANSFER_TOPIC, ZERO_TOPIC] }];

export function parseMint(log, { now = Date.now(), animate } = {}) {
  const topics = log?.topics, series = address(log?.address);
  if (!series || excluded.has(series) || topics?.length !== 4 || topics[0] !== TRANSFER_TOPIC ||
      topics[1] !== ZERO_TOPIC || !isTxHash(topics[3]) || log.data !== '0x') return null;
  const recipient = topicAddress(topics[2]);
  const fields = logFields(log, now);
  if (!fields || !recipient || recipient === ZERO) return null;
  return { ...fields, kind: 'galleryMint', series, recipient, tokenId: BigInt(topics[3]).toString(), animate };
}

export const galleryMapSample = {
  filters: GALLERY_FILTERS, blocks: 30, everyMs: 120_000, matches: log => Boolean(parseMint(log)),
};
