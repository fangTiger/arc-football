import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { CITY_WHALE_THRESHOLDS, NETS, TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG, ZERO } from '../../src/config.js';
import { output } from './common.mjs';

export const production = 'https://nightcity.captain-dock.xyz';
const hour = 3600;
const hex = value => '0x' + value.toString(16);
let nextRequest = 0;

async function rpc(method, params = []) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await delay(Math.max(0, nextRequest - Date.now()));
    nextRequest = Date.now() + 1150;
    const response = await fetch(NETS.mainnet.rpc, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 429 && attempt < 2) {
      const backoff = Number(response.headers.get('retry-after')) || 4 * (attempt + 1);
      if (backoff > 30) throw new Error('主网 RPC 请求暂停超过 30 秒');
      nextRequest = Date.now() + backoff * 1000;
      await response.body?.cancel();
      continue;
    }
    if (!response.ok) throw new Error(`主网 RPC HTTP ${response.status}（${method}）`);
    const answer = await response.json();
    if (answer.error) throw new Error(method + '：' + answer.error.message);
    return answer.result;
  }
}

export async function discoverContracts({ includeContracts = true } = {}) {
  const head = await rpc('eth_getBlockByNumber', ['latest', false]);
  const end = Number(head.number);
  const cutoff = Number(head.timestamp) - hour;
  let low = Math.max(0, end - 20_000), high = end;
  // 主网出块速度会变化，以链头和区块时间准确截取一小时。
  while (low && Number((await rpc('eth_getBlockByNumber', [hex(low), false])).timestamp) >= cutoff) low = Math.floor(low * .99);
  while (high - low > 1) {
    const mid = Math.floor((high + low) / 2);
    const block = await rpc('eth_getBlockByNumber', [hex(mid), false]);
    if (Number(block.timestamp) < cutoff) low = mid;
    else high = mid;
  }
  const count = new Map();
  const minuteCounts = Array(60).fill(0);
  let biggest;
  let transfers = 0;
  async function scan(from, to) {
    let logs;
    try {
      logs = await rpc('eth_getLogs', [{ address: USDC_NATIVE_LOG, topics: [TRANSFER_TOPIC],
        fromBlock: hex(from), toBlock: hex(to) }]);
    } catch (error) {
      if (to - from < 16 || !/limit|range|size|too many|413|timeout|exceed/i.test(error.message)) throw error;
      const mid = Math.floor((from + to) / 2);
      await scan(from, mid);
      await scan(mid + 1, to);
      return;
    }
    for (const { removed, topics, data, blockNumber, blockTimestamp } of logs) {
      if (removed || !/^0x[\da-f]{64}$/i.test(topics?.[1]) || !/^0x[\da-f]{64}$/i.test(topics?.[2])) continue;
      const fromAddress = '0x' + topics[1].slice(-40).toLowerCase();
      const toAddress = '0x' + topics[2].slice(-40).toLowerCase();
      if (fromAddress === toAddress) continue;
      transfers++;
      const minute = Math.min(59, Math.floor((Number(blockTimestamp) - cutoff) / 60));
      if (minute >= 0 && minute < 60) minuteCounts[minute]++;
      if (fromAddress !== ZERO && toAddress !== ZERO && /^0x[\da-f]+$/i.test(data)) {
        const raw = BigInt(data);
        if (raw > (biggest?.raw ?? 0n)) biggest = { raw, blockNumber, blockTimestamp };
      }
      for (const address of [fromAddress, toAddress]) {
        if (address !== ZERO && address !== USDC && address !== USDC_NATIVE_LOG) {
          count.set(address, (count.get(address) ?? 0) + 1);
        }
      }
    }
  }
  const step = 360;
  for (let start = high; start <= end; start += step) await scan(start, Math.min(end, start + step - 1));
  const ranked = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const contracts = [];
  // 只输出已确认有部署字节码的合约，跳过外部钱包的 EIP-7702 委派标记。
  for (let i = 0; includeContracts && i < ranked.length && i < 64 && contracts.length < 3; i++) {
    const [address, count] = ranked[i];
    const code = await rpc('eth_getCode', [address, head.number]);
    if (/^0x(?:[\da-f]{2})+$/i.test(code) && !/^0xef0100[\da-f]{40}$/i.test(code)) {
      contracts.push({ address, count, bytecodeBytes: (code.length - 2) / 2 });
    }
  }
  if (includeContracts && !contracts.length) throw new Error('没有从近一小时转账中确认可用合约');
  const fromMs = cutoff * 1000, toMs = Number(head.timestamp) * 1000;
  let curve;
  if (biggest) {
    const block = biggest.blockTimestamp ? biggest : {
      blockTimestamp: (await rpc('eth_getBlockByNumber', [biggest.blockNumber, false])).timestamp,
    };
    const at = Number(block.blockTimestamp) * 1000;
    const amount = Number(biggest.raw) / 1e18;
    const whale = amount >= CITY_WHALE_THRESHOLDS.blue;
    const minutes = minuteCounts.map(count => ({ counts: count ? { stadium: count } : {}, events: [] }));
    minutes[Math.min(59, Math.floor((at - fromMs) / 60_000))].events.push({
      at, amount, place: whale ? 'lighthouse' : 'stadium', kind: whale ? 'whale' : 'usdc.transfer',
      tier: amount >= 1500 ? 'major' : 'medium',
    });
    curve = { version: 1, net: 'mainnet', scope: 'curve', generatedAt: Date.now(), fromMs, toMs,
      sampled: true, promoSource: 'usdc-rpc', minutes };
  }
  return { fromBlock: high, toBlock: end, from: new Date(fromMs).toISOString(),
    to: new Date(toMs).toISOString(), transfers, contracts, curve };
}

