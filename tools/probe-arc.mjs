// 只读探测：Arc 主网/测试网的出块速度、交易量、USDC Transfer 事件和 CORS
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const USDC = "0x3600000000000000000000000000000000000000";
async function rpc(url, method, params) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", origin: "https://example.com" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  return { cors: r.headers.get("access-control-allow-origin"), j: await r.json() };
}
for (const url of ["https://rpc.mainnet.arc.io", "https://rpc.testnet.arc.io"]) {
  const { cors, j } = await rpc(url, "eth_blockNumber", []);
  const n = parseInt(j.result, 16);
  const b1 = (await rpc(url, "eth_getBlockByNumber", ["0x" + n.toString(16), false])).j.result;
  const b0 = (await rpc(url, "eth_getBlockByNumber", ["0x" + (n - 100).toString(16), false])).j.result;
  const dt = (parseInt(b1.timestamp, 16) - parseInt(b0.timestamp, 16)) / 100;
  // 最近 100 个区块的交易数
  let txs = 0; for (let k = 0; k < 20; k++) { const b = (await rpc(url, "eth_getBlockByNumber", ["0x" + (n - k).toString(16), false])).j.result; txs += b.transactions.length; }
  const logs = (await rpc(url, "eth_getLogs", [{ fromBlock: "0x" + (n - 200).toString(16), toBlock: "0x" + n.toString(16), topics: [TRANSFER] }])).j;
  const all = logs.result || [];
  const usdc = all.filter((l) => l.address.toLowerCase() === USDC);
  const byAddr = {}; for (const l of all) byAddr[l.address.toLowerCase()] = (byAddr[l.address.toLowerCase()] || 0) + 1;
  const top = Object.entries(byAddr).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const amts = usdc.map((l) => Number(BigInt(l.data)) / 1e6).sort((a, b) => b - a);
  const senders = new Set(usdc.map((l) => l.topics[1])), recv = new Set(usdc.map((l) => l.topics[2]));
  console.log(JSON.stringify({ url, cors, block: n, 平均出块秒: dt, 近20块交易数: txs, 近200块Transfer事件: all.length, 其中USDC: usdc.length,
    最大几笔USDC: amts.slice(0, 5), 中位数: amts[Math.floor(amts.length / 2)], 发送方数: senders.size, 接收方数: recv.size, 合约排行: top, err: logs.error }, null, 1));
}
