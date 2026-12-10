import { eventKey } from '../hourly.js';
import { bus } from '../../bus.js';
import { REGISTRY, ROLES } from '../../city/registry.js';
import { V4_MANAGER } from '../bazaar/filters.js';
import { shortAddress } from '../log-fields.js';
import { TOKENS } from '../venue-tokens.js';
import { MAX_ERC20, MAX_PERMIT2 } from './approval.js';

export const SHIFT_MS = 30 * 60_000;
const HINT_MS = 10_000, MAX_WALL = 300;
const EMPTY_POOLS = new Set();
export const KEY_GUIDE = '可在区块浏览器查看授权人、代币合约和授权额度。若需撤销授权，请通过你信任的钱包或工具核对并撤销相应授权。';
const SAFETY_TIP = '无限额度允许被授权方持续使用额度。请定期在区块浏览器查看授权，只保留所需额度。';
const emptyShift = start => ({ start, made: 0, unlimited: 0, recycled: 0, spenders: new Map(), blocks: null });

export function keyTeeth(amount) {
  // (n − 1) 的十进制长度在十的整数次幂处给出精确的向上取整结果。
  return amount <= 1n ? 1 : Math.min(12, (amount - 1n).toString().length);
}

export function createKeysRules({ net } = {}) {
  const key = net?.key ?? 'mainnet';
  const contracts = REGISTRY[key]?.contracts ?? {}, roles = ROLES[key] ?? {};
  const initialState = { seen: new Set(), shift: emptyShift(null), wall: [], recent: [], topSpenders: [], lastHintAt: -Infinity, safetyTip: null };

  const roleOf = (address, v3) => {
    const known = contracts[address];
    return (known?.role === 'fx' ? 'FxEscrow' : known?.symbol ?? known?.role) ?? roles[address]?.name
      ?? (address === V4_MANAGER ? '池管理器' : v3 ? 'v3 池子' : null);
  };

  function reduce(state = initialState, { events, now, knownPools = EMPTY_POOLS }) {
    const start = Math.floor(now / SHIFT_MS) * SHIFT_MS;
    const sameShift = state.shift.start === start;
    const shift = sameShift ? { ...state.shift, spenders: new Map(state.shift.spenders) } : emptyShift(start);
    const seen = events.length ? new Set(state.seen) : state.seen;
    const actions = [], made = [];
    let lastHintAt = state.lastHintAt;
    for (const event of events) {
      const key = eventKey(event);
      if (seen.has(key)) continue;
      seen.add(key);
      const { spender, token, amount, permit2, at, block, expiration } = event;
      const max = permit2 ? MAX_PERMIT2 : MAX_ERC20;
      const decimals = TOKENS[token]?.decimals;
      const unlimited = amount === max || (decimals != null && amount > 10n ** BigInt(12 + decimals));
      const type = amount === 0n ? 'recycle' : unlimited ? 'master' : 'grind';
      const teeth = keyTeeth(amount);
      const v3 = knownPools.has(spender);
      const role = roleOf(spender, v3);
      const action = { ...event, type, teeth, role, tokenLabel: TOKENS[token]?.symbol ?? shortAddress(token), ring: token,
        hourglassEmpty: permit2 && (expiration === 0 || expiration <= now / 1000),
        reason: type === 'recycle' ? '额度为零，回收钥匙' : type === 'master' ? '额度等于授权类型的上限，磨出万能钥匙'
          : `额度 ${amount} 的十进制数量级向上取整，限制为 1–12 齿，得 ${teeth} 齿` };
      const hint = contracts[spender]?.role === 'fx' ? { place: 'fx' }
        : v3 || spender === V4_MANAGER ? { place: 'bazaar', pool: spender } : null;
      if (hint && now - lastHintAt >= HINT_MS) {
        action.hint = hint;
        lastHintAt = now;
      }
      actions.push(action);
      if (type !== 'recycle') made.push(action);
      if (at < start || at >= start + SHIFT_MS) continue;
      if (type === 'recycle') shift.recycled++;
      else {
        shift.made++;
        if (type === 'master') shift.unlimited++;
        shift.spenders.set(spender, (shift.spenders.get(spender) ?? 0) + 1);
      }
      shift.blocks = shift.blocks ? [Math.min(shift.blocks[0], block), Math.max(shift.blocks[1], block)] : [block, block];
    }
    const topSpenders = [...shift.spenders].map(([address, count]) => ({
      address, count, role: roleOf(address, knownPools.has(address)),
    })).sort((a, b) => b.count - a.count || a.address.localeCompare(b.address)).slice(0, 8);
    return { actions, state: { seen: seen.size > 4096 ? new Set([...seen].slice(-4096)) : seen, shift, topSpenders, lastHintAt, wall: [...state.wall, ...made].slice(-MAX_WALL),
      recent: [...(sameShift ? state.recent : []), ...actions].slice(-50), safetyTip: shift.unlimited ? SAFETY_TIP : null } };
  }
  return { initialState, reduce };
}

export function publishKeyHints(actions, emit = bus.emit) {
  for (const { hint } of actions) if (hint) emit('keys.hint', hint);
}

export function describeKey(action, net, now = Date.now()) {
  const { owner, tokenLabel, spender, role, amount, type, expiration, permit2, ref } = action;
  return { owner, token: tokenLabel, spender, role, amount: type === 'master' ? '无限' : String(amount), expiration,
    hourglassEmpty: permit2 && (expiration === 0 || expiration <= now / 1000),
    tx: ref.tx, explorer: net.tx + ref.tx, guide: KEY_GUIDE };
}
