// 本场战报快照：只选取语言无关的标量和数组，不携带上场事件或运行时对象。
export function buildReport(S, { net, endedAt }) {
  const total = S.passes[0] + S.passes[1], w = total ? Math.round(S.passes[0] / total * 100) : 50;
  const touches = [...S.touches].map(([addr, x]) => ({ addr, team: x.team, idx: x.idx, count: x.count, amount: x.amount }));
  const slots = Array.from({ length: 22 }, (_, n) => ({ team: Math.floor(n / 11), idx: n % 11, count: 0 }));
  for (const x of touches) slots[x.team * 11 + x.idx].count += x.count;
  touches.sort((a, b) => b.count - a.count || b.amount - a.amount || (a.addr < b.addr ? -1 : a.addr > b.addr ? 1 : 0));
  const links = [...S.links].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, 40)
    .map(([key, count]) => { const [from, to] = key.split('>').map(x => x.split(':').map(Number)); return { from, to, count }; });
  const goals = [...S.goals].sort((a, b) => a.minute - b.minute).slice(0, 8)
    .map(({ minute, team, idx, addr, amount, hash }) => ({ minute, team, idx, addr, amount, hash }));
  return {
    v: 1, match: S.match, net, startedAt: S.startedAt, endedAt, firstBlock: S.firstBlock, lastBlock: S.lastBlock,
    score: [...S.score], passes: [...S.passes], possession: [w, 100 - w], steals: S.steals, shots: S.shots,
    seen: S.seen, volume: S.volume, biggest: S.biggest, goals, star: touches[0] ?? null, slots, links,
  };
}
