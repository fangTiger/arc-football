import test from 'node:test';
import assert from 'node:assert/strict';
import * as house from '../src/season/xmas/house/state.js';
import { cleanHouse, saveHouse, readHouse } from '../src/season/xmas/house/save.js';
import { createSeasonStorage } from '../src/season/storage.js';

const eve = new Date(2026, 11, 24, 18);
const late = new Date(2026, 11, 24, 23, 59, 50);
const dawn = new Date(2026, 11, 25, 7);

test('平安夜清单从十八时开始，跨午夜只剩就寝，重新进屋直接看清晨', () => {
  const s = cleanHouse();
  const tasks = (d, midnight) => house.checklist(s, d, midnight).map(row => row.id);
  assert.ok(tasks(new Date(+eve - 1)).includes('craft'));
  assert.deepEqual(tasks(eve), ['stockings', 'treats', 'story', 'bank', 'bed']);
  assert.deepEqual(tasks(dawn, true), ['bed']);
  assert.deepEqual(tasks(dawn), ['reply', 'unpack', 'gifts', 'hunt', 'crackers']);
  assert.ok(house.morningReady(new Date(2027, 0, 5)));
  assert.ok(!house.morningReady(new Date(2027, 0, 7)));
});

test('调试午夜从指定时刻走时，只在屋内越界时响铃，早晨直接跳时不误触', () => {
  const tick = house.houseClock();
  assert.equal(+tick(late, 100), +late);
  const before = tick(late, 10099), after = tick(late, 10100);
  assert.ok(!house.morningReady(before) && house.morningReady(after));
  assert.ok(house.crossedMidnight(before, after));
  assert.ok(!house.crossedMidnight(after, tick(late, 11000)));
  assert.equal(+tick(dawn, 12000), +dawn);
  assert.ok(!house.crossedMidnight(late, dawn));
});

test('送信前可改，送出后刷新和旧标签页都不能改写，回信仅原样引用愿望', async () => {
  const { editLetter, sendLetter, reply } = await import('../src/season/xmas/house/hearth/letter-state.js');
  const store = createSeasonStorage({ storage: () => null });
  const s = cleanHouse(), stale = cleanHouse();
  assert.ok(editLetter(s, { wishes: ['初稿'] }));
  assert.ok(editLetter(s, { wishes: ['雪 <b> & 家人', 'book'], year: '秘密', sign: '小乐', others: '团聚' }));
  assert.ok(sendLetter(s, eve));
  assert.ok(!editLetter(s, { wishes: ['不允许'] }) && !sendLetter(s, late));
  saveHouse(store, eve, s);
  saveHouse(store, late, stale);
  const restored = readHouse(store, dawn);
  assert.equal(restored.letter.sentAt, +eve);
  for (const locale of ['en', 'zh']) {
    const text = reply(restored, locale);
    assert.ok(text.includes('雪 <b> & 家人') && text.includes('团聚') && !text.includes('秘密'));
  }
});

test('没有信、只有草稿、没留点心时的善意短卡与字数裁剪', async () => {
  const { editLetter, reply } = await import('../src/season/xmas/house/hearth/letter-state.js');
  const s = cleanHouse();
  assert.match(reply(s, 'en'), /everyone in this house/);
  editLetter(s, { year: '书'.repeat(90), wishes: Array(5).fill('花'.repeat(50)), sign: 'S'.repeat(90), others: '雪'.repeat(400) });
  const { letter } = cleanHouse(s);
  assert.equal(letter.year.length, 80);
  assert.equal(letter.wishes.length, 3);
  assert.equal(letter.wishes[0].length, 40);
  assert.ok([letter.year,...letter.wishes,letter.sign,letter.others].join('').length <= 400);
  assert.doesNotMatch(reply(s, 'zh'), /花|雪/);
});
