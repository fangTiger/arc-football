import assert from 'node:assert/strict';
import test from 'node:test';
import * as nodes from '../src/venue/hud/nodes.js';
import { describeDetailCard } from '../src/venue/hud/detail-card.js';
import { NETS } from '../src/config.js';
import { setLang, t } from '../src/i18n.js';
import { find, installDom } from './helpers/dom.mjs';

const address = '0x1234' + '5'.repeat(32) + 'abcd';
const hash = '0xabcdef' + '1'.repeat(54) + '1234';
const loadChip = () => import('../src/ui/hex-chip.js');

test('地址、哈希及纯文本按其长度缩写，其他值原样保留', async () => {
  const { shortHex, shortHexText } = await loadChip();
  assert.equal(shortHex(address), '0x1234…abcd');
  assert.equal(shortHex(hash), '0xabcdef…1234');
  assert.equal(shortHex('0x1234'), '0x1234');
  assert.equal(shortHex('0x' + 'z'.repeat(40)), '0x' + 'z'.repeat(40));
  assert.equal(shortHex(null), null);
  assert.equal(shortHexText(address + ' → ' + hash), '0x1234…abcd → 0xabcdef…1234');
  assert.equal(shortHexText(hash + '1'), hash + '1');
});

test('详情字段和说明显示短值并保留原文与浏览器链接', () => {
  const original = address + ' → ' + hash;
  const tree = describeDetailCard({
    fields: [{ label: '地址', value: address }, { label: '交易', value: hash }],
    reason: { route: original }, evidence: [original], note: original,
  }, { net: NETS.testnet });
  const all = [tree];
  for (const node of all) all.push(...(node.children ?? []));
  assert.ok(all.every(node => !/0x[0-9a-f]{40,}/i.test(node.text ?? '')));
  assert.equal(all.filter(node => node.text === '0x1234…abcd → 0xabcdef…1234' && node.title === original).length, 3);
  assert.ok(all.some(node => node.text === '0xabcdef…1234' && node.title === hash && node.href === NETS.testnet.tx + hash));
});

test('图标复制完整值，显示成功和失败反馈，双语名称可访问', async context => {
  const { renderHexChip } = await loadChip();
  installDom();
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const writes = [];
  let fail = false;
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { async writeText(value) {
    if (fail) throw new Error('剪贴板不可用');
    writes.push(value);
  } } } });
  context.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else delete globalThis.navigator;
  });
  for (const [language, addrLabel, hashLabel, copied, failed] of [
    ['zh', '复制地址', '复制交易哈希', '已复制', '复制失败'],
    ['en', 'Copy address', 'Copy transaction hash', 'Copied', 'Copy failed'],
  ]) {
    setLang(language);
    const addressChip = renderHexChip(document, address, { t, lookup: true, search: '?net=testnet&lang=' + language });
    const lookup = find(addressChip, node => node.tagName === 'a');
    const lookupLabel = language === 'zh' ? '查地址' : 'Look up address';
    assert.equal(lookup.textContent, '');
    assert.equal(lookup.getAttribute('aria-label'), lookupLabel);
    assert.equal(lookup.title, lookupLabel);
    assert.equal(lookup.href, '?net=testnet&lang=' + language + '&addr=' + address);
    for (const [value, label] of [[address, addrLabel], [hash, hashLabel]]) {
      fail = false;
      const root = renderHexChip(document, value, { t, net: NETS.testnet });
      const button = find(root, node => node.tagName === 'button');
      assert.equal(button.type, 'button');
      assert.equal(button.textContent, '');
      assert.equal(button.getAttribute('aria-label'), label);
      assert.equal(button.title, label);
      assert.equal(button.children[0].children[0].tagName, 'rect');
      await button.listeners.click[0]({ currentTarget: button });
      assert.equal(writes.at(-1), value);
      assert.equal(button.textContent, '');
      assert.equal(button.getAttribute('aria-label'), copied);
      assert.equal(button.children[0].children[0].tagName, 'polyline');
      context.mock.timers.tick(1500);
      assert.equal(button.getAttribute('aria-label'), label);
      fail = true;
      await button.listeners.click[0]({ currentTarget: button });
      assert.equal(button.textContent, '');
      assert.equal(button.getAttribute('aria-label'), failed);
      assert.equal(button.children[0].children[0].tagName, 'path');
      context.mock.timers.tick(1500);
      assert.equal(button.getAttribute('aria-label'), label);
    }
  }
  const chip = nodes.renderNode(document, (await loadChip()).describeHexChip(hash, { net: NETS.testnet }));
  const link = find(chip, node => node.tagName === 'a');
  assert.equal(link.href, NETS.testnet.tx + hash);
  assert.equal(link.target, '_blank');
  assert.equal(link.rel, 'noopener noreferrer');
});
