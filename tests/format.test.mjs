// 格式化纯函数测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtRaw6, fmtUsd, shortA, ago } from '../src/ui/format.js';
import { setLang } from '../src/i18n.js';

test('完整 6 位小数金额', () => {
  assert.equal(fmtRaw6(1234567890n), '1,234.567890');
  assert.equal(fmtRaw6(5n), '0.000005');
  assert.equal(fmtRaw6(1_000_000n), '1.000000');
});
test('简写金额与地址', () => {
  assert.equal(fmtUsd(123456.7), '123.46K'); assert.equal(fmtUsd(12.345), '12.35'); assert.equal(fmtUsd(0.0045), '0.0045'); assert.equal(fmtUsd(0), '0'); assert.equal(fmtUsd(0.5), '0.5'); assert.equal(fmtUsd(0.1), '0.1');
  assert.equal(shortA('0x' + 'a'.repeat(36) + 'b1c2'), '0xaaaa…b1c2');
  assert.equal(ago(5400), '5s'); assert.equal(ago(65000), '1m 5s');
  setLang('zh'); assert.equal(ago(5400), '5 秒前'); assert.equal(ago(65000), '1 分 5 秒前'); setLang('en');
});

test('fmtSpan：同一天显示到分钟，跨天只显示日期，缺失显示占位', async () => {
  const { fmtSpan } = await import('../src/ui/format.js');
  const a = new Date(2026, 10, 17, 9, 5).getTime(), b = new Date(2026, 10, 17, 16, 45).getTime(), c = new Date(2026, 7, 1, 8, 0).getTime();
  assert.equal(fmtSpan(a, b), '2026-11-17 09:05–16:45');
  assert.equal(fmtSpan(c, b), '2026-08-01 – 2026-11-17');
  assert.equal(fmtSpan(null, b), '—–2026-11-17');
});
