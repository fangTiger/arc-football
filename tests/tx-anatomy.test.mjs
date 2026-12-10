import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as receipts from '../src/chain/receipt.js';
import { getNetworkBucket } from '../src/city/budget.js';
import { NETS, TRANSFER_TOPIC, USDC, ZERO } from '../src/config.js';
import { RPC_RESPONSE_LIMIT } from '../src/chain/rpc.js';
import { listingLog, POOL, UNKNOWN } from './fixtures/exchange/logs.mjs';
import { CIRBTC, MINT } from '../src/venue/gold/filters.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/receipts/${name}.json`, import.meta.url)));
const hash = value => '0x' + value.toString(16).padStart(64, '0');
const net = NETS.mainnet;
const indexLogs = logs => logs.map((log, index) => ({ ...log, logIndex: '0x' + index.toString(16) }));
const respond = result => Response.json({ result });

const samples = [
  ['cctp-in', ['mint', 'bridgeIn'], ['bridge', 'mint'], 5],
  ['cctp-out', ['transfer', 'burn', 'bridgeOut', 'bridgeOut'], ['mint', 'bridge'], 7],
  ['fx', ['transfer', 'transfer', 'fx'], ['fx'], 3],
  ['swap-v4', ['swap', 'unknownTransfer', 'unknownTransfer'], ['bazaar'], 6],
  ['userop', ['unknown', 'approval', 'unknownTransfer', 'post', 'userOp'], ['keys', 'post', 'apartments'], 6],
  ['x402', ['authorization', 'transfer'], ['vending'], 3],
];

for (const [name, kinds, venues, logCount] of samples) {
  test(`真实收据 ${name} 的步骤与途经场所`, async () => {
    const { decodeReceipt, summarize } = await import('../src/chain/anatomy.js');
    const receipt = fixture(name);
    const decoded = decodeReceipt({ ...receipt, logs: Object.freeze([...receipt.logs].reverse()) }, net);
    assert.deepEqual(decoded.steps.map(step => step.kind), kinds);
    assert.deepEqual(decoded.venues, venues);
    assert.equal(decoded.hidden, 0);
    assert.deepEqual(summarize(decoded), { logCount, venues, fee: (Number(BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice)) / 1e18).toFixed(6), status: true });
    if (name === 'cctp-in') {
      assert.equal(decoded.steps[0].amount, '169.576242');
      assert.equal(decoded.steps[1].domain, 'Arbitrum');
    }
    if (name === 'cctp-out') {
      assert.equal(decoded.steps[1].amount, '20000');
      assert.equal(decoded.steps.at(-1).domain, 'Unichain');
    }
    if (name === 'userop') {
      assert.equal(decoded.steps.at(-1).success, true);
      assert.equal(decoded.steps.at(-1).sponsored, false);
    }
  });
}

test('原生日志按地址跳过，未知事件按合约归并，超过 40 步仍保留途经场所', async () => {
  const { decodeReceipt } = await import('../src/chain/anatomy.js');
  const receipt = fixture('x402');
  const [, native, transfer] = receipt.logs;
  const emitter = '0x' + '12'.repeat(20);
  const unknown = { ...transfer, address: emitter, topics: [hash(1)], data: '0x' };
  const raw = { ...transfer, address: emitter };
  const logs = [
    { ...native, topics: [hash(1)] }, ...Array(3).fill(unknown), raw,
    ...Array(41).fill(transfer), receipt.logs[0],
  ].map((log, i) => ({ ...log, logIndex: '0x' + i.toString(16) }));
  const decoded = decodeReceipt({ ...receipt, logs, status: '0x0' }, net);
  assert.equal(decoded.unknown, 3);
  assert.equal(decoded.status, false);
  assert.equal(decoded.steps.length, 40);
  assert.equal(decoded.hidden, 4);
  assert.deepEqual(decoded.venues, ['vending']);
  assert.equal(decoded.steps[0].count, 3);
  assert.equal(decoded.steps[0].address, emitter);
  assert.equal(decoded.steps[1].kind, 'unknownTransfer');
  assert.equal(decoded.steps[1].amount, BigInt(raw.data).toString());
});

test('成对的 Mint 与零地址 Transfer 一对一合并，保留同金额的第二次铸造', async () => {
  const { decodeReceipt } = await import('../src/chain/anatomy.js');
  const receipt = fixture('cctp-in');
  const [, mint, transfer] = receipt.logs;
  const logs = indexLogs([mint, transfer, transfer]);
  assert.deepEqual(decodeReceipt({ ...receipt, logs }, net).steps.map(step => step.kind), ['mint', 'mint']);
  assert.equal(transfer.address, USDC);
  assert.equal(transfer.topics[0], TRANSFER_TOPIC);
});


