// 世界观扩展摸底：一次合并 eth_getLogs 覆盖多类合约，统计各类事件密度（只读、串行、限速重试）
import { keccak256, toHex } from 'viem';
const RPC = 'https://rpc.mainnet.arc.io';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0, nreq = 0;
async function rpc(m, p, k = 8, wait = 2000) {
  await sleep(320); nreq++;
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: m, params: p }) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { error: { message: 'HTTP ' + r.status + ' ' + t.slice(0, 80) } }; }
  if (j.error) { if (k && /rate|429|limit/i.test(j.error.message)) { console.error('  限流，退避', wait, 'ms'); await sleep(wait); return rpc(m, p, k - 1, Math.min(wait * 2, 30000)); } throw new Error(m + ' ' + JSON.stringify(j.error).slice(0, 200)); }
  return j.result;
}
const hx = (n) => '0x' + n.toString(16), a = (t) => '0x' + t.slice(26);
const lc = (s) => s.toLowerCase();
const C = {
  EURC: '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1', FxEscrow: '0xe2E5F173576B513d994073CCbDaCBE027d43DFe6',
  TokenMessengerV2: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d', TokenMessengerWithFees: '0x71f54F818671cD0D7ea140Da213e5C8b5C92a408',
  MessageTransmitterV2: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64', TokenMinterV2: '0xfd78EE919681417d192449715b2594ab58f5D002',
  CrossChainTokenService: '0x431871229103b780868f8C6BB820cd16ECf942BC',
  GatewayWallet: '0x77777777Dcc4d5A8B6E418Fd04D8997ef11000eE', GatewayMinter: '0x2222222d7164433c4C09B0b0D809a9b52C04C205',
  cirBTC: '0x171A4217b86A807A64eB94757Db6849fb4bDbAA0', WETH: '0x128cC466B61f542da60c70e3aA11c10e19B84EDB',
  USYC: '0x8a5D989Bbb96929F689B0200f435f53dA42bF490', USYCTeller: '0x51A8CE47dC08ba5CD19c7aa84EA6fD6664f60f9b',
  Memo: '0x5294E9927c3306DcBaDb03fe70b92e01cCede505',
  Identity8004: '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432', Reputation8004: '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63', Validation8004: '0x8004Cc8439f36fd5F9F049D9fF86523Df6dAAB58',
  AUDD: '0xdeC15d98D8C16d9cA2F8Cc94bA4B88FE4f259393', AUDF: '0xd2a530170D71a9Cfe1651Fb468E2B98F7Ed7456b', BRLA: '0x75700e137c05B2beb2b3A436cCB551652E3D8B11',
  CADD: '0x24Bf8ae7B8E073d766A3509C25b45a6Ad30e9046', CHFAU: '0xc6df1B92a6ae61a27059C41e541A91CE8DCb1605', EURAU: '0x4933A85b5b5466Fbaf179F72D3DE273c287EC2c2',
  GBPA: '0xbBe6aAB0Ed76e90AeA0d1cd978EC231c8AdCDF8b', JPYC: '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29', KRW1: '0x303dBB88BA14626c7a927E983b73267C575315f7',
  MXNB: '0xF197FFC28c23E0309B5559e7a166f2c6164C80aA', QCAD: '0xd70C2FA4232e054B373eFAEa98E4138511c2a309', SEKAU: '0xf8524b5AB17d5eca2F78abE8377ceFfD323b1dc1',
  TRYB: '0xFb0705023603dc86325b83D9ff6b0DA7921fEc17', ZARU: '0xE205b4e7Ac03E3f7b2060C3EDf2171AA7126C0d5',
};
const NAME = Object.fromEntries(Object.entries(C).map(([k, v]) => [lc(v), k]));
const SIGS = ['Transfer(address,address,uint256)', 'Approval(address,address,uint256)', 'AuthorizationUsed(address,bytes32)', 'AuthorizationCanceled(address,bytes32)',
  'Mint(address,address,uint256)', 'Burn(address,uint256)', 'MinterConfigured(address,uint256)', 'Blacklisted(address)', 'Upgraded(address)',
  'DepositForBurn(address,uint256,address,bytes32,uint32,bytes32,bytes32,uint256,uint32,bytes)', 'MintAndWithdraw(address,uint256,address,uint256)',
  'MessageSent(bytes)', 'MessageReceived(address,uint32,bytes32,bytes32,uint32,bytes)',
  'Deposited(address,address,uint256)', 'GatewayBurned(address,address,bytes32,uint32,bytes32,address,uint256,uint256,uint256,uint256)',
  'AttestationUsed(address,address,bytes32,uint32,bytes32,bytes32,uint256)', 'WithdrawalInitiated(address,address,uint256,uint256,uint256)', 'WithdrawalCompleted(address,address,uint256)',
  'Registered(uint256,string,address)', 'NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)',
  'NewFeedback(uint256,address,uint8,string,string,string,string,bytes32)', 'NewFeedback(uint256,address,uint8,bytes32,bytes32,string,bytes32)',
  'MetadataSet(uint256,string,string,bytes)', 'URIUpdated(uint256,string,address)', 'ResponseAppended(uint256,address,uint64,string,bytes32)',
  'FeedbackRevoked(uint256,address,uint64)', 'Memo(address,address,bytes,uint256)', 'Memo(address,uint256,bytes)'];
