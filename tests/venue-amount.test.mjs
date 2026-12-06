import assert from 'node:assert/strict';
import test from 'node:test';

test('场所金额在一万起缩写，详情保留精确到最小单位的六位小数', async () => {
  const { formatAmount, formatAmountDetail } = await import('../src/venue/amount.js');
  assert.equal(formatAmount(9999.5, 'zh'), '9,999.50');
  assert.equal(formatAmount(10000, 'zh'), '1.00万');
  assert.equal(formatAmount(-1123456, 'zh'), '-112.35万');
  assert.equal(formatAmount(10000, 'en'), '10.00K');
  assert.equal(formatAmount(1234567, 'en'), '1.23M');
  assert.equal(formatAmountDetail(5000), '5,000.000000');
  assert.equal(formatAmountDetail(0, 9007199254740993123n), '9,007,199,254,740.993123');
});

test('代币数量按精度舍入，保留小额有效位和大额整数', async () => {
  const { formatTokenAmount } = await import('../src/venue/amount.js');
  assert.equal(formatTokenAmount(52332442881802664n, 18), '0.0523324');
  assert.equal(formatTokenAmount(12n, 18), '0.000000000000000012');
  assert.equal(formatTokenAmount(9999995n, 7), '1.00');
  assert.equal(formatTokenAmount(-123456789n, 6), '-123.4568');
  assert.equal(formatTokenAmount(9007199254740993123n, 2), '90,071,992,547,409,931.23');
  assert.equal(formatTokenAmount(1000000n, 6), '1.00');
  assert.equal(formatTokenAmount(0n, 18), '0');
});
