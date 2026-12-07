import { BAR, BEAT, GRID, LEAD_IN, buildSong, melodyAt, patternsFor } from './song.js';

export { BEAT, BPM, GRID, LEAD_IN } from './song.js';
export const LANES = 5;
export const CENTER_LANE = 2;

const CACHE_LIMIT = 600;
const PHRASE_REST_MS = 8000;
const MIN_BARS = 8;
const MAX_BARS = 52;
const TIERS = ['lt1', 'lt100', 'lt1k', 'lt10k', 'lt100k', 'gte100k'];
const TIER_LIMITS = [1, 100, 1000, 10_000, 100_000, Infinity];
const TIER_LANES = [0, 1, 3, 4, CENTER_LANE, CENTER_LANE];
const NEIGHBORS = [[1], [0, 3], [], [4, 1], [3]];
const SHIFTS = { easy: -1, normal: 0, hard: 1 };
const slotsIn = ({ steps }) => steps.replaceAll('.', '').length;

function byTransferTime(a, b) {
  const keyA = a.key ?? '', keyB = b.key ?? '';
  return a.at - b.at || (keyA < keyB ? -1 : keyA > keyB ? 1 : 0);
}

export function selectSong(count, difficulty) {
  const shift = SHIFTS[difficulty] ?? 0;
  function plan(bars, offset, preferHolds = false) {
    const song = buildSong(bars).map(bar => {
      const patterns = patternsFor(bar, offset, preferHolds);
      // 同组节奏型的起点数相等，选曲时无需读取任何原始金额。
      return { ...bar, patterns, slots: slotsIn(patterns[0]) };
    });
    return { song, slots: song.reduce((sum, bar) => sum + bar.slots, 0) };
  }
  for (let bars = MAX_BARS; bars >= MIN_BARS; bars -= 4) {
    const candidate = plan(bars, shift);
    if (candidate.slots <= count) return candidate;
  }
  const reduced = plan(MIN_BARS, shift - 1);
  return reduced.slots <= count ? reduced : plan(MIN_BARS, shift - 1, true);
}

function addOffbeats(plan, extra, afterBar) {
  // 短于上限时，落单转账补在现有小节的拍内，保留段落和基本节奏。
  const offbeats = [4, 12, 2, 10, 6, 14, 3, 11, 7, 15, 1, 9, 5, 13];
  const after = plan.song.slice(afterBar);
  const capacity = after.reduce((sum, bar) => sum + 16 - bar.slots, 0);
  const start = capacity >= extra ? afterBar : 0;
  let left = extra;
  const song = plan.song.map((bar, i) => {
    if (i < start) return bar;
    const added = Math.min(16 - bar.slots, Math.ceil(left / (plan.song.length - i)));
    left -= added;
    if (!added) return bar;
    const patterns = bar.patterns.map(({ steps, holds }) => {
      const positions = new Set(offbeats.filter(step => steps[step] === '.').slice(0, added));
      return { steps: [...steps].map((value, step) => positions.has(step) ? 'x' : value).join(''), holds };
    });
    return { ...bar, patterns, slots: slotsIn(patterns[0]) };
  });
  return { song, slots: song.reduce((sum, bar) => sum + bar.slots, 0) };
}

function choosePattern(bar, transfers, cursor) {
  let hash = bar.bar + 1;
  let accent = -1, longest = PHRASE_REST_MS;
  for (let i = cursor; i < cursor + bar.slots && i < transfers.length; i++) {
    for (const char of String(transfers[i].amount)) {
      hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    }
    hash = Math.imul(hash ^ 255, 16777619);
    const gap = (transfers[i + 1]?.at ?? transfers[i].at) - transfers[i].at;
    if (transfers[i].rank < 4 && gap >= longest) {
      accent = i - cursor;
      longest = gap;
    }
  }
  // 明显的休止优先选能在对应位置留长音的型，再用稳定哈希决定具体节奏型。
  const matching = accent < 0 ? [] : bar.patterns.filter(({ steps }) => steps.replaceAll('.', '')[accent] === 'h');
  const pool = matching.length ? matching : bar.patterns;
  return { ...pool[(hash >>> 0) % pool.length], protect: matching.length > 0 };
}

