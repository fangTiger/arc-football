import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorterCopy } from '../src/minigames/sorter/copy.js';

test('实时信的信封标签和边缘箭头都标出币种', () => {
  for (const [lang, tag, arrow] of [['zh', '实时 · GBP', '实时 GBP'], ['en', 'Live · GBP', 'Live GBP']]) {
    const copy = sorterCopy(lang);
    assert.equal(copy.liveLabel('GBP'), tag);
    assert.equal(copy.liveLabel('GBP', true), arrow);
  }
});

test('结算时间范围只重复跨日的日期（中英）', () => {
  const sinceMs = new Date(2026, 11, 7, 10, 5, 12).getTime();
  const sameDay = new Date(2026, 11, 7, 10, 15, 0).getTime();
  const nextDay = new Date(2026, 11, 8, 10, 15, 0).getTime();
  for (const [lang, same, next] of [
    ['zh', '信件时间范围 12月7日 10:05:12 至 10:15:00', '信件时间范围 12月7日 10:05:12 至 12月8日 10:15:00'],
    ['en', 'Letter timestamps 7 Dec 10:05:12 to 10:15:00', 'Letter timestamps 7 Dec 10:05:12 to 8 Dec 10:15:00'],
  ]) {
    const range = untilMs => sorterCopy(lang).data({ real: 1, sinceMs, untilMs }, untilMs)[1];
    assert.equal(range(sameDay), same);
    assert.equal(range(nextDay), next);
  }
});

test('中英文使用新游戏名、驾驶说明和投递目标', () => {
  for (const [lang, name, pickup, destination, next] of [
    ['zh', '极速邮差', '去捡信', '去 EUR 邮筒', '再捡 2 封到 ×3'],
    ['en', 'Mail Rush', 'Pick up mail', 'Head to the EUR mailbox', '2 more letters for ×3'],
  ]) {
    const copy = sorterCopy(lang);
    assert.equal(copy.name, name);
    assert.match(copy.controls, /WASD/);
    assert.match(copy.controls, lang === 'zh' ? /空格冲刺/ : /Space to dash/);
    assert.equal(copy.pickup, pickup);
    assert.equal(copy.destination('EUR'), destination);
    assert.equal(copy.next(2, 3), next);
    assert.match(copy.controls, /Esc/);
  }
});

test('每个连送档只报本次得分，收班冲刺标明投递倍率', () => {
  for (const [lang, labels] of [['zh', ['三连送！', '六连送！', '十连送！']], ['en', ['Triple delivery!', 'Six in one!', 'Ten in one!']]]) {
    const copy = sorterCopy(lang);
    for (const [i, count] of [3, 7, 12].entries()) {
      assert.equal(copy.delivery({ count, score: 180 }), labels[i] + ' +180');
    }
    assert.match(copy.bellRush, /×1\.5/);
  }
});

test('五个对手、决赛与警示用玩家选定的语言显示', () => {
  const keys = ['grinder', 'hunter', 'camper', 'racer', 'uncle'];
  for (const [lang, names, final, warning] of [
    ['zh', ['卷王', '截胡王', '老油条', '飙车仔', '佛系大叔'], '第 5 班 · 决赛 1v1', '截胡王盯上你了'],
    ['en', ['Grinder', 'Interceptor', 'Old Fox', 'Speed Kid', 'Chill Uncle'], 'Shift 5 · Final 1v1', 'Interceptor is after you!'],
  ]) {
    const copy = sorterCopy(lang);
    assert.deepEqual(keys.map(key => copy.courierName(key)), names);
    assert.equal(copy.shift(5), final);
    assert.equal(copy.targeted('hunter'), warning);
    assert.ok(copy.perks.tonnage);
    assert.equal(copy.eliminated('uncle').includes(names.at(-1)), true);
  }
});

test('结算复盘对应实际成因，同分淘汰也有解释', () => {
  const params = { place: 4, nemesis: 'hunter', stolen: 3, revenges: 2, biggest: 7 };
  for (const lang of ['zh', 'en']) {
    const copy = sorterCopy(lang);
    const keys = ['chainLegend', 'postalKing', 'revenge', 'scatter', 'biggest', 'empty'];
    const lines = keys.map(key => copy.recap({ key, params }));
    assert.equal(new Set(lines).size, keys.length);
    assert.ok(lines.every(line => line && !line.includes('undefined')));
    assert.ok(lines[3].includes(copy.courierName('hunter')));
    assert.match(copy.nearMiss(3, 35), /3.*35|35.*3/);
    assert.match(copy.nearMiss(1, 0), /同分|tie/i);
    assert.equal(copy.place(1), lang === 'zh' ? '第 1 名' : '1st');
  }
});

test('重复时按开局样本数量说明真实回放，实时新增不改变样本分档', () => {
  const copy = sorterCopy('zh');
  const data = { real: 31, sinceMs: 1000, untilMs: 60000, looped: true };
  assert.match(copy.data({ ...data, sample: 29 }, 60000).at(-1), /不足 30 封/);
  assert.match(copy.data({ ...data, sample: 30 }, 60000).at(-1), /已全部用完/);
});

test('每班名次以当班下岗名次或夺冠收尾（中英）', () => {
  for (const [lang, out, first, win] of [
    ['zh', '1 → 1 → 第 4 名下岗', '第 6 名下岗', '1 → 1 → 1 → 1 → 夺冠'],
    ['en', '1 → 1 → out in 4th', 'out in 6th', '1 → 1 → 1 → 1 → Champion'],
  ]) {
    const copy = sorterCopy(lang);
    assert.equal(copy.historyText([1, 1, 4], 'eliminated'), out);
    assert.equal(copy.historyText([6], 'eliminated'), first);
    assert.equal(copy.historyText([1, 1, 1, 1, 1], 'champion'), win);
  }
});
