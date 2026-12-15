import assert from 'node:assert/strict';
import test from 'node:test';
import { bus } from '../src/bus.js';
import { createAudio } from '../src/audio/sound.js';

import { startCarol } from '../src/season/xmas/audio/index.js';
import { recordingPlaylistForPhase } from '../src/season/xmas/audio/recordings.js';
import { createCarolSynth } from '../src/season/xmas/audio/synth.js';

function fixture(t) {
  const noop = () => {};
  const sources = [], gains = [], reverbs = [], listeners = new Map(), media = [], mediaSources = [];
  class FakeAudio extends EventTarget {
    constructor() {
      super();
      media.push(this);
    }
    paused = true;
    ended = false;
    readyState = 0;
    currentTime = 0;
    history = [];
    error = null;
    set src(value) {
      this.file = value;
      this.history.push(value);
      this.currentTime = 0;
      this.readyState = 0;
      this.ended = false;
      this.error = null;
    }
    get src() { return this.file; }
    async play() {
      this.paused = false;
      this.readyState = 4;
    }
    pause() { this.paused = true; }
    removeAttribute(name) { if (name === 'src') this.file = undefined; }
    load() { this.readyState = 0; }
    fire(type) {
      this.paused = true;
      this.ended = type === 'ended';
      this.error = type === 'error' ? { code: 4 } : null;
      this.dispatchEvent(new Event(type));
    }
  }
  const param = () => ({ value: 0, cancelScheduledValues: noop,
    setValueAtTime(value) { this.value = value; }, setTargetAtTime(value) { this.value = value; },
    linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), playbackRate: param(),
    threshold: param(), ratio: param(), attack: param(), release: param(),
    connect(destination) { this.connected = destination; }, disconnect: t.mock.fn(),
    start: t.mock.fn(), stop: t.mock.fn(), getFloatTimeDomainData: noop });
  const source = () => {
    const audioNode = node();
    sources.push(audioNode);
    return audioNode;
  };
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: 8000, destination: {},
    addEventListener: noop, removeEventListener: noop,
    createGain: () => { const gain = node(); gains.push(gain); return gain; },
    createConvolver: () => { const reverb = node(); reverbs.push(reverb); return reverb; },
    createDynamicsCompressor: node, createAnalyser: node, createBiquadFilter: node,
    createBufferSource: source, createOscillator: source,
    createMediaElementSource: element => {
      const input = { ...node(), element };
      mediaSources.push(input);
      return input;
    },
    createBuffer: (channels, length, sampleRate) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { duration: length / sampleRate, getChannelData: channel => data[channel] };
    },
    async resume() { this.state = 'running'; this.onstatechange?.(); },
    async suspend() { this.state = 'suspended'; this.onstatechange?.(); },
  };
  const document = { hidden: false, addEventListener: (type, fn) => listeners.set(type, fn) };
  const preferences = new Map([['arc-sound', '0']]);
  const globals = {
    window: { AudioContext: function () { return ctx; },
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: (type, fn) => { if (listeners.get(type) === fn) listeners.delete(type); },
    },
    document, Audio: FakeAudio,
    addEventListener: noop, removeEventListener: noop,
    sessionStorage: { getItem: key => preferences.get(key), setItem: (key, value) => preferences.set(key, value) },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const advance = seconds => {
    for (let elapsed = 0; elapsed < seconds; elapsed += .02) {
      ctx.currentTime += .02;
      t.mock.timers.tick(20);
    }
  };
  return { ctx, node, sources, gains, reverbs, advance, document, listeners, media, mediaSources };
}

test('九种合成音色共享 24 声预算，停止时取消已排期音符', t => {
  const { ctx, node, sources } = fixture(t);
  const synth = createCarolSynth({ context: ctx, destination: node() });
  const names = ['musicBox', 'celesta', 'glockenspiel', 'handbell', 'churchBell', 'brass', 'choir', 'sleigh', 'harp'];
  for (let index = 0; index < 40; index++) {
    const played = synth.play({ instrument: names[index % names.length], pitch: 67, at: 10, duration: 1, volume: .1 });
    assert.equal(played, index < 24);
  }
  assert.equal(sources.length, 24);
  assert.equal(synth.voiceCount(), 24);
  assert.ok(sources.some(source => source.buffer?.getChannelData(0).some(sample => Math.abs(sample) > .01)));
  sources[0].onended();
  assert.equal(synth.voiceCount(), 23);
  synth.stop();
  assert.equal(synth.voiceCount(), 0);
  assert.equal(sources[1].stop.mock.calls.at(-1).arguments[0], 10);
});

