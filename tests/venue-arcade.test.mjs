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
  assert.deepEqual(playableCabinets([...unsafe, ...ARCADE]).map(({ id }) => id), ['mars-roadster', 'niuma', 'bridge-hold', 'orbit-blades', 'chain-beat', 'sorter', 'yarrow']);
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
  assert.deepEqual(arcadeCounts(), { n: 6, booths: 1 });
  assert.deepEqual(arcadeCounts(embeds), { n: 1, booths: 0 });
});

test('隔离 opener 的新标签须由游戏页确认，null 返回值不视为拦截', async () => {
  const { openCabinet } = await import('../src/venue/arcade/launch.js');
  const calls = [];
  let channel, timeout;
  const browser = {
    location: { href: 'https://city.test/sub/?place=arcade' },
    crypto: { randomUUID: () => 'test-token' },
    BroadcastChannel: class {
      constructor(name) { this.name = name; channel = this; }
      postMessage(value) { this.reply = value; }
      close() { this.closed = true; }
    },
    setTimeout: callback => { timeout = callback; },
    clearTimeout() {},
    open(...args) { calls.push(args); return null; },
  };
  const options = { lang: 'zh', net: 'mainnet', signal: new AbortController().signal };
  const launch = openCabinet({ id: 'yarrow' }, options, browser);
  assert.deepEqual(calls, [['https://city.test/sub/play.html?play=yarrow&lang=zh&net=mainnet#test-token',
    '_blank', 'noopener,noreferrer']]);
  assert.equal(channel.name, 'arcade-launch:test-token');
  channel.onmessage({ data: 'ready' });
  assert.equal(await launch, true);
  assert.equal(channel.reply, 'open');
  assert.equal(channel.closed, true);
  browser.location.href = 'https://city.test/sub/?place=arcade&capture&seed=17&focus=post';
  const seeded = openCabinet({ id: 'sorter' }, options, browser);
  const query = new URL(calls.at(-1)[0]).searchParams;
  assert.equal(query.get('seed'), '17');
  assert.ok(query.has('capture'));
  assert.ok(!query.has('focus'));
  channel.onmessage({ data: 'ready' });
  assert.equal(await seeded, true);
  const blocked = openCabinet({ id: 'niuma' }, options, browser);
  timeout();
  assert.equal(await blocked, false);
  assert.equal(channel.closed, true);
});

test('页面内游戏以动态导入函数作为入口，并计入可玩街机', async () => {
  const { ARCADE, arcadeCounts, playableCabinets } = await import('../src/venue/arcade/catalog.js');
  const sorter = ARCADE.find(({ id }) => id === 'sorter');
  assert.equal(typeof sorter?.inline, 'function');
  assert.equal(sorter.kind.zh, '长龙对撞');
  assert.match(sorter.pitch.en, /eight.*tail/i);
  assert.match(sorter.controls.zh, /加速.*漂移/);
  const entries = [{ inline: true }, { inline: './index.js' }, sorter];
  assert.deepEqual(playableCabinets(entries), [sorter]);
  assert.deepEqual(arcadeCounts(entries), { n: 1, booths: 0 });
});

test('游戏厅近景射线首先命中对应屏幕，并能发现新增遮挡', async t => {
  const THREE = await import('three');
  const { createInterior } = await import('../src/venue/arcade/scene.js');
  const { playableCabinets } = await import('../src/venue/arcade/catalog.js');
  stubArcadeCanvas(t);
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.innerWidth = 1440;
  globalThis.innerHeight = 900;
  t.after(() => {
    delete globalThis.matchMedia;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  });
  const interior = createInterior({ engine: { renderer: { domElement: {} } } }, playableCabinets());
  t.after(() => interior.dispose());
  const results = interior.stats().occlusionCheck;
  assert.ok(Array.isArray(results), '应提供近景射线检查结果');
  assert.deepEqual(results.map(({ id, clear }) => [id, clear]), [
    ['mars-roadster', true], ['niuma', true], ['bridge-hold', true], ['orbit-blades', true],
    ['chain-beat', true], ['sorter', true], ['coming-6', true], ['yarrow', true],
  ]);
  interior.focus('niuma');
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(3, 3, .2), new THREE.MeshBasicMaterial());
  blocker.name = '测试遮挡物';
  blocker.position.set(-3.6, 2.3, -1.5);
  interior.scene.getObjectByName('arcade-hall').add(blocker);
  assert.deepEqual(interior.stats().occlusionCheck.find(({ id }) => id === 'niuma'), {
    id: 'niuma', clear: false, firstHit: '测试遮挡物',
  });
});

test('待机画面含投币提示和扫描线，动画计时不重绘纹理', async t => {
  const canvas = stubArcadeCanvas(t);
  const { createScreen } = await import('../src/venue/arcade/screens.js');
  const screen = createScreen(undefined, '#7bece7');
  screen.paint(0, 'zh', true);
  assert.ok(canvas.text.includes('INSERT COIN'));
  assert.ok(canvas.rects.filter(([x, , w, h]) => x === 0 && w === 480 && h === 1).length > 40);
  const version = screen.texture.version;
  screen.paint(1, 'zh', true);
  screen.paint(2, 'en', true);
  assert.equal(screen.texture.version, version);
});

function stubArcadeCanvas(t) {
  const original = globalThis.document;
  const text = [], rects = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText: value => text.push(value),
    fillRect: (...values) => rects.push(values),
  }, { get: (object, key) => object[key] ?? (() => {}) });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { globalThis.document = original; });
  return { text, rects };
}
