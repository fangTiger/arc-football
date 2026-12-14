import './promo-capture.css';
import { bus } from '../bus.js';

document.documentElement.dataset.promoCapture = '';
const debug = window.__debug;
const transactions = new Map();
const broadcasts = [];
function describe(event) {
  const { payload = {}, record = {} } = event;
  const amount = event.amount ?? payload.amount ?? payload.amountUsd ?? payload.usdcOut ??
    (payload.usdc && payload.value != null ? Number(payload.value) / 1e6 : undefined);
  const at = event.blockTime ?? record.blockTime ?? event.at ?? event.seenAt;
  const observedAt = Date.now();
  return { hash: event.ref?.tx ?? event.hash ?? null, kind: event.kind, block: event.block ?? record.block,
    amount: Number.isFinite(amount) ? amount : null,
    symbol: Number.isFinite(amount) ? event.symbol ?? payload.symbol ?? 'USDC' : null,
    transactionTime: Number.isFinite(at) ? new Date(at).toISOString() : null,
    timeSource: event.blockTime || record.blockTime ? '区块时间' : at ? '场所事件时间' : '仅观测时间',
    observedAt: new Date(observedAt).toISOString() };
}
function remember(event) {
  const record = describe(event);
  if (!record.hash || event.backfilled) return;
  if (transactions.has(record.hash)) transactions.delete(record.hash);
  transactions.set(record.hash, record);
  if (transactions.size > 240) transactions.delete(transactions.keys().next().value);
}
debug.promoDescribe = describe;
debug.promoObserveEvent = remember;
debug.promoTransaction = hash => transactions.get(hash);
debug.promoBroadcast = entry => {
  if (!entry?.promoHash) return;
  const direct = describe({ ...entry, hash: entry.promoHash, at: entry.promoTime });
  const record = transactions.get(entry.promoHash);
  broadcasts.push({ ...direct, ...record, amount: direct.amount ?? record?.amount ?? null,
    symbol: direct.symbol ?? record?.symbol ?? null, kind: entry.kind, shownAt: new Date().toISOString(), live: Boolean(record) });
  if (broadcasts.length > 80) broadcasts.shift();
};
debug.promoBroadcasts = () => broadcasts;
bus.on('city:events', ({ raw = [], compound = [] }) => { for (const event of [...raw, ...compound]) remember(event); });
bus.on('action:start', ({ ev }) => remember(ev));

// 捕获阶段可覆盖自行阻止事件冒泡的按钮和场景交互。
window.addEventListener('click', event => {
  if (!event.isTrusted || event.detail === 0 || event.button !== 0 || event.pointerType && event.pointerType !== 'mouse') return;
  const ring = document.createElement('i');
  ring.className = 'promo-click-ring';
  ring.setAttribute('aria-hidden', 'true');
  ring.style.left = event.clientX + 'px';
  ring.style.top = event.clientY + 'px';
  const layer = Array.from(document.querySelectorAll('dialog:modal')).at(-1) ?? document.body;
  layer.append(ring);
  setTimeout(() => ring.remove(), 400);
}, { capture: true, passive: true });
