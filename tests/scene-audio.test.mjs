import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio/sound.js';
import { bus } from '../src/bus.js';
import { NETS, USDC } from '../src/config.js';
import { configureExchange } from '../src/venue/exchange/config.js';
import { reduceExchange } from '../src/venue/exchange/rules.js';
import { createInterior } from '../src/venue/exchange/scene.js';
import { swapLog, TOKEN } from './fixtures/exchange/logs.mjs';

function fixture(t) {
  const ramps = [];
  const pref = new Map([['arc-sound', '0']]);
  const files = [];
  const params = () => ({
    value: 0,
    cancelScheduledValues() {},
    setTargetAtTime() {},
    setValueAtTime(value) { this.value = value; },
    linearRampToValueAtTime(value, time) { ramps.push([this.value, value, time]); },
    exponentialRampToValueAtTime() {},
  });
  const node = () => ({
    gain: params(), frequency: params(), Q: {}, threshold: {}, ratio: {}, attack: {}, release: {},
    connect() {}, disconnect() {}, start() {}, stop() {}, getFloatTimeDomainData() {},
  });
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: 8000,
    createDynamicsCompressor: node, createGain: node, createAnalyser: node, createConvolver: node,
    createBiquadFilter: node, createBufferSource: node, createOscillator: node,
    createBuffer: (_channels, len) => ({ getChannelData: () => new Float32Array(len) }),
    createMediaElementSource: node, resume: async () => {},
    suspend: async () => { ctx.state = 'suspended'; },
  };
  const globals = {
    window: { AudioContext: function () { return ctx; } },
    document: { hidden: false, addEventListener() {} },
    addEventListener() {}, removeEventListener() {},
    sessionStorage: { getItem: key => pref.get(key), setItem: (key, value) => pref.set(key, value) },
    Audio: class {
      paused = true;
      currentTime = 3;
      constructor() { files.push(this); }
      async play() { this.paused = false; }
      pause() { this.paused = true; }
      addEventListener() {}
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
    Object.defineProperty(globalThis, key, { value, configurable: true });
  }
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, headers: new Headers({ 'content-type': 'audio/mpeg' }) }));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
  return { ctx, ramps, files, fetch, settle };
}

test('地图首次开声时等待进入体育场再读取及播放音乐', async t => {
  const { files, fetch, settle } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  await settle();
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(audio.state().playing, false);
  audio.setPlace('stadium');
  await settle();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(files[0].paused, false);
});

test('地图和体育场双向淡化各用 600 ms，途中反向保持当前音量', async t => {
  const { ctx, ramps, files, settle } = fixture(t);
  const audio = createAudio();
  audio.enable(true);
  await settle();
  audio.setPlace('map');
  assert.deepEqual(ramps, [[1, 0, 10.6], [0, 1, 10.6]]);
  assert.equal(files[0].paused, false);
  ctx.currentTime = 10.3;
  t.mock.timers.tick(300);
  audio.setPlace('stadium');
  assert.deepEqual(ramps.slice(2).map(([from, target, time]) => [+from.toFixed(2), target, time]), [[0.5, 1, 10.9], [0.5, 0, 10.9]]);
  t.mock.timers.tick(300);
  assert.equal(files[0].paused, false);
  audio.setPlace('map');
  t.mock.timers.tick(600);
  assert.equal(audio.state().playing, false);
});

test('场景切换和音乐开关维持全局静音偏好', async t => {
  const { fetch, settle } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.setMusic(false);
  audio.setMusic(true);
  audio.setPlace('stadium');
  await settle();
  assert.equal(audio.state().enabled, false);
  assert.equal(audio.state().running, false);
  assert.equal(fetch.mock.callCount(), 0);
});

test('造币厂的混音与城市在 600 ms 内交叉淡化，并保持全局声音开关', async t => {
  const { ctx, ramps } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  audio.setPlace('mint');
  assert.deepEqual(ramps, [[0, 0, 10.6], [1, 0, 10.6], [0, 1, 10.6]]);
  ctx.currentTime = 10.6;
  audio.setPlace('map');
  assert.deepEqual(ramps.slice(3).map(([from, to, time]) => [+from.toFixed(2), to, time]), [[0, 0, 11.2], [0, 1, 11.2], [1, 0, 11.2]]);
  audio.enable(false);
  assert.equal(audio.state().running, false);
});

