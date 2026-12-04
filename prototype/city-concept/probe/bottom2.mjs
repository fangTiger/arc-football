// 自下而上摸底：多段不带 address 的 eth_getLogs，按「合约 + topic0」统计全链活跃事件（只读、串行、限速退避）
import { keccak256, toHex } from 'viem';
import { writeFileSync } from 'node:fs';
const RPC = 'https://rpc.mainnet.arc.io';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0, nreq = 0;
async function rpc(m, p, k = 8, wait = 2000) {
  await sleep(350); nreq++;
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: m, params: p }) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { error: { message: 'HTTP ' + r.status } }; }
  if (j.error) { if (k && /rate|429|limit/i.test(j.error.message)) { console.error('  限流，退避', wait); await sleep(wait); return rpc(m, p, k - 1, Math.min(wait * 2, 30000)); } throw new Error(m + ' ' + JSON.stringify(j.error).slice(0, 200)); }
  return j.result;
}
const hx = (n) => '0x' + n.toString(16), lc = (s) => s.toLowerCase();
const SEG = Number(process.argv[2] || 12), LEN = Number(process.argv[3] || 60), SPAN = Number(process.argv[4] || 14400);
const head = parseInt(await rpc('eth_blockNumber', []), 16);
const logs = [];
let totalBlocks = 0, maxKB = 0;
for (let i = 0; i < SEG; i++) {
  const to = head - Math.floor(i * SPAN / SEG), fr = to - LEN + 1;
  const r = await rpc('eth_getLogs', [{ fromBlock: hx(fr), toBlock: hx(to) }]);
  const kb = JSON.stringify(r).length / 1024; maxKB = Math.max(maxKB, kb);
  totalBlocks += LEN; logs.push(...r); console.error(`段 ${fr}..${to}: ${r.length} 条 ${kb.toFixed(0)}KB`);
}
const b0 = await rpc('eth_getBlockByNumber', [hx(head - 2000), false]), b1 = await rpc('eth_getBlockByNumber', [hx(head), false]);
const bps = 2000 / (parseInt(b1.timestamp, 16) - parseInt(b0.timestamp, 16));
const mins = totalBlocks / bps / 60;
console.log(`抽样 ${SEG} 段 × ${LEN} 块 = ${totalBlocks} 块（覆盖最近 ${SPAN} 块，约 ${(SPAN / bps / 60).toFixed(0)} 分钟；${bps.toFixed(2)} 块/秒；样本约 ${mins.toFixed(1)} 分钟），共 ${logs.length} 条日志，单段最大 ${maxKB.toFixed(0)}KB`);
const by = {};
for (const l of logs) {
  const k = lc(l.address) + ' ' + (l.topics[0] || 'none') + ' ' + l.topics.length;
  (by[k] ??= { n: 0, tx: new Set(), sample: l }); by[k].n++; by[k].tx.add(l.transactionHash);
}
const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n);
const addrN = {}; for (const l of logs) addrN[lc(l.address)] = (addrN[lc(l.address)] || 0) + 1;
console.log(`不同 合约+topic0+topic数 组合 ${rows.length} 个，不同合约 ${Object.keys(addrN).length} 个`);
const out = rows.slice(0, Number(process.argv[5] || 40)).map(([k, v]) => ({ addr: k.split(' ')[0], topic0: k.split(' ')[1], ntopics: +k.split(' ')[2], n: v.n, tx: v.tx.size, perMin: +(v.n / mins).toFixed(2), sampleTx: v.sample.transactionHash, sampleData: v.sample.data.slice(0, 200), sampleTopics: v.sample.topics }));
writeFileSync(process.argv[6] || 'bottom.json', JSON.stringify({ head, bps, mins, total: logs.length, rows: out }, null, 1));
// 识别合约：代码长度、name()/symbol()/decimals()
const NAME_SEL = '0x06fdde03', SYM = '0x95d89b41', DEC = '0x313ce567';
const dec = (h) => { try { if (!h || h === '0x') return ''; const b = Buffer.from(h.slice(2), 'hex'); if (b.length >= 96) { const len = Number(BigInt('0x' + b.subarray(32, 64).toString('hex'))); return b.subarray(64, 64 + len).toString('utf8'); } return b.toString('utf8').replace(/\0/g, ''); } catch { return '?'; } };
const info = {};
for (const a of [...new Set(out.map((r) => r.addr))].slice(0, Number(process.argv[7] ?? 999))) {
  const code = await rpc('eth_getCode', [a, 'latest']);
  let nm = '', sy = '', de = '';
  try { nm = dec(await rpc('eth_call', [{ to: a, data: NAME_SEL }, 'latest'])); } catch {}
  try { sy = dec(await rpc('eth_call', [{ to: a, data: SYM }, 'latest'])); } catch {}
  try { const d = await rpc('eth_call', [{ to: a, data: DEC }, 'latest']); de = d && d !== '0x' ? String(parseInt(d, 16)) : ''; } catch {}
  info[a] = { codeBytes: (code.length - 2) / 2, name: nm, symbol: sy, decimals: de };
}
for (const r of out) console.log(`${String(r.n).padStart(5)} 条 ${String(r.tx).padStart(5)} 交易 ${String(r.perMin).padStart(7)}/分  ${r.addr} ${r.topic0.slice(0, 10)} t${r.ntopics}  ${JSON.stringify(info[r.addr])}`);
writeFileSync((process.argv[6] || 'bottom.json') + '.info', JSON.stringify(info, null, 1));
console.log('请求数', nreq);