test('规范中的跨链入城、铸造和汇兑依日志顺序展示', async () => {
  const { decodeReceipt } = await import('../src/chain/anatomy.js');
  const receipt = fixture('cctp-in');
  const [, , mint, withdraw, message] = receipt.logs;
  const logs = indexLogs([message, withdraw, mint, fixture('fx').logs.at(-1)]);
  const decoded = decodeReceipt({ ...receipt, logs }, net);
  assert.deepEqual(decoded.steps.map(step => step.kind), ['bridgeIn', 'mint', 'fx']);
  assert.deepEqual(decoded.venues, ['bridge', 'mint', 'fx']);
  assert.equal(decoded.steps[0].domain, 'Arbitrum');
});

test('金店识别两主题 cirBTC 铸造并显示已知币对的成交量', async () => {
  const { decodeReceipt } = await import('../src/chain/anatomy.js');
  const gold = JSON.parse(readFileSync(new URL('./fixtures/city/gold-apartments.json', import.meta.url)));
  const receipt = fixture('cctp-in');
  const mint = { ...receipt.logs[2], address: CIRBTC, topics: [MINT, receipt.logs[2].topics[2]] };
  const logs = indexLogs([mint, gold.swaps[0]]);
  const [issue, swap] = decodeReceipt({ ...receipt, logs }, net).steps;
  assert.deepEqual([issue.kind, issue.venue, issue.amount, issue.from], ['mint', 'gold', '1.69576242', ZERO]);
  assert.deepEqual([swap.kind, swap.venue, swap.label], ['swap', 'gold', 'cirBTC / USDC']);
  assert.ok(swap.price > 0);
  assert.deepEqual([swap.sent.token, swap.received.token].sort(), ['USDC', 'cirBTC']);
  assert.ok(Number(swap.sent.amount) > 0 && Number(swap.received.amount) > 0);
});

test('收据请求与手续费共用网络缓存，失败可重试，200 笔按 FIFO 淘汰', async t => {
  const { getReceipt, getFee, _receiptCacheSize } = receipts;
  assert.equal(typeof getReceipt, 'function');
  const local = { key: 'anatomy-fifo', rpc: 'https://rpc.invalid' };
  const other = { ...local, key: 'anatomy-other' };
  let time = 0;
  getNetworkBucket(local.key, { now: () => time, wait: async ms => { time += ms; } });
  const receipt = { gasUsed: '0x5208', effectiveGasPrice: '0x3b9aca00', status: '0x1', logs: [] };
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equal(method, 'eth_getTransactionReceipt');
    if (params[0] === hash(201) && fetch.mock.callCount() === 0) return respond(null);
    return respond(receipt);
  });

  await assert.rejects(getReceipt(local, hash(201)), /收据尚不可用/);
  assert.equal(_receiptCacheSize(), 0);
  const pending = getReceipt(local, hash(1));
  const fee = getFee(local, hash(1));
  assert.equal(getReceipt(local, hash(1)), pending);
  assert.equal(getFee(local, hash(1)), fee);
  assert.deepEqual(await pending, receipt);
  assert.deepEqual(await fee, { fee: 0.000021, gasUsed: 21000, status: true });
  assert.equal(fetch.mock.callCount(), 2);
  await getReceipt(other, hash(1));
  assert.equal(fetch.mock.callCount(), 3);
  for (let i = 2; i <= 199; i++) await getReceipt(local, hash(i));
  assert.equal(_receiptCacheSize(), 200);
  assert.equal(getReceipt(local, hash(1)), pending);
  await getReceipt(local, hash(201));
  assert.equal(_receiptCacheSize(), 200);
  const count = fetch.mock.callCount();
  await getReceipt(other, hash(1));
  assert.equal(fetch.mock.callCount(), count);
  await getReceipt(local, hash(1));
  assert.equal(fetch.mock.callCount(), count + 1);
});

test('超过 200,000 字节的收据抛出可识别错误，下次可重试', async t => {
  const { getReceipt } = receipts;
  assert.equal(typeof getReceipt, 'function');
  const local = { key: 'anatomy-limit', rpc: 'https://rpc.invalid' };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    fetch.mock.callCount() === 0 ? new Response(' '.repeat(200_001)) : respond({ logs: [] }));
  await assert.rejects(getReceipt(local, hash(1)), { code: RPC_RESPONSE_LIMIT, message: '交易过大，请在区块浏览器查看' });
  assert.deepEqual(await getReceipt(local, hash(1)), { logs: [] });
});

