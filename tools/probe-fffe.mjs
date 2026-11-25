// 看 0xfff…fffe 的 Transfer 事件：金额精度、接收方分布、是否和 0x3600 事件同一笔交易
const url = "https://rpc.mainnet.arc.io", T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const rpc = async (m, p) => (await (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: m, params: p }) })).json()).result;
const n = parseInt(await rpc("eth_blockNumber", []), 16);
const logs = await rpc("eth_getLogs", [{ fromBlock: "0x" + (n - 200).toString(16), toBlock: "0x" + n.toString(16), topics: [T] }]);
const fe = logs.filter((l) => l.address.endsWith("fffffffe")), us = logs.filter((l) => l.address === "0x3600000000000000000000000000000000000000");
const to = {}; for (const l of fe) to[l.topics[2]] = (to[l.topics[2]] || 0) + 1;
console.log("fffe 接收方前 5:", Object.entries(to).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, c]) => [a.slice(26), c]));
console.log("fffe 金额样本(按 18 位):", fe.slice(0, 6).map((l) => Number(BigInt(l.data)) / 1e18));
console.log("fffe topics 长度:", fe[0].topics.length, "from 样本:", fe.slice(0, 3).map((l) => l.topics[1].slice(26)));
const usTx = new Set(us.map((l) => l.transactionHash)), feTx = new Set(fe.map((l) => l.transactionHash));
console.log("USDC 事件交易数", usTx.size, "其中也有 fffe 事件的", [...usTx].filter((h) => feTx.has(h)).length, "fffe 交易数", feTx.size);
// 每块 fffe 事件是否等于交易数（手续费？）
const b = await rpc("eth_getBlockByNumber", ["0x" + (n - 5).toString(16), true]);
const bl = logs.filter((l) => parseInt(l.blockNumber, 16) === n - 5 && l.address.endsWith("fffffffe"));
console.log("区块", n - 5, "交易数", b.transactions.length, "fffe 事件", bl.length, "miner", b.miner);
// 同一笔交易里两种事件的金额对比
const h = [...usTx].find((x) => feTx.has(x));
if (h) { console.log("同一笔交易", h.slice(0, 12)); for (const l of logs.filter((l) => l.transactionHash === h)) console.log(" ", l.address.slice(0, 8), l.topics[1].slice(26, 32), "->", l.topics[2].slice(26, 32), l.address.endsWith("fffe") ? Number(BigInt(l.data)) / 1e18 : Number(BigInt(l.data)) / 1e6); }