const TOPIC = Object.fromEntries(SIGS.map((s) => [keccak256(toHex(s)), s.split('(')[0]]));
const SEL = {};
for (const s of ['takerDeliver(uint256,((address,uint256),uint256,uint256),bytes)', 'makerDeliver(uint256,((address,uint256),uint256,uint256),bytes)',
  'takerBatchDeliver(uint256[],((address,uint256)[],uint256,uint256),bytes)', 'makerBatchDeliver(uint256[],((address,uint256)[],uint256,uint256),bytes)',
  'makerNetDeliver(uint256[],((address,uint256)[],uint256,uint256),bytes)', 'breach(uint256)', 'breach(uint256[])'])
  SEL[keccak256(toHex(s)).slice(0, 10)] = s.split('(')[0];

const N = Number(process.argv[2] || 7200);
const head = parseInt(await rpc('eth_blockNumber', []), 16), from = head - N;
const b0 = await rpc('eth_getBlockByNumber', [hx(from), false]), b1 = await rpc('eth_getBlockByNumber', [hx(head), false]);
const mins = (parseInt(b1.timestamp, 16) - parseInt(b0.timestamp, 16)) / 60;
console.log(`窗口 区块 ${from}..${head}（${N} 块，约 ${mins.toFixed(1)} 分钟，${(N / mins / 60).toFixed(2)} 块/秒）`);

// 1) 合并请求：所有非 USDC 合约一次 getLogs（地址数组）
const addrs = Object.values(C);
const all = [];
let maxBytes = 0;
const STEP = Number(process.argv[3] || 500);
for (let s = from; s <= head; s += STEP) {
  const t0 = Date.now();
  const r = [];
  for (const g of [addrs.slice(0, 18), addrs.slice(18)]) r.push(...await rpc('eth_getLogs', [{ address: g, fromBlock: hx(s), toBlock: hx(Math.min(head, s + STEP - 1)) }]));
  maxBytes = Math.max(maxBytes, JSON.stringify(r).length);
  all.push(...r); console.error(`  合并段 ${s} 返回 ${r.length} 条，${Date.now() - t0}ms`);
}
console.log(`\n[合并 getLogs] ${addrs.length} 个地址，${all.length} 条日志，单段最大响应 ${(maxBytes / 1024).toFixed(0)} KB`);
const by = {};
for (const l of all) { const k = (NAME[lc(l.address)] || l.address) + ' ' + (TOPIC[l.topics[0]] || l.topics[0].slice(0, 10)); (by[k] ??= { n: 0, tx: new Set() }); by[k].n++; by[k].tx.add(l.transactionHash); }
for (const [k, v] of Object.entries(by).sort((x, y) => y[1].n - x[1].n)) console.log(`  ${k.padEnd(48)} ${String(v.n).padStart(6)} 条  ${String(v.tx.size).padStart(5)} 笔交易  ${(v.n / mins).toFixed(2)}/分钟`);
const unknown = [...new Set(all.map((l) => l.topics[0]).filter((t) => !TOPIC[t]))];
console.log('  未识别 topic0:', unknown);