test('跨链桥独立混音沿用 600 ms 交叉淡化和全局静音', t => {
  const { ctx, ramps } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  audio.setPlace('bridge');
  assert.deepEqual(ramps, [[0, 0, 10.6], [1, 0, 10.6], [0, 1, 10.6]]);
  ctx.currentTime = 10.6;
  audio.setPlace('map');
  assert.deepEqual(ramps.slice(3).map(([from, to, time]) => [+from.toFixed(2), to, time]), [[0, 0, 11.2], [0, 1, 11.2], [1, 0, 11.2]]);
  audio.enable(false);
  assert.equal(audio.state().enabled, false);
  assert.equal(audio.state().running, false);
});

test('夜市与钥匙铺之间的混音在 600 ms 内交叉淡化', t => {
  const { ctx, ramps } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  audio.setPlace('bazaar');
  assert.deepEqual(ramps, [[0, 0, 10.6], [1, 0, 10.6], [0, 1, 10.6]]);
  ctx.currentTime += .6;
  audio.setPlace('keys');
  assert.deepEqual(ramps.slice(3).map(([from, to, time]) => [+from.toFixed(2), to, time]),
    [[0, 0, 11.2], [0, 0, 11.2], [1, 0, 11.2], [0, 1, 11.2]]);
  audio.enable(false);
  assert.equal(audio.state().running, false);
});

test('游戏厅底噪保持低音量，投币遵守全局静音', t => {
  const { ctx, fetch } = fixture(t);
  const audio = createAudio({ place: 'map' });
  let bed;
  t.mock.method(ctx, 'createBuffer', (_channels, length, rate) => {
    const data = new Float32Array(length);
    if (length === 8000 && rate === 8000) bed = data;
    return { getChannelData: () => data };
  });
  const oscillator = t.mock.method(ctx, 'createOscillator');
  audio.enable(true);
  audio.setPlace('arcade');
  assert.ok(bed.some(sample => Math.abs(sample) > .01));
  assert.ok(bed.every(sample => Math.abs(sample) <= .025));
  const beforeCoin = oscillator.mock.callCount();
  bus.emit('arcade:coin');
  assert.equal(oscillator.mock.callCount(), beforeCoin + 1);
  audio.enable(false);
  bus.emit('arcade:coin');
  assert.equal(oscillator.mock.callCount(), beforeCoin + 1);
  assert.equal(fetch.mock.callCount(), 0);
});

test('邮局和游戏厅循环底噪在淡出结束时断开，快速重进创建新音源', t => {
  const { ctx } = fixture(t);
  const sources = [];
  const disconnects = [];
  for (const kind of ['createGain', 'createBiquadFilter']) {
    const create = ctx[kind];
    t.mock.method(ctx, kind, () => ({ ...create(), disconnect() { disconnects.push(kind); } }));
  }
  const create = ctx.createBufferSource;
  t.mock.method(ctx, 'createBufferSource', () => {
    const node = { ...create(), stop(time) { this.stops.push(time); }, disconnect() { this.disconnected = true; }, stops: [] };
    sources.push(node);
    return node;
  });
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  for (const place of ['post', 'arcade']) {
    audio.setPlace(place);
    const first = sources.at(-1);
    assert.equal(first.loop, true);
    audio.setPlace('map');
    assert.deepEqual(first.stops, [ctx.currentTime + .6]);
    assert.equal(first.disconnected, undefined);
    audio.setPlace(place);
    assert.notEqual(first, sources.at(-1));
    const before = disconnects.length;
    first.onended();
    assert.equal(first.disconnected, true);
    assert.equal(disconnects.length - before, place === 'post' ? 5 : 1);
    audio.setPlace('map');
    sources.at(-1).onended();
  }
});

