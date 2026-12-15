import { seasonPhase } from '../../../calendar.js';
import { morningReady } from '../state.js';

export const contents = ['cane', 'top', 'walnut', 'coins', 'orange'];
export const fabrics = ['fair', 'cable', 'felt', 'patch'];
const validHook = n => Number.isInteger(n) && n >= 0 && n < 6;
const validTime = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const validCookies = ids => Array.isArray(ids) && ids.length === 3 && ids.every(n => [0, 1, 2].includes(n));

function stocking(item) {
  if (!validHook(item?.hook) || !fabrics.includes(item.fabric) || typeof item.name !== 'string') return null;
  const name = [...item.name.trim()].slice(0, 12).join('');
  return name ? { name, hook: item.hook, fabric: item.fabric } : null;
}

export function cleanMantel(raw) {
  const stockings = [];
  if (Array.isArray(raw.stockings)) for (const item of raw.stockings.slice(0, 24)) {
    const sock = stocking(item);
    if (sock && !stockings.some(other => other.hook === sock.hook)) stockings.push(sock);
  }
  const { set, cookies, at } = raw.treats ?? {};
  const treats = set === 'uk' || (set === 'us' && validCookies(cookies)) ?
    { set, cookies: set === 'uk' ? [] : [...cookies], at: validTime(at) } : null;
  const opened = raw.morning?.stockings;
  const hooks = stockings.length ? stockings.map(o => o.hook) : [0];
  return { stockings, treats, bankedAt: validTime(raw.bankedAt),
    morning: { read: !!raw.morning?.read, stockings: hooks.filter(h => Array.isArray(opened) && opened.includes(h)) } };
}

export function hangStocking(s, item, date, from) {
  const sock = stocking(item);
  if (seasonPhase(date) === 'off' || !sock || s.stockings.some(o => o.hook !== from && o.hook === sock.hook)) return false;
  const i = s.stockings.findIndex(o => o.hook === from);
  if (i < 0) s.stockings.push(sock);
  else s.stockings[i] = sock;
  return true;
}

export function takeStocking(s, hook, date) {
  const i = s.stockings.findIndex(o => o.hook === hook);
  if (i < 0 || seasonPhase(date) === 'off') return false;
  s.stockings.splice(i, 1);
  return true;
}

// 素袜只补在展示层，不写回家人名单。
export function stockingsFor(s, morning) {
  return morning && !s.stockings.length ? [{ hook: 0, fabric: 'plain', name: '' }] : s.stockings;
}

export function unpackStocking(s, hook, date) {
  if (!morningReady(s) || seasonPhase(date) === 'off' || s.morning.stockings.includes(hook) ||
      !stockingsFor(s, true).some(o => o.hook === hook)) return false;
  s.morning.stockings.push(hook);
  return true;
}

export function serve(s, set, cookies, date) {
  if (seasonPhase(date) === 'off' || !(set === 'uk' || (set === 'us' && validCookies(cookies)))) return false;
  s.treats = { set, cookies: set === 'uk' ? [] : [...cookies], at: +date };
  return true;
}

export function plateFor(s, morning) {
  if (morning) return s.treats ? s.treats.set + '-traces' : 'note';
  return s.treats?.set || 'empty';
}

export function bank(s, date) {
  if (seasonPhase(date) === 'off' || s.bankedAt) return false;
  s.bankedAt = +date;
  return true;
}
