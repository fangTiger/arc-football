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
    for (const key of ['empty', 'scatter', 'voided', 'biggest']) {
      const text = copy.recap({ key, params: { lost: 4, voided: 3, biggest: 10 } });
      assert.ok(text && !text.includes('undefined'));
    }
  }
});

test('投递的三个连送档位和实际续时都有可读文案', () => {
  const copy = sorterCopy('zh');
  for (const [count, label] of [[3, '三连送！'], [7, '六连送！'], [12, '十连送！']]) {
    assert.match(copy.delivery({ count, score: 180, clockGain: 1.25 }), new RegExp(label));
    assert.match(copy.delivery({ count, score: 180, clockGain: 1.25 }), /\+180.*\+1\.3 秒/);
  }
});

test('重复时按开局样本数量说明真实回放，实时新增不改变样本分档', () => {
  const copy = sorterCopy('zh');
  const data = { real: 31, sinceMs: 1000, untilMs: 60000, looped: true };
  assert.match(copy.data({ ...data, sample: 29 }, 60000).at(-1), /不足 30 封/);
  assert.match(copy.data({ ...data, sample: 30 }, 60000).at(-1), /已全部用完/);
});