// Token 转账金额统计
const DEC = { cirBTC: 8, WETH: 18, JPYC: 18 };
const tsum = {};
for (const l of all) {
  const nm = NAME[lc(l.address)]; if (TOPIC[l.topics[0]] !== 'Transfer' || l.topics.length !== 3) continue;
  const v = Number(BigInt(l.data)) / 10 ** (DEC[nm] ?? 6);
  const o = (tsum[nm] ??= { n: 0, sum: 0, addr: new Set(), mint: 0, burn: 0, max: 0 });
  o.n++; o.sum += v; o.addr.add(a(l.topics[1])); o.addr.add(a(l.topics[2])); o.max = Math.max(o.max, v);
  if (/^0x0+$/.test(l.topics[1])) o.mint++; if (/^0x0+$/.test(l.topics[2])) o.burn++;
}
console.log('\n[代币 Transfer] 名称 笔数 合计 地址数 铸造 销毁 最大');
for (const [k, o] of Object.entries(tsum)) console.log(`  ${k.padEnd(8)} ${o.n} 笔  ${o.sum.toFixed(4)}  ${o.addr.size} 地址  铸${o.mint} 销${o.burn}  最大 ${o.max.toFixed(4)}`);

// 2) FxEscrow：交易调用选择器 ↔ 自身事件组合
const fxl = all.filter((l) => lc(l.address) === lc(C.FxEscrow));
const fxTx = {}; for (const l of fxl) (fxTx[l.transactionHash] ??= []).push(l.topics[0].slice(0, 10));
const combo = {}; const hashes = Object.keys(fxTx);
console.log(`\n[FxEscrow] ${fxl.length} 条自身事件、${hashes.length} 笔交易；抽样调用选择器：`);
for (const h of hashes.slice(-30)) {
  const tx = await rpc('eth_getTransactionByHash', [h]);
  const sel = tx.input.slice(0, 10), k = (SEL[sel] || sel) + ' → ' + fxTx[h].join('+');
  combo[k] = (combo[k] || 0) + 1;
}
for (const [k, v] of Object.entries(combo).sort((x, y) => y[1] - x[1])) console.log('  ', v, k);
// FxEscrow 交易中出现的币种（含其他本地稳定币）
const fxHashes = new Set(hashes);
const fxTok = {}; for (const l of all) if (fxHashes.has(l.transactionHash) && TOPIC[l.topics[0]] === 'Transfer') fxTok[NAME[lc(l.address)]] = (fxTok[NAME[lc(l.address)]] || 0) + 1;
console.log('  FxEscrow 交易内非 USDC 代币 Transfer：', fxTok);

// 3) USDC 近 1200 块：全部事件 topic0 分布 + 金额分布 + 铸造销毁
const U = '0x3600000000000000000000000000000000000000', T = keccak256(toHex('Transfer(address,address,uint256)'));
const uFrom = head - 1200; const ul = [];
for (let s = uFrom; s <= head; s += 400) ul.push(...await rpc('eth_getLogs', [{ address: U, fromBlock: hx(s), toBlock: hx(Math.min(head, s + 399)) }]));
const umins = mins * 1200 / N;
const ut = {}; for (const l of ul) ut[TOPIC[l.topics[0]] || l.topics[0].slice(0, 10)] = (ut[TOPIC[l.topics[0]] || l.topics[0].slice(0, 10)] || 0) + 1;
console.log(`\n[USDC 0x3600 近 1200 块 ≈ ${umins.toFixed(1)} 分钟] 事件分布`, ut);
const tr = ul.filter((l) => l.topics[0] === T).map((l) => ({ v: Number(BigInt(l.data)) / 1e6, f: a(l.topics[1]), t: a(l.topics[2]), h: l.transactionHash }));
const vs = tr.map((x) => x.v).sort((x, y) => x - y), q = (p) => vs[Math.floor(p * (vs.length - 1))];
const uaddr = new Set(tr.flatMap((x) => [x.f, x.t]));
console.log(`  Transfer ${tr.length} 笔（${(tr.length / umins).toFixed(1)}/分钟，约 ${(tr.length / umins / 20).toFixed(1)}/3 秒），交易 ${new Set(tr.map((x) => x.h)).size} 笔，地址 ${uaddr.size}`);
console.log(`  金额分位 p10 ${q(.1)} p50 ${q(.5)} p90 ${q(.9)} p99 ${q(.99)} max ${q(1)}`);
for (const th of [10000, 100000, 1000000]) console.log(`  ≥${th}：${vs.filter((v) => v >= th).length} 笔`);
console.log(`  铸造 ${tr.filter((x) => /^0x0+$/.test(x.f)).length}，销毁 ${tr.filter((x) => /^0x0+$/.test(x.t)).length}`);
const cnt = {}; for (const x of tr) { cnt[x.f] = (cnt[x.f] || 0) + 1; cnt[x.t] = (cnt[x.t] || 0) + 1; }
const top = Object.entries(cnt).sort((x, y) => y[1] - x[1]).slice(0, 5); console.log('  出现最多的地址', top.map(([k, v]) => k.slice(0, 8) + '…' + v).join(' '));
const au = ul.filter((l) => TOPIC[l.topics[0]] === 'AuthorizationUsed'); console.log(`  AuthorizationUsed ${au.length} 次`);
// 与 CCTP / Gateway 相关的 USDC 流向（按合约地址作为对手方）
const special = Object.fromEntries(['TokenMessengerV2', 'TokenMessengerWithFees', 'GatewayWallet', 'GatewayMinter', 'FxEscrow', 'USYCTeller', 'CrossChainTokenService'].map((k) => [lc(C[k]), k]));
const sp = {}; for (const x of tr) for (const end of [x.f, x.t]) if (special[end]) sp[special[end]] = (sp[special[end]] || 0) + 1;
console.log('  USDC 与协议合约的往来笔数', sp);

