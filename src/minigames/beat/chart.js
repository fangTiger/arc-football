import { chordAt } from './music.js';
import { BAR, GRID, LEAD_IN, SECTIONS, buildSong, chapterStartBar, patternsFor } from './song.js';

export { BEAT, BPM, GRID, LEAD_IN } from './song.js';
export const LANES = 5;
export const CENTER_LANE = 2;

const CACHE_LIMIT = 600;
const PHRASE_REST_MS = 8000;
const TIERS = ['lt1', 'lt100', 'lt1k', 'lt10k', 'lt100k', 'gte100k'];
const TIER_LIMITS = [1, 100, 1000, 10_000, 100_000, Infinity];
const TIER_LANES = [0, 1, 3, 4, CENTER_LANE, CENTER_LANE];
const NEIGHBORS = [[1], [0, 3], [], [4, 1], [3]];
const SHIFTS = { easy: -2, normal: -1, hard: 0 };
// 简单和普通最高 L3，困难最高 L4。
const MAX_LEVEL = { easy: 3, normal: 3, hard: 4 };
// 普通只在高潮段第 1、5 小节各留一次双押。
const NORMAL_ACCENT_BARS = [0, 4];
const CHORD_TONES = [0, 1, null, 2, 3];
const slotsIn = ({ steps }) => steps.replaceAll('.', '').length;

function byTransferTime(a, b) {
  const keyA = a.key ?? '', keyB = b.key ?? '';
  return a.at - b.at || (keyA < keyB ? -1 : keyA > keyB ? 1 : 0);
}

function selectSong(difficulty, chapter) {
  const shift = (SHIFTS[difficulty] ?? SHIFTS.normal) + Number(chapter >= 3 && difficulty !== 'easy');
  const structure = buildSong(chapter);
  const dropStart = structure.findIndex(bar => bar.section === SECTIONS.drop);
  const eighthOnly = difficulty !== 'hard';
  const song = structure.map(bar => {
    const inDrop = bar.section === SECTIONS.drop;
    // L0 每小节只有 2–3 个音，为保证空档不超过一拍需要每小节一个长按；
    // 简单的高潮段保底 L1，避免整章 L0 时长按占比超过四分之一。
    const minLevel = difficulty === 'easy' && inDrop ? 1 : 0;
    const patterns = patternsFor(bar, shift, eighthOnly, MAX_LEVEL[difficulty] ?? MAX_LEVEL.normal, minLevel);
    // 双押只出现在高潮段：简单没有，普通只在固定两小节，困难每小节至多一个。
    const accentSlot = inDrop && (difficulty === 'hard'
      || (difficulty === 'normal' && NORMAL_ACCENT_BARS.includes(bar.bar - dropStart)));
    // 双押预留一个音符，无法双押时用同一小节的单点补足。
    return { ...bar, patterns, accentSlot, slots: slotsIn(patterns[0]) + Number(accentSlot) };
  });
  return { song, eighthOnly, slots: song.reduce((sum, bar) => sum + bar.slots, 0) };
}

function transferGap(transfers, i) {
  // 循环复用时，最后一笔回到第一笔，间隔按零处理。
  return Math.max(0, (transfers[i + 1]?.at ?? transfers[i].at) - transfers[i].at);
}

