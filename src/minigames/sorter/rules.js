import { MAILBAGS } from '../../venue/post/rules.js';

export const ROUND_MS = 90_000;
export const BELT_MS = 3800;

export function createRound() {
  return {
    status: 'playing', at: 0, letters: [], nextId: 0, selected: MAILBAGS[0], lives: 3,
    score: 0, combo: 0, bestCombo: 0, multiplier: 1, distribution: {},
  };
}

export function intervalMs({ combo }) {
  return Math.max(550, Math.round(1400 * .92 ** Math.floor(combo / 5)));
}

export function chooseBag(state, direction) {
  if (state.status !== 'playing') return state;
  // 左右越过首尾邮袋时循环。
  const index = (MAILBAGS.indexOf(state.selected) + direction + MAILBAGS.length) % MAILBAGS.length;
  return { ...state, selected: MAILBAGS[index] };
}

export function arrive(state, letter) {
  if (state.status !== 'playing') return state;
  const nextId = state.nextId + 1;
  return { ...state, nextId, letters: [...state.letters, { id: nextId, letter, enteredAt: state.at }] };
}

function loseLife(state) {
  const lives = state.lives - 1;
  return { ...state, lives, combo: 0, multiplier: 1, status: lives ? 'playing' : 'out-of-lives' };
}

export function advance(state, at) {
  const missed = [];
  if (state.status !== 'playing') return { state, missed };
  at = Math.min(ROUND_MS, Math.max(state.at, at));
  // 到时间与到传送带终点同刻时，先结算整局。
  while (state.letters.length) {
    const [first, ...rest] = state.letters;
    const expires = first.enteredAt + BELT_MS;
    if (expires > at || expires >= ROUND_MS) break;
    missed.push(first);
    state = loseLife({ ...state, at: expires, letters: rest });
    if (!state.lives) return { state, missed };
  }
  return { state: { ...state, at, status: at === ROUND_MS ? 'time' : 'playing' }, missed };
}

export function deliver(state, bag = state.selected) {
  if (state.status !== 'playing' || !MAILBAGS.includes(bag)) return { state };
  const [entry, ...letters] = state.letters;
  const next = { ...state, selected: bag, letters };
  if (!entry) return { state: next };
  const correct = entry.letter.bag === bag;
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
