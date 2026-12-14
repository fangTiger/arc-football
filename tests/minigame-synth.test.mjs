import assert from 'node:assert/strict';
import test from 'node:test';

const load = () => import('../src/minigames/shared/synth.js');

function mockAudio(t, initiallyMuted = false) {
  const original = globalThis.AudioContext;
  t.after(() => { globalThis.AudioContext = original; });
  const state = { created: 0, suspended: 0, closed: 0, unsubscribed: 0, compressors: 0, sources: [] };
  const parameter = () => ({
    setValueAtTime(value) { this.value = value; },
    exponentialRampToValueAtTime() {},
  });
  const node = () => ({ connect() {}, disconnect() {} });
  function source() {
    return {
      ...node(), frequency: parameter(), playbackRate: parameter(),
      start(at) { this.startedAt = at; state.sources.push(this); },
      stop(at) { this.stoppedAt = at; },
    };
  }
  globalThis.AudioContext = class {
    constructor() { state.audio = this; state.created++; }
    state = 'suspended';
    currentTime = 0;
    sampleRate = 100;
    createGain() { return { ...node(), gain: parameter() }; }
    createOscillator() { return source(); }
    createBufferSource() { return source(); }
    createBuffer(_, length) { return { getChannelData: () => new Float32Array(length) }; }
    createDynamicsCompressor() { state.compressors++; return node(); }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; state.suspended++; }
    async close() { this.state = 'closed'; state.closed++; }
  };
  const controller = new AbortController();
  const ctx = {
    muted: () => initiallyMuted,
    onMute(callback) {
      state.setHostMute = callback;
      return () => { state.unsubscribed++; };
    },
  };
  t.after(() => controller.abort());
  return { state, ctx, controller };
}

test('首次唤醒才建音频，同音色限频并支持变调', async t => {
  const { state, ctx, controller } = mockAudio(t);
  const { createSynth } = await load();
  const synth = createSynth(ctx, controller.signal);
  synth.play('shoot');
  assert.equal(state.created, 0);
  synth.wake();
  assert.equal(state.compressors, 1);
  for (let i = 0; i < 400; i++) synth.play('shoot', { pitch: 2, volume: .5 });
  assert.equal(state.sources.length, 1);
  assert.equal(state.sources[0].type, 'square');
  assert.ok(state.sources[0].frequency.value > 500);
  state.sources[0].onended();
  state.audio.currentTime = .039;
  synth.play('shoot');
  assert.equal(state.sources.length, 1, '已结束的音源仍受最小间隔限制');
  state.audio.currentTime = .041;
  synth.play('shoot');
  assert.equal(state.sources.length, 2);
  state.audio.currentTime = .085;
  synth.play('shoot');
  assert.equal(state.sources.length, 2, '同音色仍有一个音源在播放');
});

const cues = ['shoot', 'hit', 'pop', 'coin', 'power', 'hurt', 'boom', 'whale', 'clash', 'dash', 'gameover', 'newbest'];

test('所有内置音色均可播放，总并发至多 24 个音源', async t => {
  const { state, ctx, controller } = mockAudio(t);
  const { createSynth } = await load();
  const synth = createSynth(ctx, controller.signal);
  synth.wake();
  for (const cue of cues) {
    const before = state.sources.length;
    synth.play(cue);
    const sources = state.sources.slice(before);
    assert.ok(sources.length > 0, '缺少音色 ' + cue);
    for (const source of sources) source.onended();
  }
  state.sources.length = 0;
  state.audio.currentTime = 2;
  for (let i = 0; i < 10; i++) {
    for (const cue of cues) synth.play(cue);
    state.audio.currentTime += .25;
  }
  assert.equal(state.sources.length, 24);
  const spark = state.sources.find(source => source.type === 'square' && source.frequency.value === 1860);
  assert.ok(spark);
  assert.equal(state.sources.filter(source => source.type === 'square' && source.frequency.value === 1860).length, 1);
  for (const source of state.sources.slice(0, 3)) source.onended();
  synth.play('clash');
  assert.equal(state.sources.length, 26, '释放容量后可以再次调度整组音符');
});

test('静音时停止音源，退出关闭上下文并取消订阅', async t => {
  const { state, ctx, controller } = mockAudio(t, true);
  const { createSynth } = await load();
  const synth = createSynth(ctx, controller.signal);
  synth.wake();
  assert.equal(state.created, 0);
  state.setHostMute(false);
  synth.wake();
  synth.play('coin');
  assert.ok(state.sources.length > 0);
  const count = state.sources.length;
  state.setHostMute(true);
  assert.equal(state.suspended, 1);
  assert.ok(state.sources.every(source => source.stoppedAt === undefined));
  synth.play('hit');
  assert.equal(state.sources.length, count);
  synth.setMuted(false);
  synth.play('hit');
  assert.ok(state.sources.length > count);
  controller.abort();
  synth.dispose();
  synth.wake();
  synth.play('coin');
  assert.equal(state.closed, 1);
  assert.equal(state.unsubscribed, 1);
  assert.equal(state.created, 1);
});

test('信号已中止时既不订阅也不建音频', async t => {
  const { state, ctx, controller } = mockAudio(t);
  const { createSynth } = await load();
  controller.abort();
  const synth = createSynth(ctx, controller.signal);
  synth.wake();
  assert.equal(state.created, 0);
  assert.equal(state.setHostMute, undefined);
});

test('邮差连续捡信音高递增，烧信、漂移、释放、翻车、击翻、吸信与加速有声音', async t => {
  const { createSorterAudio } = await import('../src/minigames/sorter/audio.js');
  const { state, ctx, controller } = mockAudio(t);
  const audio = createSorterAudio(ctx, controller.signal);
  audio.wake();
  function hear(e) {
    const before = state.sources.length;
    audio.event(e);
    const notes = state.sources.slice(before);
    assert.ok(notes.length, e.type);
    for (const source of notes) source.onended();
    state.audio.currentTime += .2;
    return notes[0].frequency.value;
  }
  const pickup = { type: 'pickup', id: 0, count: 1 };
  const first = hear(pickup);
  audio.update({ tick: 12, player: { boosting: false } });
  assert.ok(hear(pickup) > first);
  audio.update({ tick: 90, player: { boosting: false } });
  assert.equal(hear(pickup), first);
  for (const type of ['boostStart', 'burn', 'driftTier', 'driftRelease', 'vacuum']) {
    hear({ type, id: 0, tier: 3, count: 40, multiplier: 3 });
  }
  hear({ type: 'crash', by: 0, victim: 1 });
  hear({ type: 'crash', by: 1, victim: 0 });
  state.setHostMute(true);
  const before = state.sources.length;
  audio.event({ type: 'burn', id: 0 });
  assert.equal(state.sources.length, before);
});
