import assert from 'node:assert/strict';
import test from 'node:test';
import { bus } from '../src/bus.js';
import { createRoamAudio } from '../src/world/roam/audio.js';

function fixture() {
  const nodes = [], requests = [], destination = {};
  let available = true;
  const parameter = () => ({
    value: 0, targets: [], cancelAndHoldAtTime() {},
    setTargetAtTime(value, time, tau) { this.targets.push([value, time, tau]); },
  });
  function node(kind) {
    const value = {
      kind, gain: parameter(), frequency: parameter(), detune: parameter(), Q: parameter(),
      connections: [], starts: [], stops: [], disconnected: false,
      connect(target) { this.connections.push(target); },
      disconnect() { this.disconnected = true; },
      start(...args) { this.starts.push(args); }, stop(...args) { this.stops.push(args); },
    };
    nodes.push(value);
    return value;
  }
  const context = {
    currentTime: 0, sampleRate: 8000,
    createGain: () => node('gain'), createOscillator: () => node('oscillator'),
    createBiquadFilter: () => node('filter'), createBufferSource: () => node('buffer'),
    createBuffer: (_channels, length) => ({ getChannelData: () => new Float32Array(length) }),
  };
  const audio = createRoamAudio({
    getOutput(unlock) {
      requests.push(unlock);
      return available ? { context, destination } : null;
    },
  });
  return { audio, nodes, requests, destination, context, setAvailable(value) { available = value; } };
}

test('漫游音频等手势才建立，通过共享音效总线输出', t => {
  const { audio, nodes, requests, destination } = fixture();
  t.after(audio.dispose);
  audio.update(1 / 60, { speedKmh: 100, throttle: 1 });
  assert.equal(requests.length, 0);
  assert.equal(nodes.length, 0);
  audio.engage();
  assert.ok(requests.includes(true));
  assert.equal(nodes.filter(node => node.connections.includes(destination)).length, 1);
  assert.ok(audio.snapshot().active);
});

test('降低加速涌动和巡航、Shift 推力的混音增益，保留电机和推进包络', t => {
  const { audio, nodes, context } = fixture();
  t.after(audio.dispose);
  audio.engage();
  audio.update(1 / 60, { speedKmh: 400, throttle: true, boost: 1, accel: .8 });
  const ev = nodes.find(node => node.kind === 'oscillator' && node.frequency.value === 300);
  assert.deepEqual(ev.frequency.targets.at(-1), [2600, 0, .05]);
  assert.equal(audio.snapshot().surge, .8 * .20);
  assert.equal(audio.snapshot().thrust, .8);
  const thrust = nodes.find(node => node.gain.targets.some(([, , tau]) => tau === .045));
  assert.deepEqual(thrust.gain.targets.at(-1), [.8 * .41, 0, .045]);
  const envelope = nodes.find(node => node.gain.targets.some(([, , tau]) => tau === .08 / 3));
  assert.deepEqual(envelope.gain.targets.at(-1), [1, 0, .08 / 3]);
  context.currentTime = 1;
  audio.update(1 / 60, { speedKmh: 100, boost: .20 });
  assert.deepEqual(thrust.gain.targets.at(-1), [.20 * .8 * .41, 1, .045]);
  context.currentTime = 2;
  audio.update(1 / 60, {});
  assert.deepEqual(envelope.gain.targets.at(-1), [0, 2, .6 / 3]);
});

test('翻滚用参考的粉噪扫频，离开漫游时仍断开短音节点', t => {
  const { audio, nodes } = fixture();
  t.after(audio.dispose);
  audio.engage();
  const start = nodes.length;
  audio.roll();
  assert.equal(audio.snapshot().rolls, 1);
  const effect = nodes.slice(start);
  const filter = effect.find(node => node.kind === 'filter');
  const source = effect.find(node => node.kind === 'buffer');
  assert.equal(filter.type, 'bandpass');
  assert.equal(filter.frequency.value, 300);
  assert.deepEqual(filter.frequency.targets.at(-1), [2600, 0, 1.1 / 4]);
  assert.deepEqual(source.stops.at(-1), [1.1 + .12]);
  audio.dispose();
  assert.ok(effect.every(node => node.disconnected));
});

test('发射只打一次，落地和鸣笛释放，静音和退出关闭所有独立声源', t => {
  const { audio, nodes, destination, setAvailable, requests } = fixture();
  t.after(audio.dispose);
  audio.engage();
  const looping = nodes.filter(node => node.starts.length);
  audio.update(1 / 60, { mode: 'ascent', jet: true, lift: 1 });
  audio.update(1 / 60, { mode: 'ascent', jet: true, lift: 1 });
  assert.equal(audio.snapshot().launches, 1);
  audio.update(1 / 60, { mode: 'ascent' });
  audio.update(1 / 60, { mode: 'ascent', jet: true, lift: 1 });
  assert.equal(audio.snapshot().launches, 1);
  assert.equal(audio.snapshot().thrust, 1);
  audio.landing(.5);
  assert.equal(audio.snapshot().landings, 1);
  const impact = nodes.find(node => node.kind === 'oscillator' && node.frequency.value === 110);
  assert.deepEqual(impact.frequency.targets.at(-1), [32, 0, .55 / 5]);
  audio.horn(true);
  assert.equal(audio.snapshot().horn, true);
  const transient = nodes.filter(node => node.starts.length && !looping.includes(node));

  setAvailable(false);
  bus.emit('mute', true);
  audio.update(1 / 60, { throttle: 1, speedKmh: 300 });
  assert.equal(audio.snapshot().active, false);
  assert.equal(audio.snapshot().horn, false);
  assert.ok(transient.every(node => node.disconnected));
  assert.ok(nodes.find(node => node.connections.includes(destination)).gain.targets.at(-1)[0] === 0);

  setAvailable(true);
  audio.update(1 / 60, { throttle: 1 });
  assert.equal(audio.snapshot().active, true);
  audio.stop();
  assert.equal(audio.snapshot().active, false);
  audio.update(1 / 60, { throttle: 1 });
  assert.equal(audio.snapshot().active, true);
  assert.equal(requests.filter(unlock => unlock).length, 1);

  audio.dispose();
  assert.ok(looping.every(node => node.stops.length === 1 && node.disconnected));
  assert.ok(nodes.every(node => node.disconnected));
});

test('穿梭音依次安排蓄力、隧道呼啸和出口冲击，静音取消已排程声源', t => {
  const { audio, nodes, setAvailable } = fixture();
  t.after(audio.dispose);
  audio.warp();
  assert.equal(nodes.length, 0);
  audio.engage();
  const start = nodes.length;
  audio.warp();
  assert.equal(audio.snapshot().warps, 1);
  const effects = nodes.slice(start);
  const sources = effects.filter(node => node.starts.length);
  assert.deepEqual(sources.map(node => node.starts[0][0]), [0, .25, .8]);
  assert.ok(effects.some(node => node.type === 'bandpass'));
  setAvailable(false);
  bus.emit('mute', true);
  assert.ok(effects.every(node => node.disconnected));
  assert.ok(sources.every(source => source.stops.at(-1)[0] === 0));
});
