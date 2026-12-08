import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/place/router.js';

test('游戏厅可作为室内深链和地图聚焦目标', () => {
  assert.equal(parse('?place=arcade', { cityEnabled: true }).place, 'arcade');
  assert.equal(parse('?place=map&focus=arcade', { cityEnabled: true }).focus, 'arcade');
});

test('街机列表过滤无效外链，并按街机位顺序列出项目', async () => {
  const { ARCADE, playableCabinets } = await import('../src/venue/arcade/catalog.js');
  const unsafe = ['http://example.test', 'javascript:alert(1)', '//example.test', '/game', 'https:'].map(url => ({ url }));
  assert.deepEqual(playableCabinets([...unsafe, ...ARCADE]).map(({ id }) => id), ['mars-roadster', 'niuma', 'sorter', 'chain-beat', 'yarrow']);
});

test('内嵌街机只接受 games 下的同源文件，并计入可玩街机', async () => {
  const { ARCADE, arcadeCounts, playableCabinets } = await import('../src/venue/arcade/catalog.js');
  const niuma = ARCADE.find(({ id }) => id === 'niuma');
  const embeds = [
    'games/niuma/index.html', 'https://example.test/games/niuma/index.html',
    '/games/niuma/index.html', 'games/niuma/../index.html', 'games/niuma/..',
    'games/niuma/%2e%2e', 'games/niuma/index.html?lang=zh', 'games/niuma/index.html#play',
    'games/niuma/index.html\n', 'games/niuma/INDEX.html', 'games/niuma/sub/index.html',
    'games\\niuma\\index.html', null,
  ].map(embed => ({ embed }));
  assert.deepEqual(playableCabinets(embeds), [embeds[0]]);
  assert.equal(niuma?.embed, embeds[0].embed);
  assert.equal(niuma.url, undefined);
  assert.deepEqual(arcadeCounts(), { n: 4, booths: 1 });
  assert.deepEqual(arcadeCounts(embeds), { n: 1, booths: 0 });
});

test('外部游戏通过隔离 opener 的新标签页打开', async () => {
  const { ARCADE, openCabinet } = await import('../src/venue/arcade/catalog.js');
  const yarrow = ARCADE.find(({ id }) => id === 'yarrow');
  const calls = [];
  const browser = { open: (...args) => calls.push(args) };
  openCabinet(yarrow, browser);
  openCabinet({ url: 'http://example.test' }, browser);
  openCabinet({ ...ARCADE.find(entry => entry.id === 'chain-beat'), url: 'https://example.test' }, browser);
  assert.deepEqual(calls, [[yarrow.url, '_blank', 'noopener,noreferrer']]);
});

test('页面内游戏以动态导入函数作为入口，并计入可玩街机', async () => {
  const { ARCADE, arcadeCounts, playableCabinets } = await import('../src/venue/arcade/catalog.js');
  const sorter = ARCADE.find(({ id }) => id === 'sorter');
  assert.equal(typeof sorter?.inline, 'function');
  const entries = [{ inline: true }, { inline: './index.js' }, sorter];
  assert.deepEqual(playableCabinets(entries), [sorter]);
  assert.deepEqual(arcadeCounts(entries), { n: 1, booths: 0 });
});
