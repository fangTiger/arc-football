import { USDC } from '../../config.js';
import { address, logFields, shortAddress, topicAddress, words } from '../log-fields.js';
import { isTxHash } from '../rules.js';
import { matchesSwap, SWAP_V4 } from './filters.js';
import { TOKENS } from '../venue-tokens.js';

const signed = (value, width) => {
  const result = BigInt.asIntN(width, value);
  return BigInt.asUintN(256, result) === value ? result : null;
};

export function parseSwap(log, { now = Date.now() } = {}) {
  const base = logFields(log, now), emitter = address(log?.address);
  const topics = log?.topics;
  if (!base || !emitter || !Array.isArray(topics) || topics.length !== 3 || !matchesSwap(log)) return null;
  const v4 = topics[0].toLowerCase() === SWAP_V4;
  if (v4 && !isTxHash(topics[1])) return null;
  const sender = topicAddress(topics[v4 ? 2 : 1]), recipient = v4 ? null : topicAddress(topics[2]);
  const data = words(log.data, v4 ? 6 : 5);
  if (!sender || (!v4 && !recipient) || !data) return null;
  const [raw0, raw1, sqrtPriceX96, liquidity, rawTick, fee] = data;
  const amount0 = signed(raw0, v4 ? 128 : 256), amount1 = signed(raw1, v4 ? 128 : 256);
  const tick = signed(rawTick, 24);
  if (amount0 == null || amount1 == null || tick == null || !sqrtPriceX96 || sqrtPriceX96 >> 160n
      || liquidity >> 128n || (v4 && fee >> 24n)) return null;
  return { ...base, version: v4 ? 'v4' : 'v3', pool: v4 ? topics[1].toLowerCase() : emitter, sender, recipient,
    amount0, amount1, sqrtPriceX96, tick: Number(tick), fee: v4 ? Number(fee) : null };
}

export function swapVolumeUsdc(amount0, amount1, pair) {
  const raw = pair.token0 === USDC ? amount0 : pair.token1 === USDC ? amount1 : 0n;
  return Math.abs(Number(raw)) / 10 ** (pair.nativeUsdc ? 18 : TOKENS[USDC].decimals);
}

export function describeSwap(event) {
  const { pair, pool, amount0, amount1, version, sqrtPriceX96 } = event;
  const tokens = pair && [TOKENS[pair.token0], TOKENS[pair.token1]];
  const baseIndex = pair && (tokens[1]?.rank ?? 1) > (tokens[0]?.rank ?? 1) ? 1 : 0;
  const amount = baseIndex ? amount1 : amount0;
  // v3 记录池子余额变化，v4 记录交易方余额变化。
  const incoming = version === 'v3' ? -amount : amount;
  const direction = incoming > 0n ? 'buy' : incoming < 0n ? 'sell' : 'flat';
  const color = { buy: 'warm', sell: 'cool', flat: 'neutral' }[direction];
  const reason = `${version} amount${baseIndex} ${amount > 0n ? '为正' : amount < 0n ? '为负' : '为零'}，${{ buy: '买入', sell: '卖出', flat: '方向未定' }[direction]}`;
  if (!pair) return { label: '池 #' + pool.slice(2, 8) + (event.pairPending ? ' · 识别中' : ''),
    price: null, unit: null, direction, color, reason, volumeUsdc: 0, amount };
  const known = tokens.every(Boolean);
  // 收据识别出的原生 USDC 以十八位计量，ERC-20 USDC 仍以六位计量。
  const usdcDecimals = pair.nativeUsdc ? 18 : TOKENS[USDC].decimals;
  const decimals = [pair.token0, pair.token1].map((token, index) => token === USDC ? usdcDecimals : tokens[index]?.decimals);
  const scale = known ? 10 ** (decimals[baseIndex] - decimals[1 - baseIndex]) : 1;
  const price = (Number(sqrtPriceX96) / 2 ** 96) ** (baseIndex ? -2 : 2) * scale;
  const labels = [pair.token0, pair.token1].map((token, index) => tokens[index]?.symbol ?? shortAddress(token));
  return { label: labels[baseIndex] + ' / ' + labels[1 - baseIndex], baseLabel: labels[baseIndex], price, unit: known ? labels[1 - baseIndex] : null,
    direction, color, reason, volumeUsdc: swapVolumeUsdc(amount0, amount1, pair), amount };
}