function choosePattern(bar, transfers, cursor) {
  let hash = bar.bar + 1;
  let accent = -1, longest = PHRASE_REST_MS;
  for (let i = cursor; i < cursor + bar.slots && i < transfers.length; i++) {
    for (const char of String(transfers[i].amount)) {
      hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    }
    hash = Math.imul(hash ^ 255, 16777619);
    const gap = transferGap(transfers, i);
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
  const subdivision = plan.eighthOnly ? 2 : 1;
  const { intro, drop, outro } = SECTIONS;
  let cursor = 0, previousLane = -1, streak = 0;

  function put(transfer, step, bar, preset, forcedLane, blocked = -1) {
    const { amount, rank, source } = transfer;
    const base = TIER_LANES[rank];
    let lane = forcedLane ?? base;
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
    const hold = rank >= 4 ? Math.min(16, Math.round(4 * (1 + Math.log10(amount / 10_000)))) : preset;
    notes.push({ source, step, lane, rank, hold, section: bar.section });
    return lane;
  }

  for (const bar of plan.song) {
    const { steps, holds, protect } = choosePattern(bar, transfers, cursor);
    let fallback = -1;
    if (bar.accentSlot) {
      for (let offset = steps.length - subdivision; offset >= 0; offset -= subdivision) {
        if (steps[offset] === '.') {
          fallback = offset;
          break;
        }
      }
    }
    let accentPending = bar.accentSlot;
    for (let offset = 0; offset < steps.length; offset++) {
      if (steps[offset] === '.' && !(accentPending && offset === fallback)) continue;
      const step = bar.bar * 16 + offset;
      const first = transfers[cursor++];
      const kick = (offset === 0 && bar.section !== intro && bar.section !== outro)
        || (offset === 8 && bar.section === drop);
      const lane = put(first, step, bar, holds[offset] ?? 0, kick ? CENTER_LANE : undefined);
      if (offset === fallback) accentPending = false;
      const second = transfers[cursor];
      if (steps[offset] === 'X' && accentPending && !protect
        && second.at >= first.at && second.at - first.at <= 1000 && (lane !== CENTER_LANE || second.rank < 4)
        && (!kick || latest[TIER_LANES[second.rank]] < step - 1)
        // 普通保留少量和弦式重音，困难可在其余强拍安排双押。
        && (difficulty === 'hard' || offset === 0 || offset === 8)) {
        put(second, step, bar, 0, undefined, lane);
        cursor++;
        accentPending = false;
      }
    }
  }
  return notes;
}

function sectionsFor(song, chapterStart, end) {
  const sections = [];
  for (const { bar, section } of song) {
    const last = sections.at(-1);
    if (last?.section === section) continue;
    const start = chapterStart + bar * BAR;
    if (last) last.end = start;
    sections.push({ start, end, section });
  }
  return sections;
}

function finishNotes(notes, transfers, bars, startBar, debug) {
  const gaps = transfers.slice(0, -1).map((_, i) => ({ gap: transferGap(transfers, i), i }));
  const longGaps = new Set(gaps.sort((a, b) => b.gap - a.gap || a.i - b.i)
    .slice(0, Math.ceil(gaps.length / 10)).filter(({ gap }) => gap > 0).map(({ i }) => i));
  const nextLane = Array(LANES).fill(bars * 16);
  let nextAny = bars * 16, current = nextAny;
  const finished = Array(notes.length);
  for (let i = notes.length - 1; i >= 0; i--) {
    const { step, lane, rank, source, section } = notes[i];
    if (step < current) {
      nextAny = current;
      current = step;
    }
    const large = rank >= 4;
    const limit = Math.min(nextLane[lane], large ? Infinity : nextAny) - step - 1;
    // 前奏后的稀疏节奏仅延长必要的音符，将无音符空档控制在一拍。
    const bridge = !large && section !== SECTIONS.intro && nextAny - step > 4 ? Math.max(4, nextAny - step - 4) : 0;
    const requested = large ? notes[i].hold : Math.max(notes[i].hold, bridge, longGaps.has(i) ? 8 : 0);
    const hold = Math.min(requested, limit);
    nextLane[lane] = step;
    const time = (startBar * 16 + step) * GRID;
    const { pitches } = chordAt(time);
    const pitch = lane === CENTER_LANE ? null : pitches[CHORD_TONES[lane]] + (pitches[0] < 60 ? 12 : 0);
    finished[i] = {
      id: startBar * 32 + i, t: LEAD_IN + time, lane, hold: hold >= (large ? 1 : 4) ? hold * GRID : 0,
      whale: rank === 5, tier: TIERS[rank], pitch, section,
      ...(debug ? { source } : {}),
    };
  }
  return finished;
}

export function buildChart(transfers, { difficulty = 'normal', chapter = 1, debug = false } = {}) {
  const valid = transfers.flatMap((transfer, source) => {
    const { at, amount, key } = transfer ?? {};
    if (!Number.isFinite(at) || !Number.isFinite(amount) || amount <= 0) return [];
    return [{ at, amount, key, source, rank: TIER_LIMITS.findIndex(limit => amount < limit) }];
  }).sort(byTransferTime).slice(-CACHE_LIMIT);
  const plan = selectSong(difficulty, chapter);
  const bars = plan.song.length;
  const startBar = chapterStartBar(chapter);
  const start = LEAD_IN + startBar * BAR;
  const chapterLength = bars * BAR;
  const end = start + chapterLength;
  const reused = valid.length > 0 && valid.length < plan.slots;
  const selected = reused
    ? Array.from({ length: plan.slots }, (_, i) => valid[i % valid.length])
    : valid.slice(-plan.slots);
  const arranged = selected.length ? arrange(selected, plan, difficulty) : [];
  const notes = finishNotes(arranged, selected, bars, startBar, debug);
  return {
    notes, difficulty, chapter, bars, start, end, chapterLength, reused,
    count: notes.length, from: selected[0]?.at ?? null, to: selected.at(-1)?.at ?? null,
    length: chapterLength + (chapter === 1 ? LEAD_IN : 0),
    sections: sectionsFor(plan.song, start, end),
  };
}
