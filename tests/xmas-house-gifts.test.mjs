import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORES } from '../src/season/xmas/audio/scores.js';

const gifts = () => import('../src/season/xmas/house/gifts-state.js');
const day = (d, h = 0) => new Date(2026, 11, d, h);
const empty = () => ({ bedAt: +day(15), morning: { presents: [] }, keepsakes: {}, stockings: [] });

test('礼物只在清晨后各拆一次，标签轮用长袜名字，年份球需要挂上', async () => {
  const { giftTag, openGift, hangYear, showPaper } = await gifts();
  const s = empty();
  assert.equal(giftTag(s, 0, 'en'), 'For you');
  s.stockings.push({ name: '小星' }, { name: 'Jun' });
  assert.equal(giftTag(s, 2, 'zh'), '给小星');
  assert.equal(giftTag(s, 1, 'en'), 'For Jun');
  assert.ok(!openGift(s, 3, day(15)));
  assert.ok(!hangYear(s, day(25)) && !showPaper(s, day(25)));
  for (const id of [1, 0, 2]) {
    assert.ok(openGift(s, id, day(15)));
    assert.ok(!openGift(s, id, day(26)));
  }
  assert.ok(s.keepsakes.globe && s.keepsakes.musicBox);
  assert.ok(hangYear(s, day(25, 8)) && !hangYear(s, day(26)));
  assert.equal(s.morning.yearAt, +day(25, 8));
  assert.ok(showPaper(s, day(15)) && showPaper(s, day(26)));
});

test('酸黄瓜在整个节日季位置相同，靠近时铃声更亮，找到只记一次', async () => {
  const { pickleSpot, warmth, findPickle } = await gifts();
  const s = empty();
  assert.ok(!findPickle({ ...s, bedAt: 0 }, day(15)));
  const spots = new Set();
  for (let d = 15; d <= 37; d++) {
    const spot = pickleSpot(day(d));
    assert.deepEqual(spot, pickleSpot(day(d, 23)));
    spots.add(spot.join(','));
  }
  assert.equal(spots.size, 1);
  assert.ok(warmth(0) > warmth(.25) && warmth(.25) > warmth(.7));
  assert.ok(findPickle(s, day(15)) && !findPickle(s, day(26)));
  assert.equal(s.morning.pickleAt, +day(15));
  assert.equal(s.morning.presents.length, 0);
});

test('五个音筒节拍与原谱一致，跨过半圈边界角度连续，快绕快放、松手停下', async () => {
  const { cylinders, createMovement, angleDelta } = await gifts();
  assert.deepEqual(cylinders, ['tannenbaum','deckTheHalls','silentNight','weWishYou','hollyAndIvy']);
  assert.ok(Math.abs(angleDelta(Math.PI - .01, -Math.PI + .01) - .02) < .00001);
  for (const id of cylinders) {
    const quick = createMovement(id), slow = createMovement(id), pitches = [];
    for (let i = 0; i < 60; i++) {
      quick.turn(.26, .02);
      slow.turn(.04, .02);
      quick.advance(.02, pitch => pitches.push(pitch));
      slow.advance(.02, () => {});
    }
    assert.ok(quick.speed > slow.speed && pitches.length >= 3);
    assert.deepEqual(pitches, SCORES[id].bars.flatMap(bar => bar.notes).map(([p]) => p).slice(0, pitches.length));
    for (let i = 0; i < 150; i++) quick.advance(.1, () => {});
    assert.equal(quick.speed, 0);
  }
});

test('八音盒跟随音乐开关，寻物铃和撕纸走小屋音效通道', async () => {
  const { createHouseAudio } = await import('../src/season/xmas/house/audio.js');
  let music = false, played = 0;
  const node = { connect() {}, disconnect() {} };
  const context = {
    state: 'running', currentTime: 1, sampleRate: 22050,
    createBuffer: (_, size) => ({ getChannelData: () => new Float32Array(size) }),
    createBufferSource: () => ({ ...node, playbackRate: {}, start() { played++; }, stop() {} }),
    createGain: () => ({ ...node, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }),
  };
  const audio = createHouseAudio({ citySfxOutput: () => ({ context, destination: node }), state: () => ({ music }) });
  audio.play('cylinder', 65);
  assert.equal(played, 0);
  music = true;
  audio.play('cylinder', 65);
  assert.equal(played, 1);
  audio.play('seek', .9);
  assert.equal(played, 2);
  audio.play('tear');
  assert.ok(played > 2);
  audio.dispose();
});

test('摇动雪景球会卷起积雪，雪片留在玻璃内，最终落回底部', async () => {
  const { createSnow } = await import('../src/season/xmas/house/keepsakes.js');
  const snow = createSnow();
  assert.equal(snow.flakes.length, 300);
  snow.shake(46);
  for (let i = 0; i < 100; i++) {
    snow.advance(.016);
    assert.ok(snow.flakes.every(f => Math.hypot(f.x-256,f.y-227,f.z) < 200));
  }
  assert.ok(snow.flakes.some(f => f.y < 180));
  for (let i = 0; i < 800; i++) snow.advance(.016);
  assert.ok(snow.flakes.every(f => f.y === f.floor));
});
