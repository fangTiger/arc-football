// 找出地址数 × 区块范围的上限
const RPC='https://rpc.mainnet.arc.io';const sleep=ms=>new Promise(r=>setTimeout(r,ms));let id=0;
async function rpc(m,p){await sleep(400);return (await (await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method:m,params:p})})).json())}
const hx=n=>'0x'+n.toString(16);const head=parseInt((await rpc('eth_blockNumber',[])).result,16);
const A=n=>Array.from({length:n},(_,i)=>'0x'+(i+1).toString(16).padStart(40,'0'));
for(const [na,r] of [[16,2000],[20,2000],[21,2000],[25,2000],[32,1000],[32,500],[32,100],[32,30],[50,30],[100,30]]){const j=await rpc('eth_getLogs',[{address:A(na),fromBlock:hx(head-r+1),toBlock:hx(head)}]);console.log(`地址 ${na} 范围 ${r}:`,j.error?JSON.stringify(j.error):'OK')}
