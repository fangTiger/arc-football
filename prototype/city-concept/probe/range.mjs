// 测试公共 RPC 对地址数组 getLogs 的区块范围上限
const RPC='https://rpc.mainnet.arc.io';const sleep=ms=>new Promise(r=>setTimeout(r,ms));let id=0;
async function rpc(m,p){await sleep(400);const j=await (await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method:m,params:p})})).json();return j}
const hx=n=>'0x'+n.toString(16);
const A=['0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1','0xe2E5F173576B513d994073CCbDaCBE027d43DFe6','0x77777777Dcc4d5A8B6E418Fd04D8997ef11000eE','0x2222222d7164433c4C09B0b0D809a9b52C04C205','0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d','0x81D40F21F12A8F0E3252Bccb954D722d4c464B64','0x171A4217b86A807A64eB94757Db6849fb4bDbAA0','0x8004BAa17C55a88189AE136b182e5fdA19dE9b63','0x5294E9927c3306DcBaDb03fe70b92e01cCede505','0x8a5D989Bbb96929F689B0200f435f53dA42bF490'];
const head=parseInt((await rpc('eth_blockNumber',[])).result,16);
for(const [na,r] of [[1,2000],[1,10000],[2,2000],[3,2000],[5,2000],[10,2000],[10,1000],[10,500],[10,200],[20,200],[1,1000]]){
  const addr=A.slice(0,Math.min(na,A.length)).concat(na>10?Array.from({length:na-10},(_,i)=>'0x'+(i+1).toString(16).padStart(40,'0')):[]);
  const j=await rpc('eth_getLogs',[{address:addr,fromBlock:hx(head-r+1),toBlock:hx(head)}]);
  console.log(`地址 ${na} 范围 ${r}:`, j.error?JSON.stringify(j.error):`OK ${j.result.length} 条`);
}
// USDC 单地址带 topic 的范围
for (const r of [30,500,2000]) { const j=await rpc('eth_getLogs',[{address:'0x3600000000000000000000000000000000000000',topics:['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'],fromBlock:hx(head-r+1),toBlock:hx(head)}]); console.log('USDC Transfer 范围',r, j.error?JSON.stringify(j.error):`OK ${j.result.length} 条 ${(JSON.stringify(j.result).length/1024).toFixed(0)}KB`); }
// USDC + 其他地址合并、30 块
const j=await rpc('eth_getLogs',[{address:['0x3600000000000000000000000000000000000000',...A],fromBlock:hx(head-29),toBlock:hx(head)}]); console.log('USDC+10 地址 30 块（无 topic 过滤）', j.error?JSON.stringify(j.error):`OK ${j.result.length} 条 ${(JSON.stringify(j.result).length/1024).toFixed(0)}KB`);