function start(t) {
  const env = fixture(t);
  const audio = createAudio({ place: 'map' });
  const carol = startCarol({ audio });
  t.after(() => carol.dispose());
  return { ...env, audio, carol, snapshot: window.__debug.carol };
}

const season = (enabled, phase = 'advent') => bus.emit('season:state', { enabled, phase });

test('各阶段的录音歌单保留常规顺序，跨年曲仅在元旦优先', () => {
  const common = ['Jingle Bells', 'Deck the Halls', 'We Wish You a Merry Christmas', 'O Christmas Tree', 'Up on a Housetop'];
  for (const phase of ['advent', 'christmas', 'boxing-day', 'twelve-days', 'epiphany', 'new-years-eve']) {
    const tracks = recordingPlaylistForPhase(phase, () => 0);
    assert.deepEqual(tracks.slice(0, 5).map(track => track.title), common);
    assert.equal(tracks.length, 11);
    assert.equal(new Set(tracks.map(track => track.src)).size, 11);
    assert.ok(tracks.every(track => track.title !== 'Auld Lang Syne'));
  }
  for (const phase of ['new-year', 'new-years-day']) {
    const tracks = recordingPlaylistForPhase(phase, () => .99);
    assert.deepEqual(tracks.slice(0, 6).map(track => track.title), ['Auld Lang Syne', ...common]);
    assert.equal(tracks.length, 12);
    assert.ok(tracks.every(track => track.performer && track.duration > 0 &&
      /^(Public domain|CC BY 3\.0)$/.test(track.license) && track.sourcePage.startsWith('https://commons.wikimedia.org/wiki/File:')));
  }
  const regular = recordingPlaylistForPhase('advent', () => 0);
  assert.deepEqual(recordingPlaylistForPhase('advent', () => .99), [regular.at(-1), ...regular.slice(0, -1)]);
});

test('录音逐首预加载、播放结束后顺序循环，跨年曲只播一次', t => {
  const { audio, snapshot, media, mediaSources } = start(t);
  audio.enable(true);
  season(true, 'new-years-day');
  assert.equal(snapshot().track, 'Auld Lang Syne');
  assert.equal(snapshot().source, 'recording');
  assert.equal(media.length, 1);
  const [element] = media;
  assert.equal(element.preload, 'auto');
  assert.equal(element.history.length, 1);
  assert.equal(mediaSources.length, 1);
  assert.equal(snapshot().voices, 0);
  const titles = [snapshot().track];
  for (let i = 0; i < 12; i++) {
    element.fire('ended');
    titles.push(snapshot().track);
  }
  assert.equal(titles[1], 'Jingle Bells');
  assert.equal(new Set(titles.slice(1, 12)).size, 11);
  assert.equal(titles[12], titles[1]);
  assert.ok(titles.every((title, i) => title !== titles[i - 1]));
  assert.equal(media.length, 1);
  assert.equal(mediaSources.length, 1);
});

test('加载失败时跳下一首，常规歌单全部失败后才启用合成器', t => {
  const { audio, snapshot, media, advance } = start(t);
  audio.enable(true);
  season(true);
  assert.equal(snapshot().source, 'recording');
  const [element] = media;
  for (let i = 0; i < 10; i++) {
    const before = snapshot().track;
    element.fire('error');
    assert.equal(snapshot().source, 'recording');
    assert.notEqual(snapshot().track, before);
  }
  element.fire('error');
  advance(.1);
  assert.equal(new Set(element.history).size, 11);
  assert.equal(snapshot().source, 'synth');
  assert.equal(snapshot().playing, true);
  assert.ok(snapshot().voices > 0);
  assert.equal(element.src, undefined);
});

