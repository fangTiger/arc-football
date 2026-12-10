import { TRANSFER_TOPIC, USDC } from '../../config.js';
import { SWAP_V3 } from '../bazaar/filters.js';

export const CIRBTC = '0x171a4217b86a807a64eb94757db6849fb4bdbaa0';
export const GOLD_POOLS = ['0x82916bee18fcef517b26c72d7cb5f13694e1db41', '0x86a68d86465bcf19779454e1b4d31368740503c7'];
export const GOLD_PAIR = Object.freeze({ token0: CIRBTC, token1: USDC });
export const MINT = '0xab8530f87dc9b59234c4623bf917212bb2536d647574c8e7e5da92c2ede0c9f8';
export const BURN = '0xcc16f5dbb4873280815c1ee09dbd06736cffcc184412cf7a71a0fdb75d397ca5';
export const GOLD_FILTERS = [{ address: [CIRBTC, ...GOLD_POOLS] }];
export const GOLD_RECENT_FILTER = { ...GOLD_FILTERS[0], topics: [[TRANSFER_TOPIC, MINT, BURN, SWAP_V3]] };

export function matchesGold(log) {
  const emitter = typeof log?.address === 'string' && log.address.toLowerCase();
  const signature = log?.topics?.[0];
  const topic = typeof signature === 'string' && signature.toLowerCase();
  return !log?.removed && (emitter === CIRBTC ? [TRANSFER_TOPIC, MINT, BURN].includes(topic)
    : GOLD_POOLS.includes(emitter) && topic === SWAP_V3);
}

export const goldMapSample = { filters: GOLD_FILTERS, everyMs: 120_000, blocks: 20, matches: matchesGold };
