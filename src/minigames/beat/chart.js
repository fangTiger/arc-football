export const BPM = 140;
export const BEAT = 60 / BPM;
export const GRID = BEAT / 2;
export const LEAD_IN = 2;
const FIRST_STEP = Math.ceil(LEAD_IN / GRID);
export const GRID_START = FIRST_STEP * GRID;
export const MAX_TRANSFERS = 264;
export const DENSITY = 2.4;
export const MIN_SPAN = 40;
export const MAX_SPAN = 88;
export const LANES = 5;
export const CENTER_LANE = 2;

const TIERS = ['lt1', 'lt100', 'lt1k', 'lt10k', 'lt100k', 'gte100k'];
const TIER_LIMITS = [1, 100, 1000, 10_000, 100_000, Infinity];
const TIER_LANES = [0, 1, 3, 4, CENTER_LANE, CENTER_LANE];
const NEIGHBORS = [[1], [0, 3], [], [1, 4], [3]];
const stepAt = seconds => Math.round(seconds / GRID);
const byTime = (a, b) => a.t - b.t || a.lane - b.lane;
const byAmount = (a, b) => b.amount - a.amount || byTime(a, b);

function byTransferTime(a, b) {
  const keyA = a.key ?? '', keyB = b.key ?? '';
  return a.at - b.at || (keyA < keyB ? -1 : keyA > keyB ? 1 : a.amount - b.amount);
}

function quantizedNotes(transfers, from, to, span, length) {
  const slots = new Map();
  const scale = Number.isFinite(to - from) ? 1 : 0.5;
  const start = from * scale;
  const sourceSpan = to * scale - start;
  const lastStep = Math.floor(length / GRID);
  for (const { at, amount } of transfers) {
    const mapped = LEAD_IN + (sourceSpan === 0 ? 0 : ((at * scale - start) / sourceSpan) * span);
    const t = Math.max(FIRST_STEP, Math.min(lastStep, stepAt(mapped))) * GRID;
    const rank = TIER_LIMITS.findIndex(limit => amount < limit);
    const lane = TIER_LANES[rank];
    if (!slots.has(t)) slots.set(t, new Map());
    const lanes = slots.get(t);
    if (!lanes.has(lane) || lanes.get(lane).amount < amount) {
      lanes.set(lane, { t, lane, amount, whale: amount >= 100_000, tier: TIERS[rank] });
    }
  }
  return [...slots.values()].flatMap(lanes => [...lanes.values()].sort(byAmount).slice(0, 2)).sort(byTime);
}

function filterDifficulty(notes, difficulty) {
  if (difficulty === 'easy') {
    const firstByBeat = new Map();
    for (const note of notes) {
      const beat = Math.floor((stepAt(note.t) - FIRST_STEP) / 2);
      const first = firstByBeat.get(beat);
      if (!first || (note.t === first.t && byAmount(note, first) < 0)) firstByBeat.set(beat, note);
    }
    const selected = new Set(firstByBeat.values());
    return notes.filter(note => note.whale || selected.has(note));
  }
  if (difficulty === 'normal') {
    const quota = Math.ceil(notes.length * 0.85);
    return [...notes].sort(byAmount).slice(0, quota).sort(byTime);
  }
  return notes;
}

function redistributeLanes(notes) {
  const usage = new Uint16Array(LANES);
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
    if (streak > 6 && lane !== CENTER_LANE) {
      const lanes = occupied.get(t);
      const neighbors = [...NEIGHBORS[lane]];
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
  const nextSteps = Array(LANES).fill(Infinity);
  const finished = notes.sort(byTime).map(({ t, lane, amount, whale, tier }, id) => ({
    id, t, lane, whale, tier,
    hold: amount < 10_000 ? 0 : stepAt(BEAT * Math.min(4, 1 + Math.log10(amount / 10_000))) * GRID,
  }));
  for (let index = finished.length - 1; index >= 0; index--) {
    const note = finished[index];
    const { t, lane, hold } = note;
    const step = stepAt(t);
    const gap = nextSteps[lane] - step;
    if (stepAt(hold) > gap) note.hold = gap > 2 ? (gap - 1) * GRID : 0;
    nextSteps[lane] = step;
  }
  return finished;
}

export function buildChart(transfers, { difficulty = 'normal' } = {}) {
  const valid = transfers.filter(transfer => Number.isFinite(transfer?.at)
    && Number.isFinite(transfer.amount) && transfer.amount > 0)
    .sort(byTransferTime).slice(-MAX_TRANSFERS);
  const count = valid.length;
  const from = valid[0]?.at ?? null;
  const to = valid.at(-1)?.at ?? null;
  const span = Math.max(MIN_SPAN, Math.min(MAX_SPAN, count / DENSITY));
  const length = LEAD_IN + span;
  const selected = filterDifficulty(quantizedNotes(valid, from, to, span, length), difficulty);
  redistributeLanes(selected);
  const notes = finishNotes(selected);
  const maxRank = notes.reduce((rank, note) => Math.max(rank, TIERS.indexOf(note.tier)), -1);
  return { notes, difficulty, count, from, to, span, length, maxTier: TIERS[maxRank] ?? null, short: count < 120 };
}
