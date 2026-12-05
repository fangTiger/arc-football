import test from 'node:test';
import assert from 'node:assert/strict';
import * as animation from '../src/venue/mint/animation.js';
import { mintHud } from '../src/venue/mint/hud.js';
import { createMintRules } from '../src/venue/mint/rules.js';
import { setLang } from '../src/i18n.js';
const { createActionQueue } = animation;

test('冲压间隔至少 0.6 秒，最多排队十二个动作，溢出合并且保留映射', () => {
  const queue = createActionQueue();
  const action = { type: 'press', symbol: 'USDC', coins: 4, reason: '映射' };
  queue.add([{ ...action, animate: false }, ...Array.from({ length: 15 }, () => action)]);
  assert.equal(queue.size, 12);
  assert.equal(queue.next(0).coins, 4);
  assert.equal(queue.next(.59), undefined);
  for (let i = 1; i < 11; i++) assert.equal(queue.next(i).coins, 4);
  const merged = queue.next(11);
  assert.equal(merged.coins, 16);
  assert.equal(merged.combined, 4);
  assert.match(merged.reason, /映射.*连冲/);
  assert.equal(queue.size, 0);
});

test('收据晚到时，横向带上的硬币从当前位置改道，进入支线后锁定', () => {
  assert.equal(typeof animation.advanceCoinBelt, 'function');
  const coin = { x: -12, depth: 0 };
  const exits = { bridge: -8, vault: -1, other: 4 };
  animation.advanceCoinBelt(coin, 'other', exits, 2);
  assert.deepEqual(coin, { x: -10, depth: 0 });
  animation.advanceCoinBelt(coin, 'bridge', exits, 1);
  assert.deepEqual(coin, { x: -9, depth: 0 });
  animation.advanceCoinBelt(coin, 'bridge', exits, 2);
  assert.deepEqual(coin, { x: -8, depth: 1, lane: 'bridge' });
  animation.advanceCoinBelt(coin, 'vault', exits, 2);
  assert.deepEqual(coin, { x: -8, depth: 3, lane: 'bridge' });

  const pastExit = { x: -6, depth: 0 };
  animation.advanceCoinBelt(pastExit, 'bridge', exits, 1);
  assert.deepEqual(pastExit, { x: -7, depth: 0 });
});

test('详情标题跟随动作和页面语言', () => {
  const { initialState: state } = createMintRules();
  const data = { state, period: { start: 0 } };
  const runtime = { reasonFor: () => ({ reason: 'pending', evidence: [] }), merged: () => undefined };
  for (const [language, labels] of [['zh', ['铸造详情', '销毁详情']], ['en', ['Mint detail', 'Burn detail']]]) {
    setLang(language);
    const { describeAction } = mintHud(data, runtime);
    assert.deepEqual(['press', 'furnace'].map(type => describeAction({
      type, at: 0, reason: '公式', amount: 1, symbol: 'USDC', ref: { tx: '交易' },
    }).detailTitle), labels);
  }
});
