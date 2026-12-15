import assert from 'node:assert/strict';
import test from 'node:test';
import { bus } from '../src/bus.js';
import { createAudio } from '../src/audio/sound.js';

import { startCarol } from '../src/season/xmas/audio/index.js';
import { createCarolSynth } from '../src/season/xmas/audio/synth.js';

function fixture(t) {
  const noop = () => {};
  const sources = [], gains = [], reverbs = [], listeners = new Map();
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
    window: { AudioContext: function () { return ctx; } }, document,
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
  return { ctx, node, sources, gains, reverbs, advance, document, listeners };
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

const season = enabled => bus.emit('season:state', { enabled, phase: 'advent' });

test('雪橇铃只在起飞时响，短时间连发共用限频，静音后停止', t => {
  const { audio, carol, sources, ctx } = start(t);
  audio.enable(true);
  season(true);
  carol.prepareCeremony('full');
  bus.emit('season:ceremony', { type: 'armed' });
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

test('城市音乐服从季节、声音、音乐、播片、场所和页面可见性', t => {
  const { audio, advance, snapshot, document, listeners, gains, reverbs } = start(t);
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
  for (const [mute, resume] of [
    [() => audio.setMusic(false), () => audio.setMusic(true)],
    [() => audio.setScreening(true), () => audio.setScreening(false)],
    [() => audio.setPlace('mint'), () => audio.setPlace('map')],
    [() => { document.hidden = true; listeners.get('visibilitychange')(); },
      () => { document.hidden = false; listeners.get('visibilitychange')(); }],
    [() => audio.enable(false), () => audio.enable(true)],
    [() => season(false), () => season(true)],
  ]) {
    mute();
    assert.equal(snapshot().muted, true);
    assert.equal(snapshot().voices, 0);
    bus.emit('city:events', { raw: [{ kind: 'usdc.transfer' }] });
    resume();
    advance(.1);
    assert.equal(snapshot().muted, false);
    assert.equal(snapshot().recentEvents, 0);
  }
});

test('点灯开场随倒数上行，跳过立即进入鸟瞰背景乐，树灯限频', t => {
  const { audio, ctx, sources, advance, snapshot } = start(t);
  season(true);
  bus.emit('season:ceremony', { type: 'armed' });
  assert.equal(snapshot().muted, true);
  audio.enable(true);
  const firstCount = sources.length;
  assert.ok(firstCount > 8);
  advance(.1);
  bus.emit('season:ceremony', { type: 'tick', n: 10 });
  const low = sources.at(-1).buffer;
  bus.emit('season:ceremony', { type: 'tick', n: 1 });
  const high = sources.at(-1).buffer;
  assert.ok(low && high && low !== high);
  bus.emit('season:ceremony', { type: 'lit' });
  assert.equal(sources.at(-1).type, 'sawtooth');
  assert.equal(snapshot().track, 'O Tannenbaum');
  bus.emit('season:ceremony', { type: 'skip' });
  advance(.1);
  const before = sources.length;
  for (let i = 0; i < 20; i++) bus.emit('season:tree', { type: 'light', amount: 50_000 });
  assert.equal(sources.length, before + 1);
  ctx.currentTime += .7;
  bus.emit('season:tree', { type: 'light', amount: 1 });
  assert.equal(sources.length, before + 2);
});

test('初始快照和卸载支持懒加载挂接与清理', t => {
  fixture(t);
  const audio = createAudio({ place: 'map' });
  audio.enable(true);
  const carol = startCarol({ audio, initialState: { enabled: true, phase: 'boxing-day' } });
  const snapshot = window.__debug.carol;
  assert.equal(snapshot().track, 'Good King Wenceslas');
  carol.dispose();
  assert.equal(snapshot().muted, true);
  assert.equal(window.__debug.carol, undefined);
  season(true);
  assert.equal(snapshot().voices, 0);
});

test('开场准备阶段只有原有环境声，结束和跳过都会立即回到背景乐', t => {
  const { audio, carol, advance, snapshot, sources, reverbs } = start(t);
  season(true);
  assert.equal(typeof carol.prepareCeremony, 'function');
  carol.prepareCeremony();
  audio.enable(true);
  const before = sources.length;
  advance(1.4);
  assert.equal(snapshot().muted, true);
  assert.equal(sources.length, before);
  bus.emit('season:ceremony', { type: 'armed' });
  assert.ok(sources.length > before);
  const preludeReverb = reverbs.at(-1);
  bus.emit('season:ceremony', { type: 'skip' });
  assert.equal(preludeReverb.disconnect.mock.callCount(), 1);
  assert.equal(snapshot().muted, false);

  carol.prepareCeremony();
  bus.emit('season:ceremony', { type: 'lit' });
  assert.equal(sources.at(-1).type, 'sawtooth');
  bus.emit('season:ceremony', { type: 'done' });
  advance(.1);
  assert.equal(snapshot().muted, false);
  assert.ok(snapshot().voices > 0);
});
