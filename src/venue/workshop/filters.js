import { USDC_NATIVE_LOG, ZERO } from '../../config.js';
import { isTxHash } from '../rules.js';

export const WORKSHOP_TOPICS = {
  init8: '0x7f26b83ff96e1f2b6a682f133852f6798a09c465da95921460cefb3847402498',
  init64: '0xc7f505b2f371ae2175ee4913f4499e1f2633a7b5936321eed1cdaeb6115181d2',
  upgrade: '0xbc7cd75a20ee27fd9adebab32041f755214dbc6bffa90cc0225b39da2e5c2d3b',
  ownership: '0x8be0079c531659141344cd1fd0a4f28419497f9722a3daafe3b4186f6b6457e0',
};

export const WORKSHOP_FILTER = { topics: [Object.values(WORKSHOP_TOPICS)] };
const lower = value => typeof value === 'string' ? value.toLowerCase() : undefined;
const addressPattern = /^0x[0-9a-f]{40}$/;
const word = /^0x[0-9a-f]{64}$/;
const quantity = value => /^0x[0-9a-f]+$/i.test(value) ? Number(value) : NaN;
const indexedAddress = value => /^0x0{24}[0-9a-f]{40}$/.test(value) ? '0x' + value.slice(-40) : null;

export function parseWorkshop(log, { now, animate = true } = {}) {
  const address = lower(log?.address);
  const tx = lower(log?.transactionHash);
  const block = quantity(log?.blockNumber), logIndex = quantity(log?.logIndex);
  if (!addressPattern.test(address) || address === USDC_NATIVE_LOG || !isTxHash(tx) ||
      !Number.isSafeInteger(block) || !Number.isSafeInteger(logIndex) || log.removed || !Array.isArray(log.topics)) return null;
  const at = log.blockTimestamp == null ? now : quantity(log.blockTimestamp) * 1000;
  if (!Number.isSafeInteger(at) || at < 0) return null;
  const topics = log.topics.map(lower);
  const [topic, first, second] = topics;
  const data = lower(log.data);
  const event = { address, block, at, animate, ref: { tx, logIndex }, evidence: { topics, data } };

  if (topic === WORKSHOP_TOPICS.init8 || topic === WORKSHOP_TOPICS.init64) {
    if (topics.length !== 1 || !word.test(data)) return null;
    const version = BigInt(data);
    return version < 1n << (topic === WORKSHOP_TOPICS.init8 ? 8n : 64n)
      ? { ...event, kind: 'workshopLaunch', version } : null;
  }
  if (data !== '0x') return null;
  if (topic === WORKSHOP_TOPICS.upgrade && topics.length === 2) {
    const implementation = indexedAddress(first);
    return implementation ? { ...event, kind: 'workshopUpgrade', implementation } : null;
  }
  if (topic === WORKSHOP_TOPICS.ownership && topics.length === 3) {
    const previousOwner = indexedAddress(first), owner = indexedAddress(second);
    return previousOwner && owner ? {
      ...event, kind: previousOwner === ZERO ? 'workshopEstablish' : 'workshopHandover', previousOwner, owner,
    } : null;
  }
  return null;
}
