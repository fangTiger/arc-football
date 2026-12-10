import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ledger from '../src/ui/ledger.js';
import { NETS, ZERO } from '../src/config.js';
import { t, setLang } from '../src/i18n.js';
import { installDom, find } from './helpers/dom.mjs';
const a = '0x' + '1'.repeat(40), b = '0x' + '2'.repeat(40), c = '0x' + '3'.repeat(40);
const rows = [
  { from: a, to: b, amountRaw: 1234567n, block: 2, idx: 0, hash: 'a', kind: 'native', blockTime: 1700000000000 },
  { from: c, to: a, amountRaw: 2n, block: 3, idx: 1, hash: 'b' },
  { from: a, to: a, amountRaw: 2n, block: 3, idx: 1, hash: 'c' },
];
test('方向、对手方、最小金额筛选，不修改输入', () => {
  assert.equal(typeof ledger.filterRows, 'function');
  assert.deepEqual(ledger.filterRows(rows, { center: a, dir: 'in' }), [rows[1]]);
  assert.deepEqual(ledger.filterRows(rows, { center: a, dir: 'self' }), [rows[2]]);
  assert.deepEqual(ledger.filterRows(rows, { center: a, party: b, minAmount: 1 }), [rows[0]]);
  assert.equal(ledger.filterRows(rows, { center: a, party: c, minAmount: 1 }).length, 0);
});
test('时间与整数金额排序稳定、分页夹紧边界', () => {
  assert.deepEqual(ledger.sortRows(rows, 'time-desc').map(r => r.hash), ['b', 'c', 'a']);
  assert.deepEqual(ledger.sortRows(rows, 'amount-asc').map(r => r.hash), ['b', 'c', 'a']);
  assert.deepEqual(ledger.sortRows(rows, 'amount-desc').map(r => r.hash), ['a', 'b', 'c']);
  assert.equal(rows[0].hash, 'a');
  assert.deepEqual(ledger.pageRows(rows, 99, 2), { rows: [rows[2]], total: 3, page: 2, pages: 2, size: 2 });
  assert.equal(ledger.pageRows([], -1, 50).page, 1);
});
test('动作只按地址判定；CSV 带 BOM、九字段、完整金额与 RFC4180 转义', () => {
  assert.equal(ledger.rowKind(rows[0]), 'steal'); assert.equal(ledger.rowKind(rows[1]), 'pass');
  assert.equal(ledger.rowKind({ from: ZERO, to: a }), 'throw'); assert.equal(ledger.rowKind({ from: a, to: ZERO }), 'out');
  setLang('zh');
  const csv = ledger.toCsv([{ ...rows[0], hash: 'a,"b\nc' }], { t, center: a });
  assert.ok(csv.startsWith('\ufeff时间,方向,发送方,接收方,金额,类型,动作,区块,交易哈希\r\n'));
  assert.ok(csv.includes('1.234567,原生 USDC,抢断,2,"a,""b\nc"'));
  assert.ok(csv.includes('2023-11-14T22:13:20.000Z,转出'));
  setLang('en');
});
test('渲染文本安全、整行键盘可达、分页与筛选状态可保持', () => {
  const dom = installDom(), host = document.createElement('section'), opened = [];
  const ui = ledger.createLedger(host, { t, onOpen: r => opened.push(r) });
  ui.render({ center: a, rows: [rows[0]], total: 1, page: 1, pages: 1, size: 50 });
  const row = find(host, e => e.attrs['data-ledger-row'] != null);
  assert.equal(row.tagName, 'button'); row.fire('click'); assert.equal(opened[0], rows[0]);
  find(host, e => e.attrs['data-dir'] === 'in').fire('click'); assert.equal(ui.state().dir, 'in');
  ui.setFilter({ party: b }); assert.equal(ui.state().party, b);
  find(host, e => e.attrs['data-action'] === 'clear-party').fire('click'); assert.equal(ui.state().party, null);
});

test('明细里可独立打开交易链接和本地详情，刷新后保留链接焦点', () => {
  const host = installDom().get('lookup'), opened = [];
  const net = NETS.testnet, hash = '0x' + 'ab'.repeat(32);
  const event = { ...rows[0], hash };
  const ui = ledger.createLedger(host, { net, t, onOpen: row => opened.push(row) });
  const view = { center: a, ...ledger.pageRows([event, rows[1]]) };
  ui.render(view);
  const row = find(host, element => element.getAttribute('data-ledger-row'));
  const link = find(host, element => element.tagName === 'a');
  assert.equal(link?.href, net.tx + hash);
  assert.equal(link.target, '_blank');
  assert.equal(link.rel, 'noopener noreferrer');
  assert.ok(link.parentNode.parentNode === row.parentNode);
  assert.equal(find(row, element => element.tagName === 'a'), undefined);
  row.fire('click');
  assert.deepEqual(opened, [event]);
  link.focus();
  ui.render(view);
  assert.ok(document.activeElement === find(host, element => element.tagName === 'a'));
});

test('刷新行在挂入 DOM 后恢复键盘焦点', () => {
  const dom = installDom(), host = dom.get('lookup');
  const ui = ledger.createLedger(host, { t });
  ui.render({ center: a, rows, total: 3, page: 1, pages: 1, size: 50 });
  const row = find(host, e => e.attrs['data-ledger-row'] != null);
  const proto = Object.getPrototypeOf(row), previous = proto.focus;
  proto.focus = function () { if (host.contains(this)) document.activeElement = this; };
  try {
    row.focus(); ui.render({ center: a, rows: rows.slice(), total: 3, page: 1, pages: 1, size: 50 });
    assert.notEqual(document.activeElement, row);
    assert.equal(document.activeElement.getAttribute('data-ledger-row'), row.getAttribute('data-ledger-row'));
    assert.ok(host.contains(document.activeElement));
  } finally { proto.focus = previous; }
});

test('截至区块筛选含边界，跟随标签与取消跟随保留其余筛选', () => {
  assert.deepEqual(ledger.filterRows(rows, { center: a, maxBlock: 2 }), [rows[0]]);
  installDom(); setLang('zh'); const host = document.createElement('section');
  const ui = ledger.createLedger(host, { t });
  ui.setFilter({ maxBlock: 2, cutoffTime: '2026-11-12 14:03', dir: 'out' });
  assert.match(host.textContent, /跟随时间轴 · 截至约/);
  find(host, n => n.attrs['data-action'] === 'unfollow').fire('click');
  assert.equal(ui.state().maxBlock, null); assert.equal(ui.state().dir, 'out'); setLang('en');
});
