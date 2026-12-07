import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/place/router.js';

test('游戏厅可作为室内深链和地图聚焦目标', () => {
  assert.equal(parse('?place=arcade', { cityEnabled: true }).place, 'arcade');
  assert.equal(parse('?place=map&focus=arcade', { cityEnabled: true }).focus, 'arcade');
});

test('街机列表接受有效的 HTTPS 地址和内嵌游戏', async () => {
  const { ARCADE, playableCabinets } = await import('../src/venue/arcade/catalog.js');
  const unsafe = ['http://example.test', 'javascript:alert(1)', '//example.test', '/game', 'https:'].map(url => ({ url }));
  assert.deepEqual(playableCabinets([...unsafe, ...ARCADE]).map(({ id }) => id), ['mars-roadster', 'yarrow', 'chain-beat']);
});

test('外部游戏通过隔离 opener 的新标签页打开', async () => {
  const { ARCADE, openCabinet } = await import('../src/venue/arcade/catalog.js');
  const calls = [];
  const browser = { open: (...args) => calls.push(args) };
  openCabinet(ARCADE[1], browser);
  openCabinet({ url: 'http://example.test' }, browser);
  openCabinet({ ...ARCADE.find(entry => entry.id === 'chain-beat'), url: 'https://example.test' }, browser);
  assert.deepEqual(calls, [[ARCADE[1].url, '_blank', 'noopener,noreferrer']]);
});
