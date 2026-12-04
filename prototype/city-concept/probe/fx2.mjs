// 按交易分组 FxEscrow 的 USDC/EURC 流出，看能否算出成交汇率
const RPC='https://rpc.mainnet.arc.io',USDC='0x3600000000000000000000000000000000000000',EURC='0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1',FX='0xe2e5f173576b513d994073ccbdacbe027d43dfe6',T='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));let id=0;
async function rpc(m,p,k=6){await sleep(300);const j=await (await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method:m,params:p})})).json();if(j.error){if(k&&/rate/.test(j.error.message)){await sleep(3000);return rpc(m,p,k-1)}throw new Error(JSON.stringify(j.error))}return j.result}
const hx=n=>'0x'+n.toString(16),a=t=>'0x'+t.slice(26),amt=d=>Number(BigInt(d))/1e6,pad='0x'+'0'.repeat(24)+FX.slice(2);
const head=parseInt(await rpc('eth_blockNumber',[]),16),from=head-7200;
const out=[];for(const tok of [USDC,EURC])for(let s=from;s<=head;s+=2000)out.push(...(await rpc('eth_getLogs',[{address:tok,topics:[T,pad],fromBlock:hx(s),toBlock:hx(Math.min(head,s+1999))}])).map(l=>({...l,tok})));
const by={};for(const l of out)(by[l.transactionHash]??=[]).push(l);
let n=0;for(const [h,ls] of Object.entries(by)){const u=ls.filter(l=>l.tok===USDC),e=ls.filter(l=>l.tok===EURC);console.log(h.slice(0,12),'USDC出',u.map(l=>amt(l.data).toFixed(2)+'→'+a(l.topics[2]).slice(0,8)).join(' '),'| EURC出',e.map(l=>amt(l.data).toFixed(2)+'→'+a(l.topics[2]).slice(0,8)).join(' '));if(++n>=10)break}
// 看一个结算交易里 FxEscrow 自身事件的 id
const h=Object.keys(by)[0];const r=await rpc('eth_getTransactionReceipt',[h]);console.log('\n该交易 FxEscrow 事件:',r.logs.filter(l=>l.address.toLowerCase()===FX).map(l=>l.topics[0].slice(0,10)+' id='+parseInt(l.topics[1],16)));
const tx=await rpc('eth_getTransactionByHash',[h]);console.log('调用选择器',tx.input.slice(0,10),'发起方',tx.from);