test('浏览器禁止自动播放时等待触屏手势，保留当前曲目', async t => {
  const { audio, snapshot, media, listeners } = start(t);
  t.mock.method(Audio.prototype, 'play', async function () {
    if (!this.allowed) throw new DOMException('等待手势', 'NotAllowedError');
    this.paused = false;
    this.readyState = 4;
  });
  audio.enable(true);
  season(true);
  await Promise.resolve();
  const [element] = media;
  assert.equal(snapshot().source, 'recording');
  assert.equal(snapshot().playing, false);
  element.allowed = true;
  listeners.get('pointerup')?.({ pointerType: 'touch' });
  assert.equal(snapshot().playing, true);
  assert.equal(element.history.length, 1);
});

test('录音用干声并按市集距离压低音量，合成效果保留原电平', t => {
  const { audio, carol, advance, mediaSources, reverbs, gains } = start(t);
  audio.enable(true);
  season(true);
  const dry = mediaSources[0].connected;
  const level = .55 * 10 ** (-6 / 20);
  assert.equal(dry.gain.value, level);
  assert.ok(dry.connected === reverbs[1].connected.connected, '录音直接到混音总线，绕开混响');
  const synth = gains.find(node => node !== dry && node.gain.value === level);
  carol.setDistances(0, 1000);
  advance(.2);
  assert.ok(Math.abs(dry.gain.value - .1 * level) < 1e-9);
  assert.equal(synth.gain.value, level);
});

test('午夜静音先淡出，跨年钟声结束后才播放 Auld Lang Syne', t => {
  const { audio, snapshot, media, advance, mediaSources } = start(t);
  audio.enable(true);
  season(true, 'new-years-eve');
  const [element] = media;
  const before = element.src;
  bus.emit('season:midnight', { type: 'quiet' });
  assert.ok(mediaSources[0].connected.gain.value < .001);
  assert.equal(element.paused, false);
  advance(3.1);
  assert.equal(element.paused, true);
  season(true, 'new-years-day');
  bus.emit('season:midnight', { type: 'new-year' });
  assert.equal(snapshot().track, 'Westminster Quarters');
  assert.equal(snapshot().source, 'synth');
  assert.equal(element.src, before);
  advance(21);
  assert.equal(snapshot().source, 'recording');
  assert.equal(snapshot().track, 'Auld Lang Syne');
  assert.equal(snapshot().playing, true);
  element.fire('ended');
  assert.equal(snapshot().track, 'Jingle Bells');
});

test('雪橇铃只在起飞时响，短时间连发共用限频，静音后停止', t => {
  const { audio, sources, ctx } = start(t);
  audio.enable(true);
  season(true);
  const bells = () => sources.filter(source => Math.abs(source.buffer?.duration - .168) < .001).length;
  const baseline = bells();
  const send = type => bus.emit('season:sleigh', { type, amount: 100_000 });
  send('launch');
  assert.equal(bells(), baseline + 1);
  send('land');
  send('launch');
  assert.equal(bells(), baseline + 1);
  ctx.currentTime += 2.5;
  send('launch');
  assert.equal(bells(), baseline + 2);
  audio.setMusic(false);
  send('launch');
  assert.equal(bells(), baseline + 2);
});

