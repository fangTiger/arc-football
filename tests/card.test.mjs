import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCard } from '../src/ui/card.js';
import { installDom, find } from './helpers/dom.mjs';
import { setLang } from '../src/i18n.js';
import { NETS, ZERO } from '../src/config.js';

test('详情卡仅为非零地址提供图谱入口并传给回调', () => {
  const dom = installDom(), opened = [];
  globalThis.addEventListener = () => {};
  const addr = '0x' + '1'.repeat(40);
  const card = createCard({ net: NETS.mainnet, getReceipt: async () => ({ gasUsed: '0x0', status: '0x1', logs: [] }), getHead: () => 2, onLookup: a => opened.push(a) });
  try {
    card.open({ from: ZERO, to: addr, hash: '0x' + 'a'.repeat(64), amountRaw: 1000000n, block: 1, seenAt: Date.now() });
    const buttons = [];
    const walk = e => { if (e.attrs['data-lookup']) buttons.push(e); e.children.forEach(walk); }; walk(dom.get('card'));
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].getAttribute('aria-label'), 'Look up address');
    assert.equal(buttons[0].textContent, '');
    assert.ok(buttons[0].href?.endsWith('addr=' + addr));
    buttons[0].fire('click', { button: 0 });
    assert.deepEqual(opened, [addr]);
    assert.ok(find(dom.get('card'), e => e.href === NETS.mainnet.addr + addr && e.title === addr));
  } finally { card.hide(); }
});

test('查地址来源显示类型方向与约估时间，忽略比赛射门，切语言保留来源', () => {
  const dom = installDom(); globalThis.addEventListener = () => {}; setLang('zh');
  const a = '0x' + '1'.repeat(40), b = '0x' + '2'.repeat(40);
  const card = createCard({ net: NETS.mainnet, getReceipt: async () => ({ gasUsed: '0x0', status: '0x1', logs: [] }), getHead: () => 2 });
  try {
    card.open({ from: b, to: a, kind: 'native', hash: '0x' + 'a'.repeat(64), amountRaw: 1234567n, block: 1, blockTime: Date.now() - 60000 }, { source: 'lookup', center: a });
    const text = dom.get('card').textContent;
    assert.match(text, /原生 USDC/); assert.match(text, /方向转入/); assert.match(text, /按区块估算/); assert.match(text, /抢断/); assert.doesNotMatch(text, /看台|射门/);
    setLang('en'); assert.match(dom.get('card').textContent, /Native USDC/); assert.match(dom.get('card').textContent, /estimated by block/);
    card.open({ from: a, to: a, kind: 'shot', hash: '0x' + 'b'.repeat(64), amountRaw: 0n, block: 1 }, { source: 'lookup', center: a });
    assert.match(dom.get('card').textContent, /Self/); assert.doesNotMatch(dom.get('card').textContent, /Shot|NaN/);
  } finally { card.hide(); setLang('en'); }
});

test('体育场详情收起后，切语言保留状态，选中下一笔交易时展开', () => {
  const dom = installDom(); setLang('en');
  const panel = dom.get('card');
  const card = createCard({ net: NETS.testnet, getReceipt: async () => ({ gasUsed: '0x0', status: '0x1', logs: [] }), getHead: () => 2 });
  const action = { from: ZERO, to: '0x' + '1'.repeat(40), hash: '0x' + 'a'.repeat(64), amountRaw: 1000000n, block: 1, seenAt: Date.now() };
  try {
    card.open(action);
    const toggle = find(panel, node => node.className === 'venue-hud-toggle');
    assert.equal(toggle?.getAttribute('aria-label'), 'Hide');
    toggle.fire('click');
    setLang('zh');
    assert.equal(toggle.getAttribute('aria-label'), '展开');
    assert.equal(panel.dataset.collapsed, 'true');
    card.open({ ...action, hash: '0x' + 'b'.repeat(64) });
    assert.equal(panel.dataset.collapsed, 'false');
    assert.equal(toggle.getAttribute('aria-label'), '收起');
  } finally { card.hide(); setLang('en'); }
});