// 4) USDC 铸造/销毁 全窗口（主题过滤）
const Z = '0x' + '0'.repeat(64);
let mint = [], burn = [];
for (let s = from; s <= head; s += 2000) {
  mint.push(...await rpc('eth_getLogs', [{ address: U, topics: [T, Z], fromBlock: hx(s), toBlock: hx(Math.min(head, s + 1999)) }]));
  burn.push(...await rpc('eth_getLogs', [{ address: U, topics: [T, null, Z], fromBlock: hx(s), toBlock: hx(Math.min(head, s + 1999)) }]));
}
const sm = (xs) => xs.reduce((t, l) => t + Number(BigInt(l.data)) / 1e6, 0);
console.log(`\n[USDC 铸造/销毁 ${mins.toFixed(0)} 分钟] 铸造 ${mint.length} 笔 ${sm(mint).toFixed(0)}，销毁 ${burn.length} 笔 ${sm(burn).toFixed(0)}`);

// 5) 原生 vs ERC-20：系统日志 0xfffe 近 200 块
const F = '0x' + 'f'.repeat(39) + 'e';
const fl = await rpc('eth_getLogs', [{ address: F, topics: [T], fromBlock: hx(head - 199), toBlock: hx(head) }]);
const el = await rpc('eth_getLogs', [{ address: U, topics: [T], fromBlock: hx(head - 199), toBlock: hx(head) }]);
console.log(`\n[近 200 块] 系统日志 0xfffe Transfer ${fl.length} 条，ERC-20 0x3600 Transfer ${el.length} 条`);

// 6) 区块与 gas：feeHistory + 抽样区块交易数、合约创建
const fh = await rpc('eth_feeHistory', [hx(200), 'latest', []]);
const bf = fh.baseFeePerGas.map((x) => Number(BigInt(x)) / 1e9), gr = fh.gasUsedRatio;
console.log(`\n[feeHistory 200 块] baseFee gwei min ${Math.min(...bf).toFixed(2)} max ${Math.max(...bf).toFixed(2)}；gasUsedRatio 均值 ${(gr.reduce((x, y) => x + y, 0) / gr.length).toFixed(4)} 最大 ${Math.max(...gr).toFixed(4)}`);
let txs = 0, creates = 0, nb = 0; const txN = [];
for (let i = 0; i < 24; i++) {
  const b = await rpc('eth_getBlockByNumber', [hx(head - i * 300), true]); nb++;
  txs += b.transactions.length; txN.push(b.transactions.length); creates += b.transactions.filter((t) => !t.to).length;
}
console.log(`  抽样 ${nb} 块：交易 ${txs} 笔（每块 ${txN.join(',')}），合约创建 ${creates} 笔`);
console.log(`\n共发请求 ${nreq} 次`);
console.log('UNKNOWN_TOPICS=' + JSON.stringify(unknown));
