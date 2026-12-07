import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { INTENT_FILTER, POST_FILTER, POST_TOPICS } from '../src/venue/post/filters.js';
import { anonymize, projectKeep } from './anonymize-fixture.mjs';

const endpoint = 'https://rpc.mainnet.arc.io';
// 固定在核实记录的窗口，重复运行会抓取同一批历史区块。
const sampleHead = 34_975_146;
const maxRequests = 40;
let requests = 0;
let lastStart = -Infinity;
const hex = n => '0x' + n.toString(16);

async function rpc(method, params) {
  if (requests >= maxRequests) throw new Error('主网请求已到 40 次上限');
  while (performance.now() - lastStart < 1500) await delay(Math.ceil(1500 - (performance.now() - lastStart)));
  lastStart = performance.now();
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++requests, method, params }),
  });
  if (!response.ok) throw new Error('主网 RPC HTTP ' + response.status);
  const { result, error } = await response.json();
  if (error || result == null) throw new Error(method + ' 读取失败');
  return result;
}

const logs = (filter, from, to) => rpc('eth_getLogs', [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }]);
const type = log => Buffer.from(log.data.slice(130, 194), 'hex').toString('ascii').replace(/\0+$/, '');
const currency = log => log.data.slice(194, 200);
const groups = [/Card-.*-POS$/, /Card-.*-ePOS$/, /Card-.*-ATM$/, /^BT-/, /^OCT-/];

async function collect() {
  const found = [], intents = [];
  const outgoing = () => found.filter(log => log.topics[0] === POST_TOPICS.out);
  const incoming = () => found.filter(log => log.topics[0] === POST_TOPICS.in);
  const accounts = () => found.filter(log => log.topics[0] === POST_TOPICS.account);
  const complete = () => outgoing().length >= 20 && groups.every(group => outgoing().some(log => group.test(type(log)))) &&
    new Set(outgoing().map(currency)).size >= 3 && incoming().length >= 5 && accounts().length >= 2;
  for (let to = sampleHead; !complete() && requests < maxRequests - 4; to -= 500) {
    found.push(...await logs(POST_FILTER, to - 499, to));
  }
  for (let to = sampleHead; intents.length < 5 && requests < maxRequests - 2; to -= 200) {
    intents.push(...await logs(INTENT_FILTER, to - 199, to));
  }
  if (!complete() || intents.length < 5) throw new Error('样本覆盖不足');
  const out = new Set(groups.map(group => outgoing().find(log => group.test(type(log)))));
  const currencies = new Set(outgoing().map(currency));
  for (const code of currencies) out.add(outgoing().find(log => currency(log) === code));
  for (const log of outgoing()) {
    if (out.size >= 20) break;
    out.add(log);
  }
  const receipts = [];
  for (const log of [out.values().next().value, incoming()[0]]) {
    receipts.push(await rpc('eth_getTransactionReceipt', [log.transactionHash]));
  }
  const fixture = { network: 'mainnet', requests, outgoing: [...out], incoming: incoming().slice(0, 5),
    accounts: accounts().slice(0, 2), intents: intents.slice(0, 5), receipts };
  // 落盘前脱敏：仓库里不保存真实用户的钱包地址、交易哈希和单号
  await writeFile(new URL('../tests/fixtures/city/post.json', import.meta.url), JSON.stringify(anonymize(fixture, projectKeep()), null, 2) + '\n');
  console.log('邮局样本已保存，主网请求 ' + requests + ' 次');
}

try {
  await collect();
} catch (error) {
  console.error('邮局样本抓取失败，已发起 ' + requests + ' 次请求：' + (error.cause?.code ?? error.message));
  process.exitCode = 1;
}