function exchangeFixture(t) {
  const { ctx } = fixture(t);
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const canvas = { createLinearGradient: gradient, createRadialGradient: gradient,
    fillRect: noop, fillText: noop, strokeRect: noop, beginPath: noop, lineTo: noop, moveTo: noop, stroke: noop,
    save: noop, restore: noop, scale: noop, translate: noop, rotate: noop, arc: noop, fill: noop };
  document.createElement = () => ({ getContext: () => canvas });
  const matchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
  t.after(() => matchMedia ? Object.defineProperty(globalThis, 'matchMedia', matchMedia) : delete globalThis.matchMedia);
  const scene = createInterior({ engine: {}, markTransaction: noop });
  const audio = createAudio({ place: 'exchange' });
  audio.enable(true);
  t.after(() => { audio.enable(false); scene.dispose(); });
  const oscillator = t.mock.method(ctx, 'createOscillator');
  const pair = { token0: USDC, token1: TOKEN, nativeUsdc: true };
  const { liveQuery } = configureExchange(NETS.mainnet, { pairs: { get: () => pair } });
  const now = 3_600_000 + 120_000;
  let state, index = 0;
  function trade({ animate = true, large = false, sell = false } = {}) {
    const amount = (large ? 10_000n : 1n) * 10n ** 18n;
    const log = swapLog(100, index++, now, { amount0: sell ? amount : -amount, amount1: sell ? -100n : 100n });
    const event = liveQuery.parse(log, { now, animate });
    const next = reduceExchange(state, { now, events: [event] });
    state = next.state;
    scene.apply(next.actions, state, { active: true });
  }
  return { scene, ctx, oscillator, trade, audio };
}

test('交易所一秒内十笔实时成交只播放两次提示，买卖音高不同', t => {
  const { ctx, oscillator, trade } = exchangeFixture(t);
  for (let i = 0; i < 10; i++) {
    ctx.currentTime = 10 + i * .1;
    trade({ sell: i === 1 });
  }
  assert.equal(oscillator.mock.callCount(), 2);
  assert.notEqual(oscillator.mock.calls[0].result.frequency.value, oscillator.mock.calls[1].result.frequency.value);
  ctx.currentTime = 10.99;
  trade();
  assert.equal(oscillator.mock.callCount(), 2);
  ctx.currentTime = 11.01;
  trade();
  assert.equal(oscillator.mock.callCount(), 3);
});

test('交易所回填大宗成交保持静音，实时大宗仅在横幅出现时播放双音', t => {
  const { scene, oscillator, trade } = exchangeFixture(t);
  trade({ animate: false, large: true });
  scene.update();
  assert.equal(oscillator.mock.callCount(), 0);
  trade({ large: true });
  assert.equal(oscillator.mock.callCount(), 1);
  scene.update();
  assert.equal(oscillator.mock.callCount(), 3);
  scene.localize();
  scene.update();
  assert.equal(oscillator.mock.callCount(), 3);
});

test('交易所与报刊亭环境声按需创建，快速重进复用，离场后释放', t => {
  const { ctx } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  const sources = [];
  const create = ctx.createBufferSource;
  t.mock.method(ctx, 'createBufferSource', () => {
    const source = { ...create(), stop: t.mock.fn(), disconnect: t.mock.fn() };
    sources.push(source);
    return source;
  });
  for (const [index, place] of ['exchange', 'newsstand', 'gallery'].entries()) {
    audio.setPlace(place);
    const bed = sources.at(-1);
    assert.equal(bed?.loop, true);
    audio.setPlace(place);
    audio.setPlace('map');
    audio.setPlace(place);
    assert.equal(sources.length, index + 1);
    t.mock.timers.tick(600);
    assert.equal(bed.stop.mock.callCount(), 0);
    audio.setPlace('map');
    t.mock.timers.tick(10_000);
    assert.equal(bed.stop.mock.callCount(), 1);
    assert.equal(bed.disconnect.mock.callCount(), 1);
    assert.equal(sources.length, index + 1);
  }
  audio.enable(false);
  audio.setPlace('gallery');
  t.mock.timers.tick(10_000);
  assert.equal(sources.length, 3);
});
