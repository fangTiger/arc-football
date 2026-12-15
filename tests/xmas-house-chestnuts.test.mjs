import test from 'node:test';
import assert from 'node:assert/strict';

const roast = () => import('../src/season/xmas/house/hearth/chestnuts-state.js');

test('在栗心交叉的两刀才是十字，边缘擦过和重复同向划不算', async () => {
  const { scoreCut } = await roast();
  const one = scoreCut(0, .15, .15, .85, .85);
  assert.equal(one, 1);
  assert.equal(scoreCut(one, .9, .9, .2, .2), 1);
  assert.equal(scoreCut(one, .2, .3, .3, .2), 1);
  assert.equal(scoreCut(one, .05, .45, .45, .05), 1);
  assert.equal(scoreCut(one, .15, .85, .85, .15), 3);
});

test('生、爆、金黄和焦的边界固定；每次错过颠锅只影响对应的两颗', async () => {
  const { roastResults, tossAt } = await roast();
  const cuts = [0, 1, 2, 3, 3, 3];
  assert.ok(roastResults(cuts, 2, 0).every(r => r === 'raw'));
  assert.deepEqual(roastResults(cuts, 4, 0), ['burst','burst','burst','raw','raw','raw']);
  assert.equal(tossAt(4), 0);
  const first = tossAt(10), second = tossAt(21), third = tossAt(32);
  assert.equal(first | second | third, 7);
  const full = Array(6).fill(3);
  assert.ok(roastResults(full, 40, 7).every(r => r === 'raw'));
  assert.ok(roastResults(full, 46, 7).every(r => r === 'golden'));
  assert.ok(roastResults(full, 55, 7).every(r => r === 'burnt'));
  assert.deepEqual(roastResults(full, 46, first | third), ['golden','golden','burnt','burnt','golden','golden']);
});

test('首锅高亮练习只计锅数，之后只保留本机最高金黄数', async () => {
  const { recordBatch, practiceBatch } = await roast();
  const fresh = { batches: 0, bestGolden: 0 };
  assert.ok(practiceBatch(fresh));
  const trained = recordBatch(fresh, Array(6).fill('golden'));
  assert.deepEqual(trained, { batches: 1, bestGolden: 0 });
  assert.ok(!practiceBatch(trained));
  const scored = recordBatch(trained, ['burst','raw','burnt','golden','golden','golden']);
  assert.deepEqual(recordBatch(scored, Array(6).fill('raw')), { batches: 3, bestGolden: 3 });
});

test('故事书逐页中英文配对，首尾和省略处可辨，驯鹿不点名', async () => {
  const { poem } = await import('../src/season/xmas/house/data/poem.js');
  assert.match(poem[0].en, /Twas the night before Christmas/i);
  assert.match(poem.at(-1).zh, /晚安/);
  assert.ok(poem.some(p => p.en.includes('…')));
  for (const page of poem) {
    assert.doesNotMatch(page.en, /Dasher|Dancer|Prancer|Vixen|Comet|Cupid|Dunder|Blixem|Rudolph/i);
    assert.equal(page.en.split('\n').length, page.zh.split('\n').length);
    assert.ok(page.art && page.zh.length > 10);
  }
});

test('画稿熟度与烤锅金黄和焦黑的真实时机一致', async () => {
  const { goldenAt,burntAt,maxHeat } = await roast();
  const { roastInkHeat } = await import('../src/season/xmas/house/hearth/chestnut-art.js');
  assert.equal(roastInkHeat(0),0);
  assert.ok(roastInkHeat(goldenAt-.01)<4);
  assert.equal(roastInkHeat(goldenAt),4);
  assert.ok(roastInkHeat(burntAt-.01)<7);
  assert.equal(roastInkHeat(burntAt),7);
  assert.equal(roastInkHeat(maxHeat),9);
});