export async function activityOrder(page, venues) {
  const activity = await page.evaluate(async ids => {
    const read = async venue => {
      const query = venue === 'curve' ? 'curve=' : 'venue=' + venue;
      const response = await fetch('/api/recent?' + query, { signal: AbortSignal.timeout(11_000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    };
    const settled = await Promise.allSettled(['curve', ...ids.filter(id => id !== 'stadium')].map(read));
    const curve = settled[0].value;
    const cutoff = Date.now() - 600_000;
    const snapshots = Object.fromEntries(ids.filter(id => id !== 'stadium').map((id, i) => [id, settled[i + 1].value]));
    return ids.map(venue => {
      const snapshot = snapshots[venue];
      const accepts = venue === 'agents' ? event => event.kind === 'agentRegistration' : () => true;
      if (snapshot?.coverage?.toMs > cutoff && Array.isArray(snapshot.events)) {
        return { venue, count: snapshot.events.filter(event => accepts(event) && (event.blockTime ?? event.at) >= cutoff).length,
          source: '场所近期快照', partial: snapshot.coverage.fromMs > cutoff || Boolean(snapshot.partial),
          coverageMinutes: snapshot.coverage.minutes };
      }
      const minutes = curve?.minutes?.filter((_, i) => curve.fromMs + (i + 1) * 60_000 > cutoff);
      if (minutes?.length && (!curve.promoSource || venue === 'stadium')) return { venue,
        count: minutes.reduce((sum, item) => sum + (item.counts[venue] ?? 0), 0),
        source: '近期曲线', partial: venue === 'stadium' || venue === 'vending' || Boolean(curve.partial) };
      return { venue, count: null, reason: '近十分钟覆盖不可用' };
    });
  }, venues);
  return activity.sort((a, b) => (b.count ?? -1) - (a.count ?? -1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await discoverContracts();
  const { curve, ...ranking } = result;
  if (curve) writeFileSync(join(output, 's7-rpc-curve.json'), JSON.stringify(curve, null, 2) + '\n');
  writeFileSync(join(output, 's8-contracts.json'), JSON.stringify(ranking, null, 2) + '\n');
  console.log(JSON.stringify(ranking, null, 2));
}
