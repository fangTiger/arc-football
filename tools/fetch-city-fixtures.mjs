// 抓取城市总线的测试样本：只读公共 RPC，请求串行、间隔 ≥300ms；样本只用于单测和回放对拍
// 用法：node tools/fetch-city-fixtures.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const RPC = 'https://rpc.mainnet.arc.io';
const OUT = new URL('../tests/fixtures/city/', import.meta.url);
const USDC = '0x3600000000000000000000000000000000000000';
const EURC = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1';
const FX = '0xe2E5F173576B513d994073CCbDaCBE027d43DFe6';
const T = {
  transfer: '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
  mint: '0xab8530f87dc9b59234c4623bf917212bb2536d647574c8e7e5da92c2ede0c9f8',
  burn: '0xcc16f5dbb4873280815c1ee09dbd06736cffcc184412cf7a71a0fdb75d397ca5',
  auth: '0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5',
  tradeRecorded: '0x2614fcea77560c7095ea181b7f810b48af39499760aeeed440be79db28c1ba75',
  takerFunded: '0x04a32bd17d403350ba1edad0aeac7d61f93257b8e3a8890f4308c7206efadbfe',
  makerFunded: '0x27010dd935a76095c06a5c85372e3eeec074340c892e02dd771454c702cc7175',
  fees: '0xaf897ce251cd696d11380febc2db1305f35441cfcf2a88c673885c643f29280d',
  status: '0x509c70ba99799df13e09af7eec0632b96e1c0d779a87d040848eaa491f05443c',
};
const ALL9 = Object.values(T);
const GAP = 350, CHUNK = 2000, MAX_BACK = 400000;

let last = 0, id = 0;
async function call(method, params) {
  const wait = last + GAP - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method} 失败：${j.error.code} ${j.error.message}`);
  return j.result;
}
const hex = (n) => '0x' + n.toString(16);

/** 从最新区块往回找第一条满足过滤条件的日志，返回所在交易的全部日志（取自回执） */
async function findTx(name, filter, pick = () => true) {
  const head = parseInt(await call('eth_blockNumber', []), 16);
  for (let to = head; to > head - MAX_BACK; to -= CHUNK) {
    const logs = await call('eth_getLogs', [{ ...filter, fromBlock: hex(to - CHUNK + 1), toBlock: hex(to) }]);
    const hit = logs.filter(pick).at(-1);
    if (hit) {
      const rc = await call('eth_getTransactionReceipt', [hit.transactionHash]);
      console.log(`${name}：找到交易 ${hit.transactionHash}（区块 ${parseInt(hit.blockNumber, 16)}，${rc.logs.length} 条日志）`);
      return { name, tx: hit.transactionHash, block: parseInt(hit.blockNumber, 16), logs: rc.logs };
    }
  }
  throw new Error(`${name}：往回 ${MAX_BACK} 块内没找到`);
}

mkdirSync(OUT, { recursive: true });
const save = (f, data) => { writeFileSync(new URL(f, OUT), JSON.stringify(data, null, 1) + '\n'); console.log('已写入', f); };

// 1) FX 结算：FxEscrow 的 MakerFunded 或 TradeStatusChanged，并且同一交易里有 FxEscrow 转出的 USDC 与 EURC
save('fx-settle.json', await findTx('FX 结算', { address: FX, topics: [[T.makerFunded, T.status]] }));
// 2) x402 型授权代付：USDC 的 AuthorizationUsed
save('x402.json', await findTx('授权代付', { address: USDC, topics: [T.auth] }));
// 3) USDC 铸造与销毁
save('mint.json', await findTx('USDC 铸造', { address: USDC, topics: [T.mint] }));
save('burn.json', await findTx('USDC 销毁', { address: USDC, topics: [T.burn] }));
// 4) 连续 30 个区块的合并查询原始返回（与 L0 过滤条件一致）
const head = parseInt(await call('eth_blockNumber', []), 16);
const from = head - 40, to = from + 29;
const merged = await call('eth_getLogs', [{ fromBlock: hex(from), toBlock: hex(to), address: [USDC, EURC, FX], topics: [ALL9] }]);
save('merged-30.json', { fromBlock: from, toBlock: to, filter: { address: [USDC, EURC, FX], topics: [ALL9] }, logs: merged });
console.log(`合并查询：${from}–${to}，${merged.length} 条日志`);
