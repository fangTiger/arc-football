import { LAYOUT } from './catalog.js';

const samples = new Set(['apartments', 'bazaar', 'keys', 'gold', 'post', 'dock', 'gallery', 'agents']);
const kinds = { lighthouse: 'whale', bridge: 'bridge', mint: 'mint', vending: 'x402', vault: 'vault', fx: 'fx.settle' };

function entry(place, tier, index) {
  if (samples.has(place)) return { place, tier, sample: { count: 3 + index, incremental: true } };
  const amount = tier === 'major' ? 3_000_000 : 840;
  return { place, tier, kind: kinds[place] ?? 'usdc.transfer',
    payload: { amount, symbol: 'USDC', direction: 'in', domain: 6, vehicle: 'truck',
      usdc: true, value: amount * 1e6, rate: 1.06, tradeIds: [58 + index] } };
}

// 仅执行端到端测试时提供的可重复活动分布。
export function seedRewind(record, minutes, { majors = 3, mediums = 9 } = {}) {
  const end = Date.now();
  const span = Math.min(60, Math.max(0, minutes)) * 60_000;
  const from = end - span;
  const ids = ['bridge', 'stadium', 'mint', 'bazaar', 'lighthouse', 'fx', 'post', 'vending'];
  record.warm(from, []);
  for (let offset = 0; offset <= span; offset += 1000) {
    const second = offset / 1000;
    const period = Math.floor(second / 15);
    if ((second * 17) % 19 >= [5, 16, 11, 3, 15, 8, 18, 6, 2][period % 9]) continue;
    const count = 1 + ((second * 7) % 13);
    record.record(from + offset, ids[(second * 5) % ids.length], count);
  }
  for (const [tier, choice] of [['major', majors], ['medium', mediums]]) {
    const allowed = tier === 'major' ? ['bridge', 'mint', 'lighthouse'] : ['stadium', 'bazaar', 'post', 'fx', 'vending'];
    const list = Array.isArray(choice) ? choice : Array.from({ length: Math.min(64, choice) }, (_, i) => allowed[i % allowed.length]);
    for (const [i, place] of list.entries()) {
      if (place !== 'bridge' && !LAYOUT.some(item => item.id === place)) continue;
      const at = from + span * (tier === 'major' ? (i + 1) / (list.length + 1) : (i + .45) / (list.length + .5));
      record.record(at, place, tier === 'major' ? 18 : 5);
      record.addEntry(at, entry(place, tier, i));
    }
  }
}
