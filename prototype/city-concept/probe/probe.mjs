// 摸底：EURC、StableFX、x402 类授权支付在公共 RPC 上能否看到
const RPC = 'https://rpc.mainnet.arc.io';
const USDC = '0x3600000000000000000000000000000000000000';
const EURC = '0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1';
const FX = '0xe2e5f173576b513d994073ccbdacbe027d43dfe6';
const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const AUTH = '0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5'; // AuthorizationUsed(address,bytes32)
let id = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function rpc(m, p, tries = 6) {
  await sleep(250);
  try { return await rpc0(m, p); } catch (e) { if (tries > 0 && /rate limit/.test(e.message)) { await sleep(3000); return rpc(m, p, tries - 1); } throw e; }
}
async function rpc0(m, p) {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: m, params: p }) });
  const j = await r.json(); if (j.error) throw new Error(m + ' ' + JSON.stringify(j.error)); return j.result;
}
const hx = (n) => '0x' + n.toString(16);
const a = (t) => '0x' + t.slice(26);
const amt = (d) => Number(BigInt(d)) / 1e6;
async function logs(q, from, to, step = 2000) {
  const out = [];
  for (let s = from; s <= to; s += step) out.push(...await rpc('eth_getLogs', [{ ...q, fromBlock: hx(s), toBlock: hx(Math.min(to, s + step - 1)) }]));
  return out;
}
const head = parseInt(await rpc('eth_blockNumber', []), 16);
const N = Number(process.argv[2] || 7200); // 约 1 小时
const from = head - N;
const [b0, b1] = await Promise.all([rpc('eth_getBlockByNumber', [hx(from), false]), rpc('eth_getBlockByNumber', [hx(head), false])]);
const mins = (parseInt(b1.timestamp, 16) - parseInt(b0.timestamp, 16)) / 60;
console.log(`区块 ${from}..${head}，约 ${mins.toFixed(1)} 分钟`);

// 1) EURC
const e = await logs({ address: EURC, topics: [T] }, from, head);
const eSum = e.reduce((s, l) => s + amt(l.data), 0);
const eAddr = new Set(e.flatMap((l) => [a(l.topics[1]), a(l.topics[2])]));
console.log(`\n[EURC] 转账 ${e.length} 笔，合计 ${eSum.toFixed(0)} EURC，地址 ${eAddr.size} 个，每分钟 ${(e.length / mins).toFixed(1)} 笔`);
console.log('  最大 5 笔:', e.map((l) => amt(l.data)).sort((x, y) => y - x).slice(0, 5).map((x) => x.toFixed(2)).join(', '));

// 2) StableFX
const fx = await logs({ address: FX }, from, head);
const byTopic = {}; for (const l of fx) byTopic[l.topics[0]] = (byTopic[l.topics[0]] || 0) + 1;
console.log(`\n[FxEscrow] 自身事件 ${fx.length} 条`, byTopic);
const fxIn = [];
for (const [tok, name] of [[USDC, 'USDC'], [EURC, 'EURC']]) {
  const pad = '0x' + '0'.repeat(24) + FX.slice(2);
  const into = await logs({ address: tok, topics: [T, null, pad] }, from, head);
  const outof = await logs({ address: tok, topics: [T, pad] }, from, head);
  const s = (xs) => xs.reduce((t, l) => t + amt(l.data), 0).toFixed(0);
  console.log(`  ${name} 流入 ${into.length} 笔 / ${s(into)}，流出 ${outof.length} 笔 / ${s(outof)}`);
  fxIn.push(...into.map((l) => ({ ...l, name })));
}
if (fx[0]) { console.log('  样例事件:', JSON.stringify(fx[0]).slice(0, 600)); }

// 3) x402 类：USDC 上的 AuthorizationUsed
const au = await logs({ address: USDC, topics: [AUTH] }, from, head);
const payers = new Set(au.map((l) => a(l.topics[1])));
console.log(`\n[AuthorizationUsed] ${au.length} 次，付款人 ${payers.size} 个，每分钟 ${(au.length / mins).toFixed(1)} 次`);
const sample = au.slice(-25);
const subm = {}, amts = [], payees = {};
for (const l of sample) {
  const r = await rpc('eth_getTransactionReceipt', [l.transactionHash]);
  const tx = await rpc('eth_getTransactionByHash', [l.transactionHash]);
  subm[tx.from] = (subm[tx.from] || 0) + 1;
  const tr = r.logs.filter((x) => x.address.toLowerCase() === USDC && x.topics[0] === T && a(x.topics[1]) === a(l.topics[1]));
  for (const x of tr) { amts.push(amt(x.data)); payees[a(x.topics[2])] = (payees[a(x.topics[2])] || 0) + 1; }
}
amts.sort((x, y) => x - y);
console.log('  抽样提交方(代发人):', subm);
console.log('  抽样金额:', amts.map((x) => x.toFixed(4)).join(', '));
console.log('  抽样收款方:', payees);
