// 统计主网最近 600 个区块里，每 6 块挑最大 3 笔时的发送方分布
const url = "https://rpc.mainnet.arc.io", T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const rpc = async (m, p) => (await (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: m, params: p }) })).json()).result;
const n = parseInt(await rpc("eth_blockNumber", []), 16);
const logs = await rpc("eth_getLogs", [{ fromBlock: "0x" + (n - 600).toString(16), toBlock: "0x" + n.toString(16), address: "0x3600000000000000000000000000000000000000", topics: [T] }]);
const picks = [];
for (let b = n - 600; b < n; b += 6) {
  const w = logs.filter((l) => { const k = parseInt(l.blockNumber, 16); return k >= b && k < b + 6; }).map((l) => ({ f: "0x" + l.topics[1].slice(26), t: "0x" + l.topics[2].slice(26), a: Number(BigInt(l.data)) / 1e6 }));
  picks.push(...w.sort((x, y) => y.a - x.a).slice(0, 3));
}
const cnt = (k) => { const m = {}; for (const p of picks) m[p[k]] = (m[p[k]] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5); };
console.log("总事件", logs.length, "挑中", picks.length);
console.log("发送方前 5", cnt("f")); console.log("接收方前 5", cnt("t"));
const par = (a) => parseInt(a.slice(-1), 16) % 2;
console.log("发送方末位奇数占比", (picks.filter((p) => p.f !== "0x0000000000000000000000000000000000000000" && par(p.f)).length / picks.length).toFixed(2));
