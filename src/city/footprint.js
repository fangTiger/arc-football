import { ZERO } from '../config.js';
import { REGISTRY } from './registry.js';
import { V4_MANAGER } from '../venue/bazaar/filters.js';
import { GOLD_POOLS } from '../venue/gold/filters.js';
import { POST_CONTRACTS } from '../venue/post/filters.js';

const rolePlace = { cctp: 'bridge', gateway: 'vault', fx: 'fx' };
const mainnetPlaces = new Map([
  [V4_MANAGER, 'bazaar'],
  ...GOLD_POOLS.map(addr => [addr, 'gold']),
  ...Object.values(POST_CONTRACTS).map(addr => [addr, 'post']),
]);
const directions = ['sent', 'received'];
const emptyTotal = () => ({ count: 0, amountRaw: 0n });
const usdcScale = 1e6;

/** 由交易对手方识别地图上的场所。 */
export function addressPlace(addr, net) {
  if (addr === ZERO) return 'mint';
  const registry = REGISTRY[net.key];
  const role = registry?.bridge?.contracts[addr]?.role ?? registry?.contracts[addr]?.role;
  return rolePlace[role] ?? (net.key === 'mainnet' ? mainnetPlaces.get(addr) : undefined) ?? 'stadium';
}

export function watchPlace(target, other, net) {
  const primary = addressPlace(target, net);
  return primary === 'stadium' ? addressPlace(other, net) : primary;
}

/** 按查地址累计器的方向口径，把已读 USDC 往来归到城市场所。 */
export function footprint(counterparties, net, center) {
  const places = new Map();
  for (const party of counterparties) {
    const { addr, last } = party;
    // 累计器的对手方列表里含中心地址自己（自转），不算任何场所。
    if (addr === center) continue;

    // 零地址代表铸造与销毁，两者沿用累计器相对于中心地址的转入和转出方向。
    const id = addressPlace(addr, net);
    if (!places.has(id)) places.set(id, { id, sent: emptyTotal(), received: emptyTotal(), lastBlock: last, parties: [] });
    const place = places.get(id);
    for (const direction of directions) {
      const total = party[direction];
      place[direction].count += total.count;
      place[direction].amountRaw += BigInt(total.amountRaw ?? Math.round(total.amount * usdcScale));
    }
    place.lastBlock = Math.max(place.lastBlock, last);
    place.parties.push(addr);
  }
  const output = ({ count, amountRaw }) => ({ count, amount: Number(amountRaw) / usdcScale });
  return [...places.values()]
    .sort((a, b) => Number(a.id === 'stadium') - Number(b.id === 'stadium') || b.lastBlock - a.lastBlock)
    .map(place => ({ ...place, sent: output(place.sent), received: output(place.received) }));
}
