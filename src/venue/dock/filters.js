import { V4_MANAGER } from '../bazaar/filters.js';
import { address, logFields, topicAddress, words } from '../log-fields.js';
import { isTxHash } from '../rules.js';

export const MODIFY_V4 = '0xf208f4912782fd25c7f114ca3723a2d5dd6f3bcc3ac8db5af63baa85f711d5ec';
export const MINT_V3 = '0x7a53080ba414158be7ec69b987b5fb7d07dee101fe85488f0853ae16239d0bde';
export const BURN_V3 = '0x0c396cd989a39f4459b5fa1aed6a9a8dcdbc45908acfd67e028cd568da98982c';
export const DOCK_FILTERS = [{ topics: [[MODIFY_V4, MINT_V3, BURN_V3]] }];

const signedTick = raw => {
  const tick = BigInt.asIntN(24, raw);
  return BigInt.asUintN(256, tick) === raw ? Number(tick) : null;
};
const tickTopic = value => words(value, 1)?.[0];

// 保留零变动的解码结果供交易解剖跳过该日志。
export function decodeLiquidity(log, now = Date.now()) {
  const topic = log?.topics?.[0]?.toLowerCase?.();
  if (!DOCK_FILTERS[0].topics[0].includes(topic)) return null;
  const emitter = address(log.address), base = logFields(log, now);
  if (!emitter || !base) return null;
  const v4 = topic === MODIFY_V4, mint = topic === MINT_V3;
  if (v4 ? emitter !== V4_MANAGER || log.topics.length !== 3 || !isTxHash(log.topics[1])
    : log.topics.length !== 4) return null;
  const data = words(log.data, v4 || mint ? 4 : 3);
  if (!data) return null;
  const owner = v4 ? null : topicAddress(log.topics[1]);
  const sender = v4 ? topicAddress(log.topics[2]) : mint ? topicAddress(log.data.slice(0, 66)) : null;
  if ((v4 || mint) && !sender || !v4 && !owner) return null;
  const lower = v4 ? data[0] : tickTopic(log.topics[2]);
  const upper = v4 ? data[1] : tickTopic(log.topics[3]);
  if (lower == null || upper == null) return null;
  const tickLower = signedTick(lower), tickUpper = signedTick(upper);
  if (tickLower == null || tickUpper == null) return null;
  const raw = v4 ? data[2] : data[mint ? 1 : 0];
  if (!v4 && raw >> 128n) return null;
  const liquidityDelta = v4 ? BigInt.asIntN(256, raw) : mint ? raw : -raw;
  return {
    ...base, ref: { ...base.ref, block: base.block },
    type: liquidityDelta > 0n ? 'add' : 'remove', version: v4 ? 'v4' : 'v3',
    pool: v4 ? log.topics[1].toLowerCase() : emitter, owner, sender, liquidityDelta, tickLower, tickUpper,
    amount0: v4 ? null : data.at(-2), amount1: v4 ? null : data.at(-1),
  };
}

export function parseLiquidity(log, { now = Date.now() } = {}) {
  const event = decodeLiquidity(log, now);
  return event?.liquidityDelta ? event : null;
}

export const dockMapSample = {
  filters: DOCK_FILTERS, everyMs: 120_000, blocks: 20, matches: log => !!parseLiquidity(log),
};
