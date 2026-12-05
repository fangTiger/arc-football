// 链上日志解析（纯函数）：校验、解析、挑选上场转账、滑动窗口统计、出块时间估算
export const HASH_RE = /^0x[0-9a-fA-F]{64}$/;
export const TOPIC_RE = /^0x[0-9a-fA-F]{64}$/;
export const HEX_RE = /^0x[0-9a-fA-F]*$/;

/** 将合约原始整数金额换算为六位定点。 */
export function toRaw6(raw, decimals) {
  return decimals >= 6 ? raw / 10n ** BigInt(decimals - 6) : raw * 10n ** BigInt(6 - decimals);
}

/** 校验并解析一条 USDC Transfer 日志；不合法或金额为 0 时返回 null */
export function parseLog(l, seenAt = Date.now(), decimals = 6) {
  if (!l || !Array.isArray(l.topics) || l.topics.length < 3) return null;
  if (!HASH_RE.test(l.transactionHash || '')) return null;
  if (!TOPIC_RE.test(l.topics[1]) || !TOPIC_RE.test(l.topics[2])) return null;
  if (!HEX_RE.test(l.data || '') || l.data.length < 3) return null;
  if (!HEX_RE.test(l.blockNumber || '') || !HEX_RE.test(l.logIndex || '')) return null;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) return null;
  const amountRaw = toRaw6(BigInt(l.data), decimals);
  if (amountRaw === 0n) return null;
  const hash = l.transactionHash.toLowerCase(), idx = parseInt(l.logIndex, 16);
  return {
    id: `${hash}:${idx}`, hash, idx,
    from: '0x' + l.topics[1].slice(26).toLowerCase(),
    to: '0x' + l.topics[2].slice(26).toLowerCase(),
    amountRaw, amount: Number(amountRaw) / 1e6,
    block: parseInt(l.blockNumber, 16), seenAt,
    ...(l.blockTimestamp && Number.isFinite(Number(l.blockTimestamp)) ? { blockTime: Number(l.blockTimestamp) * 1000 } : {}),
  };
}

/** 挑金额最大的 n 笔，再按区块、日志序号还原链上顺序 */
export function pickTop(evs, n) {
  return [...evs].sort((a, b) => b.amount - a.amount).slice(0, n).sort((a, b) => a.block - b.block || a.idx - b.idx);
}

/** 滑动窗口统计：最近 windowMs 内读到的转账总额与笔数 */
export class RollingStats {
  constructor(windowMs) { this.windowMs = windowMs; this.items = []; this.volume = 0; }
  add(evs) { for (const e of evs) { this.items.push(e); this.volume += e.amount; } }
  snapshot(now = Date.now()) {
    while (this.items.length && now - this.items[0].seenAt > this.windowMs) this.volume -= this.items.shift().amount;
    if (!this.items.length) this.volume = 0; // 消除浮点累积误差
    return { volume: Math.round(this.volume * 1e6) / 1e6, count: this.items.length };
  }
}

/** 出块时间：用最近若干次观测到的区块高度和本地时间做线性估算 */
export class BlockClock {
  constructor(keep = 20) { this.keep = keep; this.obs = []; }
  observe(block, t = Date.now()) {
    const last = this.obs[this.obs.length - 1];
    if (last && block <= last.block) return;
    this.obs.push({ block, t }); if (this.obs.length > this.keep) this.obs.shift();
  }
  seconds() {
    if (this.obs.length < 2) return null;
    const a = this.obs[0], b = this.obs[this.obs.length - 1];
    return (b.t - a.t) / 1000 / (b.block - a.block);
  }
}
