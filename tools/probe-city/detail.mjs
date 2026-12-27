// 细项摸底：CCTP 域分布、cirBTC 集中度、巨鲸分档、x402 量、新地址识别成本、DEX 池代币、8004 信誉反馈（只读、串行）
import { keccak256, toHex } from 'viem';
const RPC = 'https://rpc.mainnet.arc.io';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0, nreq = 0;
async function rpc(m, p, k = 8, wait = 2000) {
  await sleep(330); nreq++;
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: m, params: p }) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { error: { message: 'HTTP ' + r.status } }; }
  if (j.error) { if (k && /rate|429|limit/i.test(j.error.message)) { console.error('  限流，退避', wait); await sleep(wait); return rpc(m, p, k - 1, Math.min(wait * 2, 30000)); } throw new Error(m + ' ' + JSON.stringify(j.error).slice(0, 200)); }
  return j.result;
}
const hx = (n) => '0x' + n.toString(16), a = (t) => '0x' + t.slice(26), lc = (s) => s.toLowerCase();
const K = (s) => keccak256(toHex(s));
const T = K('Transfer(address,address,uint256)'), U = '0x3600000000000000000000000000000000000000';
const head = parseInt(await rpc('eth_blockNumber', []), 16);
async function logs(q, from, to, step) { const o = []; for (let s = from; s <= to; s += step) o.push(...await rpc('eth_getLogs', [{ ...q, fromBlock: hx(s), toBlock: hx(Math.min(to, s + step - 1)) }])); return o; }
const word = (d, i) => BigInt('0x' + d.slice(2 + 64 * i, 2 + 64 * (i + 1)));
const DOM = { 0: 'Ethereum', 1: 'Avalanche', 2: 'OP', 3: 'Arbitrum', 5: 'Solana', 6: 'Base', 7: 'Polygon', 10: 'Unichain', 11: 'Linea', 12: 'Codex', 13: 'Sonic', 14: 'World Chain', 16: 'Sei', 17: 'BNB', 18: 'XDC', 19: 'HyperEVM', 21: 'Ink', 22: 'Plume', 26: 'Arc' };

