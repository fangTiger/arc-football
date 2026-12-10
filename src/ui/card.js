import { createHudCollapse } from '../venue/hud/collapse.js';
import { renderNode } from '../venue/hud/nodes.js';
import { createLazyTxAnatomy } from '../venue/hud/tx-anatomy-lazy.js';
import { receiptFee } from '../chain/receipt.js';
import { HASH_RE } from '../chain/parse.js';
// 转账详情卡：金额（完整 6 位小数）、动作、区块、距今、From/To（可复制）、映射原因、手续费（按需读取）、浏览器链接
import { TEAM, ZERO } from '../config.js';
import { bus } from '../bus.js';
import { t } from '../i18n.js';
import { teamOfAddr, reasonText } from '../match/rules.js';
import { fmtRaw6, fmtInt, ago } from './format.js';
import { rowKind, rowDirection, typeKey } from './ledger.js';
import { kindLabel, teamName } from './hud.js';

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const HEX40 = /^0x[0-9a-f]{40}$/;

export function createCard({ net, getReceipt, getHead, onClose, onLookup, goToPlace }) {
  const card = $('card');
  const collapse = createHudCollapse('ticker', document, 'stadium-detail');
  collapse.attach(card);
  let current = null, currentOptions = {}, tick = 0, receipt, anatomy, detail;

  function addrRow(label, addr) {
    const dd = el('dd', 'addr');
    if (addr === ZERO) { dd.append(el('span', 'mono', t(label === 'From' ? 'zeroMint' : 'zeroBurn'))); return [el('dt', null, label), dd]; }
    const team = teamOfAddr(addr), dot = el('i', 'teamdot'); dot.style.background = TEAM[team].color; dot.title = teamName(team);
    const a = el('a', null, addr); if (HEX40.test(addr)) { a.setAttribute('href', net.addr + addr); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
    const copy = el('button', 'copy', t('copy')); copy.type = 'button';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(addr); copy.textContent = t('copied'); } catch { copy.textContent = t('copyFail'); }
      setTimeout(() => { copy.textContent = t('copy'); }, 1400);
    });
    const lookup = el('button', 'copy', t('layout_graph')); lookup.type = 'button'; lookup.setAttribute('data-lookup', addr);
    lookup.addEventListener('click', () => onLookup?.(addr));
    dd.append(dot, a, copy, lookup);
    return [el('dt', null, label), dd];
  }

  function open(ev, options = {}) {
    current = ev;
    currentOptions = options;
    receipt = HASH_RE.test(ev.hash) ? getReceipt(net, ev.hash) : null;
    anatomy = receipt ? createLazyTxAnatomy({ net, hash: ev.hash, t, goToPlace, read: () => receipt }) : null;
    detail = null;
    collapse.expand();
    paint(ev, options).focus({ preventScroll: true });
  }

  function paint(ev, options) {
    const lookup = options.source === 'lookup', action = lookup ? rowKind(ev) : ev.kind;
    card.classList.toggle('lookup-transfer-card', lookup);
    card.classList.toggle('venue-detail', lookup);
    const close = el('button', 'close', '×'); close.type = 'button'; close.setAttribute('aria-label', t('close')); close.addEventListener('click', hide);
    const k = lookup ? { text: t('k_' + action), cls: 'k-' + action } : kindLabel(ev);
    const eyebrow = el('div', 'eyebrow', t(lookup ? 'cardLookup' : ev.onPitch || ev.kind ? 'cardPitch' : 'cardCrowd'));
    const big = el('div', 'big num', fmtRaw6(ev.amountRaw)); big.append(el('small', null, 'USDC'));
    const when = el('div', 'when');
    const dl = el('dl');
    const tag = el('span', 'tag ' + k.cls, k.text); tag.style.marginLeft = '0';
    const kindDd = el('dd'); kindDd.append(tag); dl.append(el('dt', null, t('cardPlay')), kindDd);
    if (lookup) dl.append(el('dt', null, t('cardType')), el('dd', 'card-type', t(typeKey(ev))), el('dt', null, t('cardDirection')), el('dd', 'card-direction', t('dir_' + rowDirection(ev, options.center))));
    dl.append(el('dt', null, t('cardBlock')), el('dd', 'num mono', fmtInt(ev.block)));
    dl.append(...addrRow('From', ev.from), ...addrRow('To', ev.to));
    const fee = el('dd', 'num mono', t(receipt ? 'loading' : 'na')); dl.append(el('dt', null, t('cardFee')), fee);
    const link = el('a', 'mono', ev.hash.slice(0, 18) + '…' + ev.hash.slice(-6));
    if (HASH_RE.test(ev.hash)) { link.setAttribute('href', net.tx + ev.hash); link.setAttribute('target', '_blank'); link.setAttribute('rel', 'noopener noreferrer'); }
    const txDd = el('dd'); txDd.append(link); dl.append(el('dt', null, t('cardTx')), txDd);
    const reason = reasonText(ev, action || 'crowd', lookup ? {} : ev.reasonArgs);
    dl.append(el('dd', 'reason', t('why') + reason));
    const wasOpen = detail?.open ?? false;
    detail = anatomy ? renderNode(document, anatomy.describe()) : null;
    card.replaceChildren(collapse.button, close, eyebrow, big, when, dl);
    if (detail) {
      card.append(detail);
      detail.open = wasOpen;
      anatomy.show(detail);
    }
    card.hidden = false;
    // 距今：每秒刷新
    const upd = () => { const head = getHead(), lag = head && head >= ev.block ? head - ev.block : null; when.textContent = lookup ? (Number.isFinite(ev.blockTime) ? t('lookupAgo', { ago: ago(Date.now() - ev.blockTime) }) : t('na')) : t('readAgo', { ago: ago(Date.now() - ev.seenAt) }) + (lag != null ? t('behind', { n: fmtInt(lag) }) : ''); };
    upd(); clearInterval(tick); tick = setInterval(upd, 1000);
    // 手续费：按需读取一次（有缓存）
    receipt?.then(receiptFee).then((r) => { if (current === ev) fee.textContent = t('feeVal', { fee: r.fee.toFixed(6) }); })
      .catch(() => { if (current === ev) fee.textContent = t('na'); });
    return close;
  }

  function hide() { if (card.hidden) return; card.hidden = true; current = null; receipt = anatomy = detail = null; clearInterval(tick); onClose?.(); }
  bus.on('lang', () => {
    collapse.refresh();
    if (!current) return;
    const toggleFocused = document.activeElement === collapse.button;
    const close = paint(current, currentOptions);
    if (toggleFocused) collapse.button.focus({ preventScroll: true });
    else if (card.dataset.collapsed !== 'true') close.focus({ preventScroll: true });
  });
  return { open, hide, get current() { return current; }, get lookupCard() { return currentOptions.source === 'lookup' && current ? card : null; } };
}
