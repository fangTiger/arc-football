// 解读支付处理器事件里的币种代码、意图协议样例、Gateway BatchProcessed
const RPC='https://rpc.mainnet.arc.io';const sleep=ms=>new Promise(r=>setTimeout(r,ms));let id=0;
async function rpc(m,p,k=6,w=2000){await sleep(350);const j=await (await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method:m,params:p})})).json();if(j.error){if(k&&/rate|limit/i.test(j.error.message)){await sleep(w);return rpc(m,p,k-1,w*2)}throw new Error(JSON.stringify(j.error))}return j.result}
const hx=n=>'0x'+n.toString(16);const head=parseInt(await rpc('eth_blockNumber',[]),16);
const L=await rpc('eth_getLogs',[{address:['0xc1db5b459bbaf9aedb52e71937566856fee67c4a','0x03a13352ef67977d1601ec1276e9bc27c0ee7b75','0x7c7296041a10f9f9f58c50e17ec1866487d41cec'],fromBlock:hx(head-1999),toBlock:hx(head)}]);
const cur={},tok={};let n=0;
for(const l of L){ if(l.address.toLowerCase()==='0xc1db5b459bbaf9aedb52e71937566856fee67c4a'){const w=i=>l.data.slice(2+64*i,2+64*(i+1));const c3=Buffer.from(w(3).slice(0,6),'hex').toString();cur[l.topics[0].slice(0,10)+' '+c3]=(cur[l.topics[0].slice(0,10)+' '+c3]||0)+1;const t='0x'+w(4).slice(24);tok[t]=(tok[t]||0)+1; if(n++<2)console.log('支付样例',l.transactionHash,'amount?',BigInt('0x'+w(5)).toString(),'token',t);}}
console.log('支付处理器 事件+币种',cur,'代币',tok);
const ic=L.filter(l=>l.address.toLowerCase()==='0x03a13352ef67977d1601ec1276e9bc27c0ee7b75');const it={};for(const l of ic)it[l.topics[0].slice(0,10)+' t2='+parseInt(l.topics[2],16)]=(it[l.topics[0].slice(0,10)+' t2='+parseInt(l.topics[2],16)]||0)+1;console.log('意图协议 2000 块',ic.length,it);
const pd=L.filter(l=>l.address.toLowerCase()==='0x7c7296041a10f9f9f58c50e17ec1866487d41cec');console.log('Paid 批量派发 2000 块',pd.length,'条',new Set(pd.map(l=>l.transactionHash)).size,'笔交易');
const b0=await rpc('eth_getBlockByNumber',[hx(head-1999),false]),b1=await rpc('eth_getBlockByNumber',[hx(head),false]);console.log('2000 块分钟数',((parseInt(b1.timestamp,16)-parseInt(b0.timestamp,16))/60).toFixed(1));
