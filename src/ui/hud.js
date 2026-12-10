import { createHudCollapse } from '../venue/hud/collapse.js';
// HUD：比分牌、本场统计、动作列表、统计条、横幅、跟随标签、TV 模式、语言切换；DOM 只在数值变化时更新
import { TEAM } from '../config.js';
import { bus } from '../bus.js';
import { t, lang, setLang, applyStatic } from '../i18n.js';
import { fmtUsd, fmtInt, shortA } from './format.js';

const $ = (id) => document.getElementById(id);
/** 只在值变化时写 textContent */
function setText(el, v) { if (el._v !== v) { el._v = v; el.textContent = v; } }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

export const teamName = (i) => t('team' + i);
export const kindName = (k) => t('k_' + k);

export function kindLabel(ev) {
  if (ev.kind === 'shot') return { text: t(ev.goal ? 'kGoal' : 'kSaved'), cls: ev.goal ? 'k-goal' : 'k-shot' };
  if (ev.kind) return { text: ev.kind === 'throw' ? t('kThrow') : ev.kind === 'out' ? t('kOut') : kindName(ev.kind), cls: 'k-' + ev.kind };
  return { text: ev.onPitch ? t('kQueued') : kindName('crowd'), cls: 'k-crowd' };
}

export function pastedLookupAddress(text) {
  const address = typeof text === 'string' ? text.trim() : '';
  return /^0x[0-9a-fA-F]{40}$/.test(address) ? address : null;
}

export function initLookupControls() {
  const button = $('lookupBtn');
  const editing = node => node?.isContentEditable || node?.matches?.('input,textarea,select');
  const canOpen = event => !event.defaultPrevented && button.offsetWidth &&
    !editing(event.composedPath()[0]) && !editing(document.activeElement) && !document.querySelector('dialog:modal');
  button.addEventListener('click', () => bus.emit('lookup:open'));
  addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || !canOpen(event)) return;
    event.preventDefault();
    bus.emit('lookup:open');
  });
  document.addEventListener('paste', event => {
    if (!canOpen(event)) return;
    const address = pastedLookupAddress(event.clipboardData?.getData('text/plain'));
    if (!address) return;
    event.preventDefault();
    bus.emit('lookup:open', address);
  });
}

export function initTvControls(initialTv) {
  function toggleTv(value = !document.body.classList.contains('tv')) {
    document.body.classList.toggle('tv', value);
    $('tvBtn').setAttribute('aria-pressed', String(value));
    bus.emit('tv', value);
  }
  $('tvBtn').addEventListener('click', () => toggleTv());
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])')) return;
    if (e.key === 't' || e.key === 'T') toggleTv();
  });
  $('langBtn').addEventListener('click', () => setLang(lang() === 'en' ? 'zh' : 'en'));
  $('aboutBtn').addEventListener('click', () => {
    import('../world/about.js').then(({ openAbout }) => openAbout())
      .catch(error => console.warn('简介加载失败：', error));
  });
  if (initialTv) toggleTv(true);
}

