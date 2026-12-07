import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorterCopy } from '../src/minigames/sorter/copy.js';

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