function arrange(transfers, plan, difficulty) {
  const notes = [];
  const latest = Array(LANES).fill(-Infinity);
  let cursor = 0, remaining = plan.slots, previousLane = -1, streak = 0;

  function put(transfer, step, bar, preset, blocked = -1) {
    const { amount, rank, source } = transfer;
    const base = TIER_LANES[rank];
    let lane = base;
    if (lane !== CENTER_LANE) {
      const available = candidate => latest[candidate] < step - 1 && candidate !== blocked
        && (candidate !== previousLane || streak < 6);
      if (!available(base)) {
        // 优先相邻轨。双押前一格已占两轨时，边轨可能需要跨过一个非中央轨。
        lane = [...NEIGHBORS[base], 0, 1, 3, 4].find(available) ?? base;
      }
    }
    streak = lane === previousLane ? streak + 1 : 1;
    previousLane = lane;
    latest[lane] = step;
    const hold = lane === CENTER_LANE ? Math.min(16, Math.round(4 * (1 + Math.log10(amount / 10_000)))) : preset;
    notes.push({ source, step, lane, rank, hold, section: bar.section });
    return lane;
  }

  for (const bar of plan.song) {
    const { steps, holds, protect } = choosePattern(bar, transfers, cursor);
    let doubles = protect ? 0 : difficulty === 'hard' ? 4 : difficulty === 'easy' ? 0 : 1;
    for (let offset = 0; offset < steps.length && cursor < transfers.length; offset++) {
      if (steps[offset] === '.') continue;
      const step = bar.bar * 16 + offset;
      const first = transfers[cursor++];
      const lane = put(first, step, bar, holds[offset] ?? 0);
      remaining--;
      const second = transfers[cursor];
      if (steps[offset] === 'X' && doubles && transfers.length - cursor > remaining
        && second && second.at - first.at <= 1000 && (lane !== CENTER_LANE || second.rank < 4)
        // 普通保留少量和弦式重音，困难允许所有可用强拍。
        && (difficulty === 'hard' || offset === 0 || offset === 8)) {
        put(second, step, bar, 0, lane);
        cursor++;
        doubles--;
      }
    }
  }
  return notes;
}

function sectionsFor(song, length) {
  const sections = [];
  for (const { bar, section } of song) {
    const last = sections.at(-1);
    if (last?.section === section) continue;
    const start = LEAD_IN + bar * BAR;
    if (last) last.end = start;
    sections.push({ start, end: length, section });
  }
  return sections;
}

function finishNotes(notes, transfers, bars, debug) {
  const gaps = transfers.slice(0, -1).map(({ at }, i) => ({ gap: transfers[i + 1].at - at, i }));
  const longGaps = new Set(gaps.sort((a, b) => b.gap - a.gap || a.i - b.i)
    .slice(0, Math.ceil(gaps.length / 5)).filter(({ gap }) => gap > 0).map(({ i }) => i));
  const nextLane = Array(LANES).fill(bars * 16);
  let nextAny = bars * 16, current = nextAny;
  const finished = Array(notes.length);
  for (let i = notes.length - 1; i >= 0; i--) {
    const { step, lane, rank, source, section } = notes[i];
    if (step < current) {
      nextAny = current;
      current = step;
    }
    const center = lane === CENTER_LANE;
    const limit = Math.min(nextLane[lane], center ? Infinity : nextAny) - step - 1;
    const requested = !center && longGaps.has(i) ? 16 : notes[i].hold;
    const hold = Math.min(requested, limit);
    nextLane[lane] = step;
    finished[i] = {
      id: i, t: LEAD_IN + step * GRID, lane, hold: hold >= (center ? 1 : 4) ? hold * GRID : 0,
      whale: rank === 5, tier: TIERS[rank], pitch: center ? null : melodyAt(step), section,
      ...(debug ? { source } : {}),
    };
  }
  return finished;
}

export function buildChart(transfers, { difficulty = 'normal', debug = false } = {}) {
  const valid = transfers.flatMap((transfer, source) => {
    const { at, amount, key } = transfer ?? {};
    if (!Number.isFinite(at) || !Number.isFinite(amount) || amount <= 0) return [];
    return [{ at, amount, key, source, rank: TIER_LIMITS.findIndex(limit => amount < limit) }];
  }).sort(byTransferTime).slice(-CACHE_LIMIT);
  const plan = selectSong(valid.length, difficulty);
  const bars = plan.song.length;
  const length = LEAD_IN + bars * BAR;
  let selected = valid;
  let arranged;
  if (bars === MAX_BARS) {
    // 从最长的后缀试起。只接受每笔都落槽的后缀，结算范围与实际用量一致。
    const extra = difficulty === 'hard' ? 4 * bars : difficulty === 'easy' ? 0 : bars;
    for (let size = Math.min(valid.length, plan.slots + extra); size >= plan.slots; size--) {
      selected = valid.slice(-size);
      arranged = arrange(selected, plan, difficulty);
      if (arranged.length === size) break;
    }
  } else {
    arranged = arrange(selected, plan, difficulty);
    const spare = selected.length - plan.slots;
    const lastRest = arranged.findLast((note, i) => selected[i + 1]?.at - selected[i].at >= PHRASE_REST_MS && note.hold >= 4);
    const afterBar = lastRest ? Math.floor(lastRest.step / 16) + 1 : 0;
    for (let extra = selected.length - arranged.length; arranged.length < selected.length && extra <= spare; extra++) {
      arranged = arrange(selected, addOffbeats(plan, extra, afterBar), difficulty);
    }
  }
  const count = arranged.length;
  const notes = finishNotes(arranged, selected.slice(0, count), bars, debug);
  const maxRank = arranged.reduce((rank, note) => Math.max(rank, note.rank), -1);
  return {
    notes, difficulty, count, from: count ? selected[0].at : null, to: selected[count - 1]?.at ?? null,
    bars, length, sections: sectionsFor(plan.song, length), maxTier: TIERS[maxRank] ?? null, short: valid.length < 120,
  };
}
