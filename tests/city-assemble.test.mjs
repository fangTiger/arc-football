import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { USDC, TRANSFER_TOPIC } from '../src/config.js';
import { REGISTRY } from '../src/city/registry.js';
import { classify } from '../src/city/classify.js';
import { assemble } from '../src/city/assemble.js';

const { mainnet } = REGISTRY;
const contracts = Object.entries(mainnet.contracts);
const escrow = contracts.find(([, c]) => c.role === 'fx')[0];
const eurc = contracts.find(([, c]) => c.symbol === 'EURC')[0];
const topic = name => Object.keys(mainnet.events).find(hash => mainnet.events[hash] === name);
const word = value => '0x' + value.toString(16).replace(/^0x/, '').padStart(64, '0');
const addr = n => '0x' + n.toString(16).padStart(40, '0');
const raw = (idx, address, topics, data, tx = 1) => ({
  address, topics, data, transactionHash: word(tx), logIndex: '0x' + idx.toString(16), blockNumber: '0x10',
});
const transfer = (idx, address, from, to, amountRaw, tx) =>
  raw(idx, address, [TRANSFER_TOPIC, word(from), word(to)], word(amountRaw), tx);
const classified = logs => logs.map(log => classify(log, mainnet)).filter(Boolean);
const fixture = name => classified(JSON.parse(readFileSync(new URL('./fixtures/city/' + name + '.json', import.meta.url))).logs);
const pick = (result, kind) => result.events.filter(e => e.kind === kind).map(e => e.payload);

test('真实结算回执计算两条转出腿及六位小数汇率', () => {
  const result = assemble(fixture('fx-settle'));
  assert.deepEqual(pick(result, 'fx.settle'), [{ usdcOut: 16.137987, eurcOut: 14.91, rate: 1.082360, tradeIds: [7538n] }]);
});

test('合成批量结算按交易求和、去重成交编号并保留旧样本汇率', () => {
  const logs = [
    raw(0, escrow, [topic('MakerFunded'), word(7130), word(0)], '0x'),
    raw(1, escrow, [topic('TradeRecorded'), word(7131), word(0)], '0x'),
    raw(2, escrow, [topic('TradeStatusChanged'), word(7130), word(0)], word(2)),
    transfer(3, USDC, escrow, addr(1), 100_000_000n),
    transfer(4, USDC, escrow, addr(1), 48_630_000n),
    transfer(5, eurc, escrow, addr(2), 137_300_000n),
    transfer(6, USDC, escrow, addr(1), 100_000_000n, 2),
  ];
  const result = assemble(classified(logs));
  assert.deepEqual(pick(result, 'fx.settle'), [{ usdcOut: 148.63, eurcOut: 137.3, rate: 1.082520, tradeIds: [7130n, 7131n] }]);
  assert.equal(result.lastSettle.rate, 1.082520);
  assert.deepEqual(pick(assemble(classified(logs.slice(0, 5))), 'fx.settle'), []);
});

test('真实授权代付按付款人配对且普通金额不标价签', () => {
  const input = fixture('x402');
  const auth = input.find(e => e.kind === 'usdc.auth');
  const transfer = input.find(e => e.kind === 'usdc.transfer');
  assert.deepEqual(pick(assemble(input), 'x402'), [{
    payer: auth.payload.authorizer, payee: transfer.payload.to, amount: 0.002, nonce: auth.payload.nonce, priceTag: false,
  }]);
});

test('价签金额逐笔配对，同一个转账只匹配一次', () => {
  const logs = [
    raw(0, USDC, [topic('AuthorizationUsed'), word(1), word(10)], '0x'),
    transfer(1, USDC, addr(1), addr(2), 8500n),
    raw(2, USDC, [topic('AuthorizationUsed'), word(1), word(11)], '0x'),
    transfer(3, USDC, addr(1), addr(3), 6000n),
    raw(4, USDC, [topic('AuthorizationUsed'), word(1), word(12)], '0x'),
    transfer(5, USDC, addr(1), addr(4), 10000n),
    raw(6, USDC, [topic('AuthorizationUsed'), word(1), word(13)], '0x'),
    transfer(7, USDC, addr(2), addr(3), 10000n),
    transfer(0, USDC, addr(1), addr(5), 10000n, 2),
  ];
  assert.deepEqual(pick(assemble(classified(logs)), 'x402').map(p => [p.payee, p.amount, p.priceTag]),
    [[addr(2), 0.0085, true], [addr(3), 0.006, true], [addr(4), 0.01, true]]);
});

