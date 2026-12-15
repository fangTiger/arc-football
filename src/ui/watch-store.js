import { bus } from '../bus.js';
import { ZERO } from '../config.js';
import { watchKey } from './watch-key.js';

export { watchKey };
export const WATCH_LIMIT = 10;
export const NOTE_LIMIT = 48;
const returnDelay = 10 * 60_000;
const uint = n => Number.isSafeInteger(n) && n >= 0;
const normalize = value => typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value) ? value.toLowerCase() : '';
const cleanNote = value => typeof value === 'string' ? [...value.trim()].slice(0, NOTE_LIMIT).join('') : '';

function decode(value, now) {
  const addresses = new Map();
  for (const row of Array.isArray(value?.addresses) ? value.addresses : []) {
    const address = normalize(row?.address);
    if (!address || address === ZERO || addresses.has(address)) continue;
    addresses.set(address, { address, note: cleanNote(row.note) });
    if (addresses.size === WATCH_LIMIT) break;
  }
  const { at, block } = value?.exit ?? {};
  return {
    addresses: [...addresses.values()],
    exit: uint(at) && at <= now ? { at, block: uint(block) ? block : null } : null,
  };
}

export function createWatchStore(net, { storage = () => globalThis.localStorage, now = Date.now, onChange } = {}) {
  const key = watchKey(net);
  function read() {
    try { return decode(JSON.parse(storage().getItem(key)), now()); }
    catch { return null; }
  }
  let state = read() ?? decode(null, now()), leaving = false, unsaved = false;
  let previous = state.exit, returnedAt = now(), recapAt;
  const recapRows = new Map();
  function sync() {
    if (!unsaved) state = read() ?? state;
  }
  function save() {
    try { storage().setItem(key, JSON.stringify(state)); unsaved = false; }
    catch { unsaved = true; }
  }
  function replace(addresses) {
    state = { ...state, addresses };
    save();
    onChange?.();
    return true;
  }
  return {
    addresses: () => state.addresses,
    rememberRecap(at, row) {
      if (recapAt !== at) { recapAt = at; recapRows.clear(); }
      recapRows.set(row.address, row);
    },
    recap: at => at === recapAt ? recapRows : undefined,
    visit: () => previous && returnedAt - previous.at > returnDelay ? { ...previous, returnedAt } : null,
    refresh() { sync(); onChange?.(); },
    add(value) {
      sync();
      const address = normalize(value), { addresses } = state;
      if (!address || address === ZERO || addresses.length >= WATCH_LIMIT || addresses.some(row => row.address === address)) return false;
      return replace([...addresses, { address, note: '' }]);
    },
    rename(address, value) {
      sync();
      const note = cleanNote(value), row = state.addresses.find(row => row.address === address);
      if (!row || note === row.note) return false;
      return replace(state.addresses.map(item => item === row ? { address, note } : item));
    },
    remove(address) {
      sync();
      const addresses = state.addresses.filter(row => row.address !== address);
      return addresses.length !== state.addresses.length && replace(addresses);
    },
    depart(block) {
      if (leaving) return;
      leaving = true;
      sync();
      if (!state.addresses.length) return;
      previous = { at: now(), block: uint(block) ? block : null };
      state = { ...state, exit: previous };
      save();
    },
    arrive() {
      if (!leaving) return;
      leaving = false;
      returnedAt = now();
      onChange?.();
    },
  };
}

const stores = new Map();
export function getWatchStore(net) {
  if (stores.has(net)) return stores.get(net);
  const store = createWatchStore(net, { onChange: () => bus.emit('watch:change', net) });
  stores.set(net, store);
  let block, confirmedAt = -Infinity;
  bus.on('feed:status', status => {
    if (status.net?.key === net && !document.hidden && status.rpcOk && status.lastBlock) {
      block = status.lastBlock;
      confirmedAt = Date.now();
    }
  });
  const depart = () => store.depart(Date.now() - confirmedAt <= 15_000 ? block : null);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) depart(); else store.arrive();
  });
  window.addEventListener('pagehide', depart);
  window.addEventListener('pageshow', () => { if (!document.hidden) store.arrive(); });
  window.addEventListener('storage', event => {
    if (event.key === watchKey(net) || event.key === null) store.refresh();
  });
  return store;
}
