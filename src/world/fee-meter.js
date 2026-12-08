export const FEE_METER_INTERVAL = 15_000;

function hexQuantity(value) {
  return typeof value === 'string' && /^0x[\da-f]{1,64}$/i.test(value) ? Number(value) : NaN;
}

function median(values) {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

export function summarizeFeeHistory(result) {
  const { gasUsedRatio, baseFeePerGas, reward } = result ?? {};
  if (!Array.isArray(gasUsedRatio) || !gasUsedRatio.length) return null;
  const count = gasUsedRatio.length;
  if (!Array.isArray(baseFeePerGas) || baseFeePerGas.length !== count + 1 ||
      !Array.isArray(reward) || reward.length !== count) return null;

  const oldestBlock = hexQuantity(result.oldestBlock);
  const newestBlock = oldestBlock + (count - 1);
  if (!Number.isSafeInteger(oldestBlock) || !Number.isSafeInteger(newestBlock)) return null;

  const bars = [...gasUsedRatio];
  if (bars.some(ratio => !Number.isFinite(ratio) || ratio < 0 || ratio > 1)) return null;
  const baseFees = Array.from(baseFeePerGas, hexQuantity);
  if (baseFees.some(fee => !Number.isFinite(fee))) return null;
  // 最后一项是下一个区块的基础费，倒数第二项对应最新已出块。
  const base = baseFees.at(-2);
  const p50 = [], p90 = [];
  for (const [index, row] of reward.entries()) {
    if (!Array.isArray(row) || row.length !== 2) return null;
    const first = hexQuantity(row[0]), second = hexQuantity(row[1]);
    if (!Number.isFinite(first) || !Number.isFinite(second)) return null;
    // 空块没有交易，节点报的小费分位是 0，计入会把小费压低。
    if (bars[index] === 0) continue;
    p50.push(first);
    p90.push(second);
  }
  const tipP50 = p50.length ? median(p50) : 0, tipP90 = p90.length ? median(p90) : 0;
  return {
    bars,
    emptyShare: bars.filter(ratio => ratio === 0).length / count,
    avgUsed: bars.reduce((sum, ratio) => sum + ratio, 0) / count,
    baseGwei: base / 1e9,
    tipP50Gwei: tipP50 / 1e9,
    tipP90Gwei: tipP90 / 1e9,
    per100k: 100_000 * (base + tipP50) / 1e18,
    oldestBlock,
    newestBlock,
  };
}

export function isFeeMeterActive({ open, hidden, level, running }) {
  return open && !hidden && level === 0 && running;
}

export function shouldPollFeeMeter(state) {
  return isFeeMeterActive(state) && !state.pending && state.now >= state.next;
}