test('其他付款人或其他交易的转账不能匹配授权', () => {
  const events = classified([
    raw(0, USDC, [topic('AuthorizationUsed'), word(1), word(10)], '0x'),
    transfer(1, USDC, addr(2), addr(3), 8500n),
    transfer(0, USDC, addr(1), addr(3), 8500n, 2),
  ]);
  assert.deepEqual(pick(assemble(events), 'x402'), []);
  assert.equal(events[0].kind, 'usdc.auth');
});

for (const kind of ['mint', 'burn']) {
  test('真实' + (kind === 'mint' ? '铸造' : '销毁') + '回执用对应零地址转账交叉核对', () => {
    const input = fixture(kind);
    const [event] = pick(assemble(input), kind);
    assert.equal(event.symbol, 'USDC');
    assert.equal(event.reason, kind === 'mint' ? 'cctp-in' : 'cctp-out');
    assert.equal(event.crossChecked, true);
    assert.equal(pick(assemble(input.filter(e => e.kind !== 'usdc.transfer')), kind)[0].crossChecked, false);
  });
}

test('欧元币铸造要求代币、方向、账户和金额都对应', () => {
  const mint = raw(0, eurc, [topic('Mint'), word(1), word(2)], word(12));
  const mismatches = [
    transfer(1, USDC, addr(0), addr(2), 12n), transfer(2, eurc, addr(0), addr(2), 11n),
    transfer(3, eurc, addr(2), addr(0), 12n), transfer(4, eurc, addr(0), addr(3), 12n),
  ];
  assert.equal(pick(assemble(classified([mint, ...mismatches])), 'mint')[0].crossChecked, false);
  const [result] = pick(assemble(classified([mint, transfer(1, eurc, addr(0), addr(2), 12n)])), 'mint');
  assert.equal(result.symbol, 'EURC');
  assert.equal(result.crossChecked, true);
});

test('巨鲸在三个美元阈值处分档', () => {
  const amounts = [99_999_999_999n, 100_000_000_000n, 1_000_000_000_000n, 10_000_000_000_000n];
  const events = classified(amounts.map((amount, i) => transfer(i, USDC, addr(1), addr(2), amount)));
  assert.deepEqual(pick(assemble(events), 'whale').map(e => [e.tier, e.amountUsd, e.estimated]),
    [['blue', 100_000, false], ['white', 1_000_000, false], ['gold', 10_000_000, false]]);
});

test('欧元币用已知结算汇率或一比一点零八的估算汇率', () => {
  const input = classified([transfer(0, eurc, addr(1), addr(2), 95_000_000_000n)]);
  const [estimated] = pick(assemble(input), 'whale');
  assert.deepEqual([estimated.amountUsd, estimated.estimated], [102_600, true]);
  const [known] = pick(assemble(input, { rate: 1.1 }), 'whale');
  assert.deepEqual([known.amountUsd, known.estimated], [104_500, false]);
});

test('同一轮按链上顺序使用汇率，结算不影响更早交易', () => {
  const settle = fixture('fx-settle');
  const early = classified([transfer(0, eurc, addr(1), addr(2), 95_000_000_000n, 2)]);
  const late = classified([{ ...transfer(0, eurc, addr(1), addr(2), 95_000_000_000n, 3), blockNumber: '0x3000000' }]);
  assert.deepEqual(pick(assemble([...late, ...settle, ...early]), 'whale').map(e => [e.amountUsd, e.estimated]),
    [[102_600, true], [102_824.2, false]]);
});
