// 只读探测：取最近一笔 USDC 转账的收据，验证手续费 = gasUsed × effectiveGasPrice（原生 USDC，18 位小数）
const url = process.argv[2] === "testnet" ? "https://rpc.testnet.arc.io" : "https://rpc.mainnet.arc.io";
const T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const rpc = async (m, p) => { const j = await (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: m, params: p }) })).json(); if (j.error) throw new Error(j.error.message); return j.result; };
const n = parseInt(await rpc("eth_blockNumber", []), 16);
const logs = await rpc("eth_getLogs", [{ fromBlock: "0x" + (n - 30).toString(16), toBlock: "0x" + n.toString(16), address: "0x3600000000000000000000000000000000000000", topics: [T] }]);
for (const l of logs.slice(0, 3)) {
  const r = await rpc("eth_getTransactionReceipt", [l.transactionHash]);
  const b = await rpc("eth_getBlockByNumber", [l.blockNumber, false]);
  const fee = Number(BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice)) / 1e18;
  console.log(l.transactionHash.slice(0, 12), "gasUsed", parseInt(r.gasUsed, 16), "price", BigInt(r.effectiveGasPrice).toString(), "手续费(USDC)", fee, "块时间", new Date(parseInt(b.timestamp, 16) * 1000).toISOString(), "logs", r.logs.length);
}