export function createHud({ net, onSelect }) {
  applyStatic();
  $('brand').querySelector('h1').classList.add('venue-hud-heading');
  const boardTitle = el('span', 'venue-hud-heading venue-hud-collapsed-title');
  $('board').append(boardTitle);
  const brandToggle = createHudCollapse('scoreboard', document, 'stadium-brand');
  const boardToggle = createHudCollapse('scoreboard', document);
  const feedToggle = createHudCollapse('drawer', document);
  const statsToggle = createHudCollapse('ticker', document);
  brandToggle.attach($('brand'));
  boardToggle.attach($('board'));
  feedToggle.attach($('feed'));
  statsToggle.attach($('bar').querySelector('.cells'));
  const panels = [brandToggle, boardToggle, feedToggle, statsToggle];
  function refreshPanels() {
    boardTitle.textContent = t('hudScoreboard');
    for (const panel of panels) panel.refresh();
  }
  refreshPanels();
  // ---- 网络切换与徽章（随语言重写） ----
  function netTexts() {
    setText($('chipText'), t(net.key === 'mainnet' ? 'chipMain' : 'chipTest'));
  }
  netTexts();

  // ---- 本场统计（固定节点，只改文本） ----
  const ms = $('mstats'), cells = {}, dts = [];
  const STATS = [['match', 'stMatch'], ['passes', 'stPasses'], ['steals', 'stSteals'], ['shots', 'stShots'], ['volume', 'stVolume'], ['biggest', 'stBiggest']];
  for (const [k, key] of STATS) { const dt = el('dt', null, t(key)); dt._key = key; dts.push(dt); ms.append(dt); cells[k] = el('dd', 'num'); ms.append(cells[k]); }
  const poss = el('div', 'poss'), possBar = el('i'); poss.append(possBar); ms.append(poss);

  // ---- 动作列表 ----
  const rows = $('rows'), MAX_ROWS = 12;
  function rowMeta(ev) { return `${shortA(ev.from)} → ${shortA(ev.to)} · ${t('block')} ${fmtInt(ev.block)}`; }
  function addAction(ev) {
    const b = el('button', 'row'); b.type = 'button'; b._id = ev.id; b._ev = ev;
    const top = el('div', 'top'), amt = el('span', 'amt num', fmtUsd(ev.amount)); amt.append(el('small', null, 'USDC'));
    const k = kindLabel(ev); top.append(amt, el('span', 'tag ' + k.cls, k.text));
    b.append(top, el('div', 'meta', rowMeta(ev)));
    b.addEventListener('click', () => onSelect(ev));
    rows.prepend(b);
    while (rows.children.length > MAX_ROWS) rows.lastChild.remove();
  }
  /** 射门结果揭晓或切换语言后，更新列表行的标签 */
  function refreshRow(b) { const t2 = b.querySelector('.tag'), k = kindLabel(b._ev); t2.className = 'tag ' + k.cls; t2.textContent = k.text; b.querySelector('.meta').textContent = rowMeta(b._ev); }
  function refreshAction(ev) { for (const b of rows.children) if (b._id === ev.id) refreshRow(b); }

  // ---- 横幅 ----
  let bannerTimer = 0;
  function banner(big, small, color) {
    setText($('bBig'), big); $('bBig').style.color = color; setText($('bSmall'), small);
    $('banner').classList.add('on'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2400);
  }

  // ---- 跟随标签 ----
  const labels = [el('div', 'tagl'), el('div', 'tagl')];
  for (const l of labels) { l.style.opacity = 0; document.body.append(l); }
  const lab = [null, null];
  function setLabels(a, b) {
    [a, b].forEach((x, i) => {
      lab[i] = x; const l = labels[i];
      if (!x) { l.style.opacity = 0; return; }
      l.replaceChildren(); const dot = el('i'); dot.style.background = TEAM[x.team].color; l.append(dot, document.createTextNode(shortA(x.addr)));
      l.style.opacity = 1;
    });
  }
  function placeLabels(project) {
    lab.forEach((x, i) => { if (!x) return; const p = project(x.team, x.idx); if (!p) { labels[i].style.opacity = 0; return; } labels[i].style.opacity = 1; labels[i].style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; });
  }

  // ---- 按钮：TV、帮助、手机动作抽屉、语言 ----
  $('helpBtn').addEventListener('click', () => { $('help').hidden = !$('help').hidden; });
  $('feedBtn').addEventListener('click', () => $('feed').classList.toggle('open'));

  // ---- 语言切换：重写所有动态文字（比赛状态不变） ----
  let lastMatch = null, lastFeed = null;
  bus.on('lang', () => {
    refreshPanels();
    netTexts();
    for (const d of dts) d.textContent = t(d._key);
    for (const b of rows.children) refreshRow(b);
    if (lastMatch) { for (const c of Object.values(cells)) c._v = null; $('clock')._v = null; possBar._w = null; setMatch(lastMatch); }
    if (lastFeed) { $('live')._v = null; setFeed(lastFeed); } else $('live').textContent = '● ' + t('connecting');
  });

  // ---- 每帧/每次轮询更新 ----
  function setMatch(S) {
    lastMatch = S;
    setText($('score'), `${S.score[0]} : ${S.score[1]}`);
    setText($('clock'), S.phase === 'fulltime' ? t('ft') : `${S.minute}′`);
    setText(cells.match, t('matchN', { n: S.match }));
    setText(cells.passes, `${S.passes[0]} : ${S.passes[1]}`);
    setText(cells.steals, String(S.steals)); setText(cells.shots, String(S.shots));
    setText(cells.volume, `${fmtUsd(S.volume)} USDC`); setText(cells.biggest, `${fmtUsd(S.biggest)} USDC`);
    const tp = S.passes[0] + S.passes[1], w = tp ? Math.round((S.passes[0] / tp) * 100) : 50;
    if (possBar._w !== w) { possBar._w = w; possBar.style.width = w + '%'; poss.title = t('poss', { a: w, b: 100 - w }); }
  }
  function setFeed(st) {
    lastFeed = st;
    const live = $('live');
    const txt = st.rpcOk ? st.head || st.lastBlock ? t('live', { n: fmtInt(st.head || st.lastBlock) }) : t('connecting') : t('lost');
    if (live._v !== txt) { live._v = txt; live.replaceChildren(); const s = el('span', null, '● '); s.style.color = st.rpcOk ? '#7dffa8' : '#ff8a8a'; live.append(s, el('span', null, txt)); }
    $('chip').classList.toggle('bad', !st.rpcOk);
    setText($('vol'), st.window ? fmtUsd(st.window.volume) : '—');
    setText($('cnt'), st.window ? fmtInt(st.window.count) : '—');
    setText($('bt'), st.blockTime ? st.blockTime.toFixed(2) : '—');
  }
  function setLights(n) { setText($('lights'), fmtInt(n)); }
  // 首次轮询返回前显示"连接中"
  $('live').textContent = '● ' + t('connecting');

  return { addAction, refreshAction, banner, setLabels, placeLabels, setMatch, setFeed, setLights, refreshPanels, expandFeed: feedToggle.expand };
}
