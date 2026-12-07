import { MAILBAGS } from '../../venue/post/rules.js';

export const ROUND_MS = 90_000;
export const BELT_MS = 3800;
export const PRACTICE_COUNT = 3;
const PRACTICE_SLOWDOWN = 2;

export function createRound({ practice = false } = {}) {
  return {
    status: 'playing', at: 0, letters: [], nextId: 0, selected: MAILBAGS[0], lives: 3,
    score: 0, combo: 0, bestCombo: 0, multiplier: 1, distribution: {},
    practiceDone: 0, roundStartedAt: practice ? null : 0,
  };
}

export function intervalMs({ combo, roundStartedAt }) {
  return roundStartedAt === null ? 1400 * PRACTICE_SLOWDOWN
    : Math.max(550, Math.round(1400 * .92 ** Math.floor(combo / 5)));
}

export function canArrive(state) {
  return state.status === 'playing' && (state.roundStartedAt !== null || state.nextId < PRACTICE_COUNT);
}

export function deadline({ roundStartedAt }) {
  return roundStartedAt === null ? Infinity : roundStartedAt + ROUND_MS;
}

export function beltElapsed({ at, roundStartedAt }) {
  const practiceTime = roundStartedAt ?? at;
  return practiceTime / PRACTICE_SLOWDOWN + at - practiceTime;
}

export function chooseBag(state, direction) {
  if (state.status !== 'playing') return state;
  // 左右越过首尾邮袋时循环。
  const index = (MAILBAGS.indexOf(state.selected) + direction + MAILBAGS.length) % MAILBAGS.length;
  return { ...state, selected: MAILBAGS[index] };
}

export function arrive(state, letter) {
  if (!canArrive(state)) return state;
  const nextId = state.nextId + 1;
  const duration = BELT_MS * (state.roundStartedAt === null ? PRACTICE_SLOWDOWN : 1);
  return { ...state, nextId, letters: [...state.letters, { id: nextId, letter, enteredAt: state.at, duration }] };
}

function loseLife(state) {
  const lives = state.lives - 1;
  return { ...state, lives, combo: 0, multiplier: 1, status: lives ? 'playing' : 'out-of-lives' };
}

function finishPracticeLetter(state) {
  const practiceDone = state.practiceDone + 1;
  return { ...state, practiceDone, roundStartedAt: practiceDone === PRACTICE_COUNT ? state.at : null };
}

export function advance(state, at) {
  const missed = [];
  if (state.status !== 'playing') return { state, missed };
  at = Math.max(state.at, at);
  // 到时间与到传送带终点同刻时，先结算整局。
  while (state.letters.length) {
    const [first, ...rest] = state.letters;
    const expires = first.enteredAt + first.duration;
    if (expires > at || expires >= deadline(state)) break;
    missed.push(first);
    state = { ...state, at: expires, letters: rest };
    state = state.roundStartedAt === null ? finishPracticeLetter(state) : loseLife(state);
    if (!state.lives) return { state, missed };
  }
  const end = deadline(state);
  return { state: { ...state, at: Math.min(at, end), status: at >= end ? 'time' : 'playing' }, missed };
}

export function deliver(state, bag = state.selected) {
  if (state.status !== 'playing' || !MAILBAGS.includes(bag)) return { state };
  const [entry, ...letters] = state.letters;
  const next = { ...state, selected: bag, letters };
  if (!entry) return { state: next };
  const correct = entry.letter.bag === bag;
  if (state.roundStartedAt === null) return { state: finishPracticeLetter(next), entry, correct };
  if (!correct) return { state: loseLife(next), entry, correct };
  const combo = state.combo + 1;
  const multiplier = Math.min(5, 1 + Math.floor(combo / 5));
  return {
    entry, correct,
    state: {
      ...next, combo, multiplier, bestCombo: Math.max(combo, state.bestCombo),
      score: state.score + 100 * multiplier * (entry.letter.live ? 2 : 1),
      distribution: { ...state.distribution, [bag]: (state.distribution[bag] ?? 0) + 1 },
    },
  };
}

export function summarize({ score, bestCombo, distribution }) {
  return { score, bestCombo, distribution: { ...distribution } };
}
