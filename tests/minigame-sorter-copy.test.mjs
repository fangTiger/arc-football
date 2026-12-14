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

test('双语开局交代长龙对撞、加速和漂移，七位对手姓名完整', () => {
  for (const lang of ['zh', 'en']) {
    const copy = sorterCopy(lang);
    assert.equal(copy.name, lang === 'zh' ? '极速邮差' : 'Mail Rush');
    assert.match(copy.controls, /WASD/);
    assert.match(copy.controls, /Shift/);
    assert.match(copy.controls, /Esc/);
    assert.match(copy.controls, /左键|left/i);
    assert.match(copy.controls, /右键|right/i);
    assert.match(copy.rules, /捡信变长 · 别撞别人车尾 · 引别人撞你 · 进邮筒存分|tail.*mailbox/i);
    assert.match(copy.courierName('nightOwl'), /夜猫子|Night Owl/);
    assert.match(copy.courierName('hothead'), /愣头青|Hothead/);
    assert.match(copy.targeted('hunter'), /截胡王在截你|Interceptor is cutting you off/);
    assert.match(copy.bellRush, /×1\.5/);
  }
});

test('击翻、翻车和差一点的文案包含实际人名、封数与分差', () => {
  for (const lang of ['zh', 'en']) {
    const copy = sorterCopy(lang);
    assert.ok(copy.kill('grinder').includes(copy.courierName('grinder')));
    assert.ok(copy.crash('hunter', 37).includes(copy.courierName('hunter')));
    assert.match(copy.crash('hunter', 37), /37/);
    const gap = (place, nearMiss, worstCrash) => copy.nearMiss({ place, nearMiss, worstCrash, neighbor: 'grinder' });
    const crash = { time: 94.4, letters: 3 };
    assert.equal(gap(1, 35, crash), lang === 'zh' ? '领先第 2 名 35 分' : 'Won by 35 points');
    assert.equal(gap(4, 30, crash), lang === 'zh' ? '差一点 · 第 94 秒那次翻车掉了 3 封，不然能超过卷王'
      : 'Photo finish · You lost 3 letters in the wipeout at 94s. You could have passed Grinder.');
    for (const [n, loss] of [[31, crash], [15, null], [0, null]]) {
      assert.equal(gap(4, n, loss), lang === 'zh' ? '离第 3 名还差 ' + n + ' 分' : n + ' points behind 3rd');
    }
    const params = { place: 4, nemesis: 'hunter', biggest: 42 };
    const keys = ['chainLegend', 'postalKing', 'scatter', 'biggest', 'empty'];
    const lines = keys.map(key => copy.recap({ key, params }));
    assert.equal(new Set(lines).size, keys.length);
    assert.ok(lines.every(line => line && !line.includes('undefined')));
    assert.ok(lines[2].includes(copy.courierName('hunter')));
    assert.ok(lines[3].includes('42'));
  }
});

test('重复时按开局样本数量说明真实回放，实时新增不改变样本分档', () => {
  const copy = sorterCopy('zh');
  const data = { real: 31, sinceMs: 1000, untilMs: 60000, looped: true };
  assert.match(copy.data({ ...data, sample: 29 }, 60000).at(-1), /不足 30 封/);
  assert.match(copy.data({ ...data, sample: 30 }, 60000).at(-1), /已全部用完/);
});
