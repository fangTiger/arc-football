import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang } from '../src/i18n.js';
import { createBrandReadout } from '../src/world/brand-readout.js';
import { find, installDom } from './helpers/dom.mjs';

test('品牌读数沿用总线状态，切换语言后更新文案', () => {
  installDom();
  setLang('zh');
  const { root, network } = createBrandReadout();
  network();
  assert.equal(root.dataset.live, 'false');
  assert.equal(root.textContent, '正在连接');

  const connected = { rpcOk: true, lastBlock: 123 };
  network(connected);
  assert.equal(root.dataset.live, 'true');
  assert.equal(root.textContent, '主网实时');

  network({ ...connected, rpcOk: false });
  assert.equal(root.dataset.live, 'false');
  assert.equal(root.textContent, '重新连接中');

  setLang('en');
  network(connected);
  assert.equal(root.textContent, 'Mainnet live');
  network({ ...connected, net: { key: 'testnet' } });
  assert.equal(root.textContent, 'Testnet live');
});

test('品牌时钟在本地分钟边界更新，午夜显示 00:00', () => {
  installDom();
  const { root, clock } = createBrandReadout();
  const time = find(root, node => node.tagName === 'time');
  const values = [];
  Object.defineProperty(time, 'textContent', { set: value => values.push(value) });

  clock(new Date(2026, 11, 13, 23, 59, 0).getTime());
  clock(new Date(2026, 11, 13, 23, 59, 59).getTime());
  clock(new Date(2026, 11, 14, 0, 0, 0).getTime());

  assert.deepEqual(values, ['23:59', '00:00']);
  assert.equal(time.dateTime, '00:00');
});
