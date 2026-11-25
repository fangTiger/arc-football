// 比赛规则纯函数测试：分队、站位、动作分类、射门门槛、映射原因
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seat, classify, ShotHistory, reasonText, teamOfAddr } from '../src/match/rules.js';
import { ZERO } from '../src/config.js';
import { setLang } from '../src/i18n.js';

const A = (tail) => '0x' + '1'.repeat(40 - tail.length) + tail;

test('地址末位奇数进青队(0)，偶数进橙队(1)', () => {
  assert.equal(seat(A('a7')).team, 0);
  assert.equal(seat(A('a8')).team, 1);
  assert.equal(seat(A('AF')).team, 0); // 大写也能识别
  assert.equal(teamOfAddr(ZERO), null);
});

test('站位 = 倒数第 2~7 位 % 11，且同一地址稳定', () => {
  const a = '0x' + '0'.repeat(33) + '00000b1';
  assert.equal(seat(a).idx, 0xb % 11);
  assert.deepEqual(seat(a), seat(a.toUpperCase().replace('0X', '0x')));
  for (let i = 0; i < 200; i++) { const s = seat('0x' + (i * 7919).toString(16).padStart(40, '0')); assert.ok(s.idx >= 0 && s.idx < 11); }
});

test('铸造=界外球，销毁=出界，同队=传球，异队=抢断', () => {
  const h = new ShotHistory();
  const ev = (from, to, amount = 10) => ({ from, to, amount, hash: '0x' + 'a'.repeat(64) });
  assert.equal(classify(ev(ZERO, A('1')), h).kind, 'throw');
  assert.equal(classify(ev(A('1'), ZERO), h).kind, 'out');
  assert.equal(classify(ev(A('1'), A('3')), h).kind, 'pass');
  assert.equal(classify(ev(A('1'), A('2')), h).kind, 'steal');
});

test('历史不足 12 笔时不判射门', () => {
  const h = new ShotHistory();
  for (let i = 0; i < 11; i++) h.push(10);
  const r = classify({ from: A('1'), to: A('3'), amount: 1e9, hash: '0x' + '0'.repeat(64) }, h);
  assert.equal(r.kind, 'pass');
});

test('攒满 12 笔后超过历史最大值 = 射门；哈希末位 0-4 进球', () => {
  const fresh = () => { const h = new ShotHistory(); for (let i = 0; i < 12; i++) h.push(100 + i); return h; };
  const goal = classify({ from: A('1'), to: A('3'), amount: 500, hash: '0x' + 'f'.repeat(63) + '3' }, fresh());
  assert.equal(goal.kind, 'shot'); assert.equal(goal.goal, true);
  const save = classify({ from: A('1'), to: A('3'), amount: 500, hash: '0x' + 'f'.repeat(63) + 'b' }, fresh());
  assert.equal(save.kind, 'shot'); assert.equal(save.goal, false);
  const eq = classify({ from: A('1'), to: A('3'), amount: 111, hash: '0x' + '0'.repeat(64) }, fresh());
  assert.equal(eq.kind, 'pass'); // 等于最大值不算打破
  const h = fresh(); classify({ from: A('1'), to: A('3'), amount: 500, hash: '0x' + '0'.repeat(64) }, h);
  assert.equal(h.max(), 500); // 射门金额也进入历史，下一脚要更大才算射门
});

test('射门历史只保留最近 40 笔，可清空', () => {
  const h = new ShotHistory();
  h.push(1e6); for (let i = 0; i < 40; i++) h.push(1);
  assert.equal(h.max(), 1); assert.equal(h.size, 40);
  h.clear(); assert.equal(h.size, 0);
});

test('映射原因文本包含末位和结论（中文）', () => {
  setLang('zh');
  const t = reasonText({ from: A('a7'), to: A('a8') }, 'steal');
  assert.match(t, /末位 7/); assert.match(t, /末位 8/); assert.match(t, /抢断/);
  assert.match(reasonText({ from: ZERO, to: A('3') }, 'throw'), /铸造/);
  setLang('en');
});

test('映射原因文本默认英文，射门原因随参数变化', () => {
  setLang('en');
  const t = reasonText({ from: A('a7'), to: A('a8') }, 'steal');
  assert.match(t, /ending 7 plays for Teal/); assert.match(t, /ending 8 for Orange/); assert.match(t, /steal/);
  const s = reasonText({ from: A('1'), to: A('3'), hash: '0x' + 'e'.repeat(63) + '2' }, 'shot', { histSize: 40, prevMax: 99, goal: true });
  assert.match(s, /last 40/); assert.match(s, /99 USDC/); assert.match(s, /goal/);
  assert.match(reasonText({ from: ZERO, to: A('3') }, 'throw'), /mint/);
});

test('位置名称和缩写覆盖全部 11 个号位，非法号位返回 null', async () => {
  const { roleOf, roleShort } = await import('../src/match/rules.js');
  assert.equal(typeof roleOf, 'function'); assert.equal(typeof roleShort, 'function');
  assert.deepEqual(Array.from({ length: 11 }, (_, i) => roleOf(i)), ['gk', 'df', 'df', 'df', 'df', 'mf', 'mf', 'mf', 'fw', 'fw', 'fw']);
  assert.deepEqual(Array.from({ length: 11 }, (_, i) => roleShort(i)), ['GK', 'DF1', 'DF2', 'DF3', 'DF4', 'MF5', 'MF6', 'MF7', 'FW8', 'FW9', 'FW10']);
  for (const i of [-1, 11, 1.5, null, '1', NaN]) { assert.equal(roleOf(i), null); assert.equal(roleShort(i), null); }
});
