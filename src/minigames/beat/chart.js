export const BPM = 120;
const BEAT = 60 / BPM;
export const GRID = BEAT / 2;
export const LEAD_IN = 2;
export const SPAN = 88;

const TIERS = ['lt1', 'lt100', 'lt10k', 'lt100k', 'gte100k'];
const TIER_LIMITS = [1, 100, 10_000, 100_000, Infinity];
const quantize = seconds => Math.round(seconds / GRID) * GRID;
const byTime = (a, b) => a.t - b.t || a.lane - b.lane;
const byAmount = (a, b) => b.amount - a.amount || byTime(a, b);

function byTransferTime(a, b) {
  const keyA = a.key ?? '', keyB = b.key ?? '';
  return a.at - b.at || (keyA < keyB ? -1 : keyA > keyB ? 1 : 0);
}

function quantizedNotes(transfers, from, to) {
  const slots = new Map();
  const scale = Number.isFinite(to - from) ? 1 : 0.5;
  const start = from * scale;
  const span = to * scale - start;
  for (const { at, amount } of transfers) {
    const t = quantize(LEAD_IN + (span === 0 ? 0 : ((at * scale - start) / span) * SPAN));
    const rank = TIER_LIMITS.findIndex(limit => amount < limit);
    const lane = Math.min(3, rank);
    if (!slots.has(t)) slots.set(t, new Map());
    const lanes = slots.get(t);
    if (!lanes.has(lane) || lanes.get(lane).amount < amount) {
      lanes.set(lane, { t, lane, amount, whale: rank === 4, tier: TIERS[rank] });
    }
  }
  return [...slots.values()].flatMap(lanes => [...lanes.values()].sort(byAmount).slice(0, 2)).sort(byTime);
}

function filterDifficulty(notes, difficulty) {
  if (difficulty === 'easy') {
    const firstByBeat = new Map();
    for (const note of notes) {
      const beat = Math.floor(note.t / BEAT);
      const first = firstByBeat.get(beat);
      if (!first || (note.t === first.t && byAmount(note, first) < 0)) firstByBeat.set(beat, note);
    }
    const selected = new Set(firstByBeat.values());
    return notes.filter(note => note.whale || selected.has(note));
  }
  if (difficulty === 'normal') {
    const quota = Math.ceil(notes.length * 0.7);
    const whales = notes.filter(note => note.whale);
    const others = notes.filter(note => !note.whale).sort(byAmount);
    return whales.concat(others.slice(0, Math.max(0, quota - whales.length))).sort(byTime);
  }
  return notes;
}

function redistributeLanes(notes) {
  const usage = [0, 0, 0, 0];
  const occupied = new Map();
  for (const { t, lane } of notes) {
    if (!occupied.has(t)) occupied.set(t, new Set());
    occupied.get(t).add(lane);
  }

  let previousLane = -1;
  let streak = 0;
  for (const note of notes) {
    const { t, lane } = note;
    // 连续段按原轨计算，挪过的音符仍算在这段里。
    streak = lane === previousLane ? streak + 1 : 1;
    previousLane = lane;
    if (streak > 6 && !note.whale) {
      const lanes = occupied.get(t);
      const neighbors = [lane - 1, lane + 1].filter(target => target >= 0 && target < usage.length);
      neighbors.sort((a, b) => usage[a] - usage[b] || a - b);
      const target = neighbors.find(candidate => !lanes.has(candidate));
      if (target !== undefined) {
        lanes.delete(lane);
        lanes.add(target);
        note.lane = target;
      }
    }
    usage[note.lane]++;
  }
}

function finishNotes(notes) {
  const nextTimes = [Infinity, Infinity, Infinity, Infinity];
  const finished = notes.sort(byTime).map(({ t, lane, amount, whale, tier }, id) => ({
    id, t, lane, whale, tier,
    hold: amount < 10_000 ? 0 : quantize(BEAT * Math.min(4, 1 + Math.log10(amount / 10_000))),
  }));
  for (let index = finished.length - 1; index >= 0; index--) {
    const note = finished[index];
    const { t, lane, hold } = note;
    if (hold > nextTimes[lane] - t) {
      const shortened = nextTimes[lane] - t - GRID;
      note.hold = shortened >= BEAT ? shortened : 0;
    }
    nextTimes[lane] = t;
  }
  return finished;
}

export function buildChart(transfers, { difficulty = 'normal' } = {}) {
  const valid = transfers.filter(transfer => Number.isFinite(transfer?.at)
    && Number.isFinite(transfer.amount) && transfer.amount > 0).sort(byTransferTime);
  const count = valid.length;
  const from = valid[0]?.at ?? null;
  const to = valid.at(-1)?.at ?? null;
  const selected = filterDifficulty(quantizedNotes(valid, from, to), difficulty);
  redistributeLanes(selected);
  const notes = finishNotes(selected);
  const maxRank = notes.reduce((rank, note) => Math.max(rank, TIERS.indexOf(note.tier)), -1);
  return { notes, difficulty, count, from, to, maxTier: TIERS[maxRank] ?? null, short: count < 120 };
}
