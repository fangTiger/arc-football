import { TRANSFER_TOPIC, USDC_NATIVE_LOG, ZERO } from '../../config.js';
import { isTxHash } from '../rules.js';

const launcher = '0x934412cf3a409f009e8c4cc546a4bc03c300e51f';
const topicAddress = address => '0x' + address.slice(2).padStart(64, '0');
const zeroTopic = topicAddress(ZERO);
export const LAUNCH_FILTER = { topics: [TRANSFER_TOPIC, zeroTopic, topicAddress(launcher)] };
export const HANDOFF_TOPICS = [TRANSFER_TOPIC];

export const isAddress = value => typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value);
const word = /^0x[0-9a-f]{64}$/;
const indexedAddress = /^0x0{24}[0-9a-f]{40}$/;
const lower = value => typeof value === 'string' ? value.toLowerCase() : undefined;
export const quantity = value => /^0x[0-9a-f]+$/i.test(value) ? Number(value) : NaN;

function transfer(log, now) {
  const address = lower(log?.address), tx = lower(log?.transactionHash);
  const block = quantity(log?.blockNumber), logIndex = quantity(log?.logIndex);
  const at = log?.blockTimestamp == null ? now : quantity(log.blockTimestamp) * 1000;
  const topics = Array.isArray(log?.topics) ? log.topics.map(lower) : [];
  const data = lower(log?.data);
  if (!isAddress(address) || address === ZERO || address === USDC_NATIVE_LOG || !isTxHash(tx)
      || !Number.isSafeInteger(block) || !Number.isSafeInteger(logIndex) || !Number.isSafeInteger(at) || at < 0
      || log.removed || topics.length !== 3 || topics[0] !== TRANSFER_TOPIC
      || !indexedAddress.test(topics[1]) || !indexedAddress.test(topics[2]) || !word.test(data)) return null;
  return { address, block, at, ref: { tx, logIndex }, evidence: { topics, data } };
}

export function parseLaunch(log, { now, animate = true }) {
  const event = transfer(log, now);
  return event && LAUNCH_FILTER.topics.every((topic, index) => event.evidence.topics[index] === topic)
    ? { ...event, kind: 'launch', animate } : null;
}

export function parseHandoff(log, { now }) {
  const event = transfer(log, now);
  const [, from, to] = event?.evidence.topics ?? [];
  return event && from !== zeroTopic && to !== zeroTopic && from !== to && BigInt(event.evidence.data) > 0n
    ? { address: event.address, block: event.block, at: event.at, ref: event.ref, kind: 'handoff' } : null;
}
