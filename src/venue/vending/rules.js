import { isTxHash } from '../rules.js';

export const PERIOD_MS = 60 * 60_000;
export const RANK_MS = 10 * 60_000;
export const QUEUE_MS = 5 * 60_000;
export const ADDRESS = /^0x[\da-f]{40}$/i;
export const MISC = 3;
const order = (a, b) => a.at - b.at || a.block - b.block || a.ref.logIndex - b.ref.logIndex || a.ref.tx.localeCompare(b.ref.tx);
const keyFor = sale => sale.ref.tx + ':' + sale.ref.logIndex;
const blank = () => [null, null, null];
const initialState = { start: null, epoch: null, sales: [], recent: [], assignment: blank(), machines: [],
  seen: new Set(), visits: new Map(), lastByPayee: new Map() };

const SHIRTS = ['#803c4c', '#ad9360', '#627d68', '#7b709c', '#426b83', '#9b6867', '#8c9295', '#586449', '#b994a6'];
const PANTS = ['#282c34', '#53514b', '#35485a', '#635d51', '#504356'];
const SKIN = ['#edc0a1', '#cc9874', '#aa7152', '#89553c', '#603c2d'];
const HAIR = ['#211b24', '#45312a', '#744d3b', '#a28868', '#7c7a82'];

export function customerAppearance(address) {
  // 先混合地址的全部字符，再为每个部件分别取样。
  let hash = 2166136261;
  for (const char of address.toLowerCase()) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash = Math.imul(hash ^ hash >>> 13, 0xc2b2ae35);
  hash = (hash ^ hash >>> 16) >>> 0;
  return {
    shirt: SHIRTS[(hash & 255) % SHIRTS.length],
    pants: PANTS[(hash >>> 8 & 63) % PANTS.length],
    skin: SKIN[(hash >>> 14 & 63) % SKIN.length],
    hair: HAIR[(hash >>> 20 & 63) % HAIR.length],
    height: hash >>> 26 & 1 ? 1.06 : .92,
  };
}

export function machineFor(payee, assignment) {
  const index = assignment.indexOf(payee);
  return index === -1 ? MISC : index;
}

export function queueSize(sales, now) {
  return Math.min(6, Math.max(0, sales.filter(({ at }) => at > now - QUEUE_MS && at <= now).length - 9));
}

export const idleMinutes = (last, now) => Math.max(0, Math.floor((now - last.at) / 60_000));

function saleFrom(event, now) {
  const { kind, payload, block, blockTime, seenAt } = event;
  if (kind !== 'x402') return null;
  const tx = event.ref?.tx ?? event.hash, logIndex = event.ref?.logIndex ?? event.idx;
  const { payer, payee, amount, priceTag, nonce } = payload ?? {};
  if (!isTxHash(tx) || !Number.isSafeInteger(logIndex) || logIndex < 0 || !ADDRESS.test(payer) ||
      !ADDRESS.test(payee) || !Number.isFinite(amount) || amount < 0) return null;
  return { type: 'sale', payer: payer.toLowerCase(), payee: payee.toLowerCase(), amount, priceTag, nonce,
    ref: { tx: tx.toLowerCase(), logIndex }, block, at: blockTime ?? seenAt ?? now,
    reason: 'EIP-3009 授权人与同笔 USDC 转账付款方一致' };
}

function rank(sales) {
  const counts = new Map();
  for (const { payee } of sales) counts.set(payee, (counts.get(payee) ?? 0) + 1);
  return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || (a < b ? -1 : 1));
}

function assign(sales, previous, rerank) {
  const ranked = rank(sales);
  if (rerank) return blank().map((_, index) => ranked[index] ?? null);
  const remaining = ranked.filter(payee => !previous.includes(payee));
  return previous.map(payee => payee ?? remaining.shift() ?? null);
}

export function createVendingRules() {
  return {
    initialState,
    reduce(state = initialState, { events, now }) {
      const start = Math.max(state.start ?? -Infinity, Math.floor(now / PERIOD_MS) * PERIOD_MS);
      const epoch = Math.max(state.epoch ?? -Infinity, Math.floor(now / RANK_MS));
      const samePeriod = start === state.start;
      const seen = new Set(state.seen), visits = new Map(state.visits), lastByPayee = new Map(state.lastByPayee);
      const added = new Map();
      for (const event of events) {
        const sale = saleFrom(event, now);
        if (!sale) continue;
        const key = keyFor(sale);
        if (seen.has(key)) continue;
        seen.add(key);
        visits.set(sale.payer, (visits.get(sale.payer) ?? 0) + 1);
        added.set(key, sale);
        const last = lastByPayee.get(sale.payee);
        if (!last || order(last, sale) <= 0) lastByPayee.set(sale.payee, sale);
      }
      const rows = [...state.recent, ...added.values()].filter(sale => sale.at >= now - PERIOD_MS).sort(order);
      // 回填可能晚于实时记录抵达，按链上顺序修正留存窗口内的熟客次数。
      const before = new Map(visits);
      for (const sale of rows) before.set(sale.payer, before.get(sale.payer) - 1);
      const actions = [];
      const recent = rows.map(sale => {
        const visits = before.get(sale.payer) + 1;
        before.set(sale.payer, visits);
        const resolved = sale.visits === visits ? sale : { ...sale, visits, regular: visits >= 5, newCustomer: visits === 1 };
        if (added.has(keyFor(sale))) actions.push(resolved);
        return resolved;
      });
      const sales = recent.filter(sale => sale.at >= start && sale.at < start + PERIOD_MS);
      const assignment = assign(sales, state.assignment, !samePeriod || epoch !== state.epoch ||
        (actions.length && (!state.sales.length || events.some(event => event.backfilled))));
      const machines = [...assignment, null].map((payee, machine) => ({ machine, payee, sales: [], recent: [], last: null }));
      for (const sale of sales) machines[machineFor(sale.payee, assignment)].sales.push(sale);
      for (const sale of recent) machines[machineFor(sale.payee, assignment)].recent.push(sale);
      for (const sale of lastByPayee.values()) {
        const machine = machines[machineFor(sale.payee, assignment)];
        if (!machine.last || order(machine.last, sale) <= 0) machine.last = sale;
      }
      for (const sale of actions) {
        sale.machine = machineFor(sale.payee, assignment);
        sale.queueSize = queueSize(machines[sale.machine].recent.filter(row => order(row, sale) <= 0), sale.at);
        sale.queue = sale.queueSize > 0;
      }
      return { state: { start, epoch, sales, recent, assignment, machines, seen, visits, lastByPayee }, actions, activity: [...added.values()] };
    },
  };
}