// 1) CCTP 7200 块：去向 / 来源域
const W = 7200;
const dfb = await logs({ address: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d', topics: [K('DepositForBurn(address,uint256,address,bytes32,uint32,bytes32,bytes32,uint256,uint32,bytes)')] }, head - W, head, 2000);
const mr = await logs({ address: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64', topics: [K('MessageReceived(address,uint32,bytes32,bytes32,uint32,bytes)')] }, head - W, head, 2000);
const mw = await logs({ address: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d', topics: [K('MintAndWithdraw(address,uint256,address,uint256)')] }, head - W, head, 2000);
const dst = {}; let outSum = 0; for (const l of dfb) { const amt = Number(word(l.data, 0)) / 1e6, d = Number(word(l.data, 2)); outSum += amt; dst[DOM[d] || d] = (dst[DOM[d] || d] || 0) + 1; }
const src = {}; for (const l of mr) { const d = Number(word(l.data, 0)); src[DOM[d] || d] = (src[DOM[d] || d] || 0) + 1; }
const inSum = mw.reduce((s, l) => s + Number(word(l.data, 0)) / 1e6, 0);
console.log(`[CCTP ${W} 块] 转出 DepositForBurn ${dfb.length} 笔 ${outSum.toFixed(0)} USDC，去向`, dst);
console.log(`  转入 MessageReceived ${mr.length}，MintAndWithdraw ${mw.length} 笔 ${inSum.toFixed(0)} USDC，来源`, src);

// 2) USDC 全量 Transfer 7200 块：巨鲸分档、新地址候选
const ut = await logs({ address: U, topics: [T] }, head - W, head, 1500);
const v = ut.map((l) => Number(BigInt(l.data)) / 1e6).sort((x, y) => x - y), q = (p) => v[Math.floor(p * (v.length - 1))];
console.log(`\n[USDC ${W} 块] Transfer ${ut.length} 笔；p50 ${q(.5).toFixed(2)} p90 ${q(.9).toFixed(0)} p99 ${q(.99).toFixed(0)} p99.9 ${q(.999).toFixed(0)} max ${q(1).toFixed(0)}`);
for (const th of [10000, 50000, 100000, 1000000, 10000000]) console.log(`  ≥${th}: ${v.filter((x) => x >= th).length} 笔`);
const addrs = new Set(ut.flatMap((l) => [a(l.topics[1]), a(l.topics[2])]));
console.log(`  不同地址 ${addrs.size}`);

// 3) x402 型 AuthorizationUsed 7200 块
const au = await logs({ address: U, topics: [K('AuthorizationUsed(address,bytes32)')] }, head - W, head, 2000);
console.log(`\n[AuthorizationUsed ${W} 块] ${au.length} 次，付款人 ${new Set(au.map((l) => a(l.topics[1]))).size}`);

// 4) cirBTC 集中度 2000 块
const cb = await logs({ address: '0x171A4217b86A807A64eB94757Db6849fb4bDbAA0', topics: [T] }, head - 2000, head, 2000);
const cc = {}; for (const l of cb) for (const x of [a(l.topics[1]), a(l.topics[2])]) cc[x] = (cc[x] || 0) + 1;
const ctop = Object.entries(cc).sort((x, y) => y[1] - x[1]).slice(0, 5);
console.log(`\n[cirBTC 2000 块] ${cb.length} 笔，地址 ${Object.keys(cc).length}，最常见：`, ctop.map(([k, n]) => k.slice(0, 10) + ':' + n).join(' '));

// 5) DEX 池代币
const call = async (to, data) => { try { return await rpc('eth_call', [{ to, data }, 'latest']); } catch { return '0x'; } };
const sym = async (t) => { const h = await call(t, '0x95d89b41'); try { const b = Buffer.from(h.slice(2), 'hex'); const n = Number(BigInt('0x' + b.subarray(32, 64).toString('hex'))); return b.subarray(64, 64 + n).toString(); } catch { return '?'; } };
for (const p of ['0x82916bee18fcef517b26c72d7cb5f13694e1db41', '0x86a68d86465bcf19779454e1b4d31368740503c7', '0xad5eea00214715cce97cdc4d0d13e9ee2b57eace', '0x61c4789c'.padEnd(42, '0')].slice(0, 3)) {
  const t0 = '0x' + (await call(p, '0x0dfe1681')).slice(26), t1 = '0x' + (await call(p, '0xd21220a7')).slice(26), fee = parseInt(await call(p, '0xddca3f43'), 16);
  console.log(`  池 ${p.slice(0, 10)}: ${await sym(t0)} / ${await sym(t1)} fee ${fee}`);
}
for (const t of ['0xa3ff45e50be5b11b63788db1dcbb1b5a2c5d7ea0', '0x10dedcbc9601aec2a941edbb4d13fca7fc820f38']) console.log('  代币', t.slice(0, 10), await sym(t));

// 6) 新地址识别成本：抽样最近 USDC 接收方，查转账前一块的 nonce 与余额
const recent = ut.slice(-400); const seen = new Set(); let tested = 0, fresh = 0, archiveOk = true;
for (const l of recent.reverse()) {
  const to = a(l.topics[2]); if (seen.has(to) || /^0x0+$/.test(to)) continue; seen.add(to);
  const bn = parseInt(l.blockNumber, 16) - 1;
  try {
    const [n, bal] = [await rpc('eth_getTransactionCount', [to, hx(bn)]), await rpc('eth_getBalance', [to, hx(bn)])];
    tested++; if (BigInt(n) === 0n && BigInt(bal) === 0n) fresh++;
  } catch (e) { archiveOk = false; console.log('  历史状态查询失败', e.message.slice(0, 100)); break; }
  if (tested >= 30) break;
}
console.log(`\n[新地址] 抽样 ${tested} 个接收方，转账前 nonce=0 且余额=0 的 ${fresh} 个；历史状态可查 ${archiveOk}`);

// 7) ERC-8004 信誉反馈 30000 块
const fb = await logs({ address: '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63' }, head - 30000, head, 10000);
const ft = {}; for (const l of fb) ft[l.topics[0].slice(0, 10)] = (ft[l.topics[0].slice(0, 10)] || 0) + 1;
const b0 = await rpc('eth_getBlockByNumber', [hx(head - 30000), false]), b1 = await rpc('eth_getBlockByNumber', [hx(head), false]);
console.log(`\n[Reputation 30000 块 ≈ ${((parseInt(b1.timestamp, 16) - parseInt(b0.timestamp, 16)) / 3600).toFixed(1)} 小时] ${fb.length} 条`, ft);
console.log('请求数', nreq);
