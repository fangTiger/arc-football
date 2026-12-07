import test from 'node:test';
import assert from 'node:assert/strict';
import * as chart from '../src/minigames/beat/chart.js';
import { BAR, chordAt, layersAt, midiToHz } from '../src/minigames/beat/music.js';

test('Am–F–C–G 每小节换和弦，四小节后完整循环', () => {
  assert.deepEqual([0, BAR - .001, BAR, 2 * BAR, 3 * BAR, 4 * BAR - .001, 4 * BAR, 5 * BAR].map(time => chordAt(time).name),
    ['Am', 'Am', 'F', 'C', 'G', 'G', 'Am', 'F']);
  assert.equal(chordAt(29 * BAR).name, 'F');
  assert.equal(chordAt(39 * BAR).name, 'G');
});

test('段落声部在小节边界变化，铺垫从四分到三十二分，尾奏逐层淡出', () => {
  const chartData = chart.buildChart(Array.from({ length: 600 }, (_, at) => ({ at, amount: 5 })));
  const [intro, verse, build, drop, outro] = [
    ...chartData.sections.slice(0, 4), chartData.sections.at(-1),
  ];
  assert.equal(layersAt(verse.start - .001, chartData.sections).section, 'intro');
  assert.equal(layersAt(intro.start, chartData.sections).cutoff, 800);
  assert.equal(layersAt(verse.start, chartData.sections).bass, 1);
  assert.deepEqual([0, 1, 2, 2.75, 3].map(bar =>
    layersAt(build.start + bar * BAR + .001, chartData.sections).roll), [8, 8, 4, 2, 1]);
  assert.ok(layersAt(drop.start, chartData.sections).arp);
  assert.ok(layersAt(outro.start, chartData.sections).bass > layersAt(outro.end - .01, chartData.sections).bass);
  assert.equal(midiToHz(69), 440);
});

test('中央轨在小节线上触发重音和新和弦根音，下一章延用小节时钟和音频节点', async t => {
  const { createBeatAudio } = await import('../src/minigames/beat/audio.js');
  const previous = globalThis.AudioContext;
  const gains = [];
  const stoppedEarly = [];
  const notes = [], stops = [], starts = [], filters = [];
  const clock = {
    currentTime: 8.75,
    state: 'suspended',
    sampleRate: 1,
    destination: {},
    close: async () => {},
    createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
    createBufferSource() { return this.createOscillator(); },
    createOscillator() {
      return {
        connect() {}, disconnect() {}, start(at) { starts.push([at, this.type]); }, stop: at => at === undefined ? stoppedEarly.push(at) : stops.push(at),
        frequency: {
          setValueAtTime: value => notes.push(value),
          exponentialRampToValueAtTime() {},
        },
      };
    },
    createBiquadFilter() {
      const node = { connect() {}, disconnect() {}, frequency: {}, Q: {} };
      filters.push(node);
      return node;
    },
    createGain() {
      const events = [];
      gains.push(events);
      return {
        connect() {}, disconnect() {},
        gain: {
          cancelScheduledValues: at => events.push(['cancel', at]),
          setValueAtTime: (value, at) => events.push(['set', value, at]),
          linearRampToValueAtTime: (value, at) => events.push(['ramp', value, at]),
          exponentialRampToValueAtTime: (value, at) => events.push(['peak', value, at]),
          setTargetAtTime: (value, at, tau) => events.push(['target', value, at, tau]),
        },
      };
    },
  };
  globalThis.AudioContext = function () { return clock; };
  t.after(() => { globalThis.AudioContext = previous; });
  const signal = new AbortController().signal;
  const audio = createBeatAudio({ signal, muted: () => false, onMute: () => {} });
  t.after(() => audio.dispose());

  const startAt = 2.5;
  const end = startAt + chart.LEAD_IN + 3 * BAR;
  const first = chart.buildChart([{ at: 0, amount: 5 }]);
  audio.start(startAt, first);
  const centerAt = startAt + chart.LEAD_IN + BAR;
  clock.currentTime = centerAt - .06;
  audio.hit({ id: 0, lane: 2, t: chart.LEAD_IN + BAR, hold: 0, pitch: null }, centerAt);
  assert.deepEqual(notes, [118, midiToHz(53 - 24)]);
  assert.deepEqual(starts, [[centerAt, 'sine'], [centerAt, 'triangle']]);
  assert.deepEqual(gains.slice(-2).map(events => events[1].slice(0, 2)), [['peak', .3], ['peak', .13]]);
  const second = chart.buildChart([{ at: 0, amount: 5 }], { chapter: 2 });
  audio.extend(second);
  clock.currentTime = startAt + first.end - .055;
  clock.state = 'running';
  await new Promise(resolve => setTimeout(resolve, 50));
  const mid = audio.stats();
  assert.ok(mid.lastScheduledTime >= second.start);
  assert.ok(mid.liveNodes > 3);
  assert.equal(stoppedEarly.length, 0);
  clock.state = 'suspended';
  clock.currentTime = end;

  const beforeHold = stops.length;
  audio.hit({ id: 1, lane: 0, t: chart.LEAD_IN, hold: BAR, pitch: 76 }, startAt + chart.LEAD_IN);
  assert.equal(notes.at(-1), midiToHz(76));
  assert.deepEqual(starts.slice(-2), [[end, 'triangle'], [end, 'square']]);
  assert.equal(stops.length, beforeHold);
  audio.release(1);
  assert.deepEqual(stops.slice(beforeHold), [end + .03, end + .03]);
  assert.deepEqual(gains.at(-1).at(-1), ['target', .0001, end, .006]);
  const earlyAt = end + .08;
  const tap = { id: 2, lane: 1, t: earlyAt - startAt, hold: 0, pitch: 72 };
  audio.hit(tap, earlyAt);
  assert.deepEqual(starts.slice(-2), [[earlyAt, 'triangle'], [earlyAt, 'square']]);
  assert.deepEqual(stops.slice(-2), [earlyAt + .18, earlyAt + .18]);
  assert.deepEqual(filters.slice(-2).map(node => [node.type, node.frequency.value]), [
    ['lowpass', 1800], ['lowpass', 1800],
  ]);
  assert.deepEqual(gains.slice(-2).map(events => events[1]), [
    ['peak', .12, earlyAt + .004], ['peak', .01, earlyAt + .004],
  ]);

  audio.hit({ ...tap, id: 3, hold: BAR }, earlyAt);
  assert.deepEqual(starts.slice(-2), [[earlyAt, 'triangle'], [earlyAt, 'square']]);
  audio.release(3);
  assert.deepEqual(stops.slice(-2), [end, end]);
  await audio.dispose();
  assert.equal(audio.stats().liveNodes, 0);
});
