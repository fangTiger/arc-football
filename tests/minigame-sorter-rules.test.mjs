import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRound, chooseBag, arrive, deliver, advance, intervalMs, summarize, BELT_MS,
} from '../src/minigames/sorter/rules.js';

const letter = (bag = 'EUR', live = false) => ({ bag, live });
const play = (state, mail = letter(), bag = mail.bag) =>
  deliver(arrive(state, mail), bag).state;

test('分拣邮差选袋循环，分对加分并记录币种', () => {
  const initial = createRound();
  let state = chooseBag(initial, -1);
  assert.equal(state.selected, 'other');
  assert.equal(chooseBag(state, 1).selected, 'EUR');
  state = play(state, letter('GBP'));
  assert.deepEqual(summarize(state), { score: 100, bestCombo: 1, distribution: { GBP: 1 } });
  assert.equal(initial.score, 0);
});

test('第 5 封起用新倍数，倍数最高为五，金色分数翻倍', () => {
  let state = createRound();
  for (let i = 0; i < 24; i++) state = play(state);
  assert.equal(state.multiplier, 5);
  const score = state.score;
  state = play(state, letter('USD', true));
  assert.equal(state.score - score, 1000);
  assert.equal(state.multiplier, 5);
  assert.equal(state.score, 8400);
});

test('分错和漏投都扣命，重置连击和速度，最高连击保留', () => {
  let state = createRound();
  for (let i = 0; i < 5; i++) state = play(state);
  assert.equal(intervalMs(state), 1288);
  state = play(state, letter(), 'USD');
  assert.equal(state.lives, 2);
  assert.equal(state.combo, 0);
  assert.equal(intervalMs(state), 1400);
  state = play(state);
  state = advance(arrive(state, letter()), BELT_MS).state;
  assert.equal(state.lives, 1);
  assert.equal(state.combo, 0);
  assert.equal(summarize(state).bestCombo, 5);
  assert.equal(play(state, letter(), 'USD').status, 'out-of-lives');
});

test('出信间隔下限为 550 毫秒，到 90 秒立即结束', () => {
  let state = createRound();
  for (let i = 0; i < 100; i++) state = play(state);
  assert.equal(intervalMs(state), 550);
  state = advance(state, 89_999).state;
  assert.equal(state.status, 'playing');
  state = advance(arrive(state, letter()), 90_000).state;
  assert.equal(state.status, 'time');
  assert.equal(deliver(state, 'EUR').state, state);
});
