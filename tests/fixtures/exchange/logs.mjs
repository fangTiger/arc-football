import { USDC, ZERO } from '../../../src/config.js';
import { V4_MANAGER, SWAP_V4, SWAP_V3 } from '../../../src/venue/bazaar/filters.js';

export const UNKNOWN = '0x123400000000000000000000000000000000abcd';
export const TOKEN = '0x171a4217b86a807a64eb94757db6849fb4bdbaa0';
export const POOL = '0x' + '68'.repeat(32);
export const V3_POOL = '0x' + '72'.repeat(20);
const INITIALIZE = '0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438';
const word = n => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, '0');
const topic = value => '0x' + value.slice(2).padStart(64, '0');
export const hex = n => '0x' + n.toString(16);
const base = (block, index, at) => ({
  address: V4_MANAGER, blockNumber: hex(block), logIndex: hex(index),
  transactionHash: '0x' + word(block * 100 + index), blockTimestamp: hex(Math.floor(at / 1000)),
});

export function listingLog(block, index, at, token0 = ZERO, token1 = TOKEN, pool = POOL) {
  return {
    ...base(block, index, at), topics: [INITIALIZE, pool, topic(token0), topic(token1)],
    data: '0x' + [3000, 60, 0, 2n ** 96n, 0].map(word).join(''),
  };
}

export function swapLog(block, index, at, { version = 'v4', pool = POOL, sender = USDC,
  amount0 = -(10n ** 18n), amount1 = 100n, sqrt = 2n ** 96n } = {}) {
  const v4 = version === 'v4';
  return {
    ...base(block, index, at), address: v4 ? V4_MANAGER : V3_POOL,
    topics: v4 ? [SWAP_V4, pool, topic(sender)] : [SWAP_V3, topic(sender), topic(USDC)],
    data: '0x' + [amount0, amount1, sqrt, 10000, 0, ...(v4 ? [3000] : [])].map(word).join(''),
  };
}
