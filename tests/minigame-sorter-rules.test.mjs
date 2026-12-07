import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRound, chooseBag, arrive, deliver, advance, beltElapsed, intervalMs, summarize, BELT_MS,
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

test('前三封练习投错或漏投都不扣命，分对不计分', () => {
  let state = createRound({ practice: true });
  state = play(state, letter('GBP'), 'USD');
  assert.equal(state.lives, 3);
  state = advance(arrive(state, letter()), BELT_MS * 2).state;
  assert.equal(state.lives, 3);
  state = play(state, letter('EUR', true));
  assert.equal(state.score, 0);
  assert.equal(state.combo, 0);
  assert.equal(play(state, letter(), 'USD').lives, 2);
});

test('练习期皮带速度减半，出信间隔加倍', () => {
  const state = arrive(createRound({ practice: true }), letter());
  assert.equal(intervalMs(state), 2800);
  assert.equal(beltElapsed(advance(state, 1000).state), 500);
  assert.equal(advance(state, BELT_MS * 2 - 1).missed.length, 0);
  assert.equal(advance(state, BELT_MS * 2).missed.length, 1);
});

test('第三封练习结束后才开始完整的 90 秒倒计时', () => {
  let state = createRound({ practice: true });
  state = advance(state, 100_000).state;
  assert.equal(state.status, 'playing');
  assert.equal(state.roundStartedAt, null);
  state = play(play(state));
  state = advance(arrive(state, letter()), 110_000).state;
  assert.equal(state.roundStartedAt, 100_000 + BELT_MS * 2);
  assert.equal(advance(state, state.roundStartedAt + 89_999).state.status, 'playing');
  assert.equal(advance(state, state.roundStartedAt + 90_000).state.status, 'time');
});

test('传送带在第三封解决前不接收正式信件，切换时位移连续', () => {
  let state = createRound({ practice: true });
  for (let i = 0; i < 3; i++) state = arrive(state, letter());
  assert.equal(arrive(state, letter()), state);
  state = advance(state, 1000).state;
  const progress = beltElapsed(state);
  for (let i = 0; i < 3; i++) state = deliver(state).state;
  assert.equal(beltElapsed(state), progress);
  assert.equal(beltElapsed(advance(state, 1100).state), progress + 100);
  assert.equal(arrive(state, letter()).letters.length, 1);
});