test('场所交易首次展开才请求，失败只在按重试后再读，场所按钮传递地图焦点', async t => {
  const { installDom, find } = await import('./helpers/dom.mjs');
  const { describeDetailCard } = await import('../src/venue/hud/detail-card.js');
  const { renderNode } = await import('../src/venue/hud/nodes.js');
  const { setLang } = await import('../src/i18n.js');
  installDom();
  setLang('zh');
  t.after(() => setLang('en'));
  const receipt = fixture('x402'), visited = [];
  const fetch = t.mock.method(globalThis, 'fetch', async () => respond(fetch.mock.callCount() ? receipt : null));
  const root = renderNode(document, describeDetailCard({ ref: { tx: receipt.transactionHash } },
    { net: { ...net, rpc: 'https://rpc.invalid' }, goToPlace: id => visited.push(id) }));
  const detail = find(root, element => element.tagName === 'details');
  assert.equal(detail?.children[0].textContent, '整笔交易');
  assert.ok(!detail.open);
  assert.equal(fetch.mock.callCount(), 0);
  detail.open = true;
  detail.fire('toggle');
  assert.match(detail.textContent, /读取中/);
  await new Promise(setImmediate);
  const retry = find(detail, element => element.tagName === 'button' && element.textContent === '重试');
  assert.ok(retry);
  detail.open = false;
  detail.fire('toggle');
  detail.open = true;
  detail.fire('toggle');
  assert.equal(fetch.mock.callCount(), 1);
  retry.fire('click', { currentTarget: retry });
  await new Promise(setImmediate);
  assert.match(detail.textContent, /共 3 个事件.*手续费.*USDC.*成功/);
  const vending = find(detail, element => element.tagName === 'button' && element.textContent === '售货机巷');
  vending.fire('click');
  assert.deepEqual(visited, ['vending']);
  detail.open = false;
  detail.fire('toggle');
  detail.open = true;
  detail.fire('toggle');
  assert.equal(find(detail, element => element.tagName === 'button' && element.textContent === '售货机巷'), vending);
  assert.equal(fetch.mock.callCount(), 2);
});

test('球场从同一次收据请求填入手续费与整笔交易，展开不增加请求', async t => {
  const { installDom, find } = await import('./helpers/dom.mjs');
  const { createCard } = await import('../src/ui/card.js');
  const dom = installDom(), receipt = fixture('fx'), visited = [];
  const fetch = t.mock.method(globalThis, 'fetch', async () => respond(receipt));
  const card = createCard({ net: { ...net, rpc: 'https://rpc.invalid' }, getReceipt: receipts.getReceipt,
    getHead: () => 2, goToPlace: id => visited.push(id) });
  t.after(() => card.hide());
  card.open({ hash: receipt.transactionHash, from: USDC, to: receipt.to, amountRaw: 1n, block: 1, seenAt: Date.now() });
  const detail = find(dom.get('card'), element => element.tagName === 'details');
  assert.equal(detail?.children[0].textContent, 'Whole transaction');
  assert.ok(!detail.open);
  await new Promise(setImmediate);
  assert.equal(fetch.mock.callCount(), 1);
  assert.match(detail.textContent, /3 events/);
  detail.open = true;
  detail.fire('toggle');
  const fx = find(detail, element => element.tagName === 'button' && element.textContent === 'Night Exchange');
  fx.fire('click');
  assert.deepEqual(visited, ['fx']);
  assert.equal(fetch.mock.callCount(), 1);
});

test('场所重绘后若收据先于 toggle 返回，新面板也显示结果', async () => {
  const { installDom, find } = await import('./helpers/dom.mjs');
  const { createTxAnatomy } = await import('../src/venue/hud/tx-anatomy.js');
  const { renderNode } = await import('../src/venue/hud/nodes.js');
  const { t } = await import('../src/world/i18n-city.js');
  installDom();
  const receipt = fixture('x402');
  const { promise, resolve } = Promise.withResolvers();
  const anatomy = createTxAnatomy({ net, hash: receipt.transactionHash, t, read: () => promise, venue: true });
  const old = renderNode(document, anatomy.describe());
  old.open = true;
  old.fire('toggle');
  const replacement = renderNode(document, anatomy.describe());
  replacement.open = true;
  resolve(receipt);
  await new Promise(setImmediate);
  replacement.fire('toggle');
  assert.match(replacement.textContent, /3 events/);
  const link = find(replacement, element => element.tagName === 'a' && element.title === receipt.transactionHash);
  assert.equal(link?.href, net.tx + receipt.transactionHash);
  assert.equal(link?.rel, 'noopener noreferrer');
  assert.match(link?.textContent, /^0x[0-9a-f]{6}…[0-9a-f]{4}$/i);
  assert.ok(find(replacement, element => element.tagName === 'button' &&
    element.getAttribute('aria-label') === 'Copy transaction hash' && element.textContent === ''));

});

test('V4 新池上线归入交易所，保留未登记代币地址', async () => {
  const { decodeReceipt } = await import('../src/chain/anatomy.js');
  const log = listingLog(100, 0, 1000, ZERO, UNKNOWN);
  const { steps, venues } = decodeReceipt({ ...fixture('swap-v4'), transactionHash: log.transactionHash, logs: [log] }, net);
  assert.deepEqual(venues, ['exchange']);
  assert.equal(steps[0].kind, 'poolListing');
  assert.equal(steps[0].pool, POOL);
  assert.deepEqual(steps[0].pair, [{ address: USDC, symbol: 'USDC' }, { address: UNKNOWN, symbol: undefined }]);
});
