import assert from 'node:assert/strict';
import test from 'node:test';

import { createCarolScheduler } from '../src/season/xmas/audio/scheduler.js';

function fixture() {
  const notes = [];
  const scheduler = createCarolScheduler({ play: note => notes.push(note) });
  scheduler.start(0);
  const lead = () => notes.filter(note => note.role === 'lead');
  const run = (from, to) => {
    for (let time = from; time < to; time += .02) scheduler.advance(time);
  };
  return { scheduler, notes, lead, run };
}

test('两拍安静后使用幽灵音，伴奏持续按原速度演奏', () => {
  const { notes, lead, run } = fixture();
  run(0, 1.35);
  assert.equal(lead().length, 0);
  assert.ok(notes.filter(note => note.role === 'bass').length >= 2);
  run(1.35, 1.8);
  assert.equal(lead().length, 1);
  assert.ok(lead()[0].volume < .025);
});

test('同格密集事件发一个主音和一个高八度装饰音，复合事件优先', () => {
  const { scheduler, notes, lead, run } = fixture();
  run(0, .12);
  scheduler.ingest({
    raw: [
      { hash: '一', kind: 'usdc.transfer' },
      { hash: '二', kind: 'usdc.transfer' },
      { hash: '三', kind: 'usdc.transfer' },
      { hash: '旧', kind: 'usdc.transfer', animate: false },
    ],
    compound: [
      { hash: '一', kind: 'whale' },
      { hash: '三', kind: 'supply.reason' },
    ],
  }, .12);
  run(.12, .65);
  const ornaments = notes.filter(note => note.role === 'ornament');
  assert.equal(lead().length, 1);
  assert.equal(lead()[0].instrument, 'churchBell');
  assert.ok(lead()[0].volume > .025);
  assert.equal(ornaments.length, 1);
  assert.equal(ornaments[0].pitch, lead()[0].pitch + 12);
  assert.equal(scheduler.snapshot().recentEvents, 3);
});

test('可用格点采用实时事件，停播和主线程长暂停都清除旧触发', () => {
  const { scheduler, lead, run } = fixture();
  const batch = { compound: [{ kind: 'bridge' }] };
  scheduler.ingest(batch, .1);
  scheduler.stop();
  scheduler.ingest(batch, .2);
  scheduler.start(1);
  run(1, 1.4);
  assert.equal(lead().length, 0);
  scheduler.ingest(batch, 1.4);
  run(1.4, 1.8);
  assert.equal(lead()[0].instrument, 'harp');
  scheduler.ingest(batch, 1.85);
  scheduler.advance(50);
  assert.equal(lead().length, 1);
  assert.equal(scheduler.snapshot().recentEvents, 0);
});

test('依阶段更换歌单，经典模式无事件也会按谱发声并自动换曲', () => {
  const { scheduler, lead, run } = fixture();
  scheduler.setPhase('boxing-day', 0);
  assert.equal(scheduler.snapshot().track, 'Good King Wenceslas');
  scheduler.setMode('classic', 0);
  run(0, .5);
  assert.ok(lead().some(note => note.volume > .025));
  run(.5, 52);
  assert.notEqual(scheduler.snapshot().track, 'Good King Wenceslas');
});
