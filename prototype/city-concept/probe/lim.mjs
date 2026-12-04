// 探测 eth_getLogs 过滤条件上限：地址数 × topic0 数
const RPC='https://rpc.mainnet.arc.io';const sleep=ms=>new Promise(r=>setTimeout(r,ms));let id=0;
async function rpc(m,p){await sleep(450);const j=await (await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method:m,params:p})})).json();return j}
const hx=n=>'0x'+n.toString(16);const head=parseInt((await rpc('eth_blockNumber',[])).result,16);
const A=n=>Array.from({length:n},(_,i)=>'0x'+(i+1).toString(16).padStart(40,'0'));const T=n=>Array.from({length:n},(_,i)=>'0x'+(i+1).toString(16).padStart(64,'0'));
for(const [a,t] of [[1,11],[20,10]]){const f={fromBlock:hx(head-5),toBlock:hx(head)};if(a)f.address=A(a);f.topics=[T(t)];const j=await rpc('eth_getLogs',[f]);console.log(`地址 ${a} × topic0 ${t}:`,j.error?j.error.message:'OK')}