test('城市录音服从季节、声音、音乐、播片、场所和页面可见性并续播', t => {
  const { audio, advance, snapshot, document, listeners, gains, reverbs, media, mediaSources } = start(t);
  audio.enable(true);
  advance(.1);
  assert.equal(snapshot().muted, true);
  assert.equal(reverbs.length, 1);
  season(true);
  advance(.1);
  assert.equal(snapshot().muted, false);
  assert.equal(reverbs.length, 2);
  assert.ok(reverbs[0].buffer === reverbs[1].buffer, '两条混响返回共用同一脉冲');
  assert.ok(gains.some(node => Math.abs(node.gain.value - .55 * 10 ** (-6 / 20)) < 1e-9));
  assert.equal(snapshot().playing, true);
  const [element] = media;
  const title = snapshot().track;
  element.currentTime = 17;
  for (const [mute, resume] of [
    [() => audio.setMusic(false), () => audio.setMusic(true)],
    [() => audio.setScreening(true), () => audio.setScreening(false)],
    [() => audio.setPlace('mint'), () => audio.setPlace('map')],
    [() => audio.setPlace('stadium'), () => audio.setPlace('map')],
    [() => { document.hidden = true; listeners.get('visibilitychange')(); },
      () => { document.hidden = false; listeners.get('visibilitychange')(); }],
    [() => audio.enable(false), () => audio.enable(true)],
    [() => season(false), () => season(true)],
  ]) {
    mute();
    assert.equal(snapshot().muted, true);
    assert.equal(snapshot().playing, false);
    assert.equal(element.paused, true);
    assert.equal(snapshot().voices, 0);
    bus.emit('city:events', { raw: [{ kind: 'usdc.transfer' }] });
    resume();
    advance(.1);
    assert.equal(snapshot().muted, false);
    assert.equal(snapshot().playing, true);
    assert.equal(snapshot().track, title);
    assert.equal(element.currentTime, 17);
    assert.equal(snapshot().recentEvents, 0);
  }
  assert.equal(element.history.length, 1);
  assert.equal(mediaSources.length, 1);
});

test('节日颂歌随首次声音解锁开始，树灯钟琴独立限频', t => {
  const { audio, ctx, sources, advance, snapshot } = start(t);
  season(true);
  assert.equal(snapshot().muted, true);
  audio.enable(true);
  advance(.1);
  assert.equal(snapshot().muted, false);
  assert.equal(snapshot().source, 'recording');
  assert.equal(snapshot().playing, true);
  assert.equal(snapshot().voices, 0);
  const before = sources.length;
  for (let i = 0; i < 20; i++) bus.emit('season:tree', { type: 'light', amount: 50_000 });
  assert.equal(sources.length, before + 1);
  ctx.currentTime += .7;
  bus.emit('season:tree', { type: 'light', amount: 1 });
  assert.equal(sources.length, before + 2);
});

test('初始快照和卸载支持懒加载挂接与清理', t => {
  const { media, mediaSources } = fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  const carol = startCarol({ audio, initialState: { enabled: true, phase: 'new-years-day' } });
  const snapshot = window.__debug.carol;
  assert.equal(snapshot().track, 'Auld Lang Syne');
  carol.dispose();
  assert.equal(media[0].src, undefined);
  assert.equal(media[0].paused, true);
  assert.ok(mediaSources[0].disconnect.mock.callCount() > 0);
  media[0].fire('ended');
  assert.equal(media[0].history.length, 1);
  assert.equal(snapshot().muted, true);
  assert.equal(window.__debug.carol, undefined);
  season(true);
  assert.equal(snapshot().voices, 0);
});

test('城市离场回收媒体后，在同一页面重新挂载时从原位置续播', t => {
  const { audio, carol, snapshot, media, mediaSources } = start(t);
  audio.enable(true);
  season(true);
  const title = snapshot().track;
  media[0].currentTime = 23;
  audio.setPlace('mint');
  carol.dispose({ preservePosition: true });
  assert.equal(media[0].src, undefined);
  assert.ok(mediaSources[0].disconnect.mock.callCount() > 0);

  const remounted = startCarol({ audio, initialState: { enabled: true, phase: 'advent' } });
  try {
    assert.equal(media.length, 1);
    audio.setPlace('map');
    assert.equal(window.__debug.carol().track, title);
    assert.equal(window.__debug.carol().playing, true);
    assert.equal(media[1].currentTime, 23);
  } finally {
    remounted.dispose();
  }
});

test('节日颂歌没有开场门控或专用音效', t => {
  const { audio, carol, snapshot, sources } = start(t);
  season(true);
  audio.enable(true);
  const before = sources.length;
  assert.equal(typeof carol.prepareCeremony, 'undefined');
  bus.emit('season:ceremony', { type: 'armed' });
  bus.emit('season:ceremony', { type: 'tick', n: 10 });
  assert.equal(sources.length, before);
  assert.equal(snapshot().muted, false);
});
