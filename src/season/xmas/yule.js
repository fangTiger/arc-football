import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { fmtRaw6 } from '../../ui/format.js';
import { getWatchStore } from '../../ui/watch-store.js';
import { describeDetailCard } from '../../venue/hud/detail-card.js';
import { renderNode } from '../../venue/hud/nodes.js';
import { createHearth } from './yule-state.js';
import { createFire } from './yule-fire.js';
import { hearthAudio } from './yule-audio.js';
import './yule.css';

const copy = (zh, en) => lang() === 'zh' ? zh : en;

function add(parent, tag, name) {
  const el = document.createElement(tag);
  el.className = name;
  parent.append(el);
  return el;
}

function button(parent, name, action) {
  const control = add(parent, 'button', name);
  control.type = 'button';
  control.onclick = action;
  return control;
}

function keepScreenAwake(signal) {
  let lock, pending = false;
  async function acquire() {
    if (signal.aborted || document.hidden || pending || lock && !lock.released) return;
    pending = true;
    try {
      const next = await navigator.wakeLock?.request('screen');
      if (signal.aborted || document.hidden) await next?.release();
      else lock = next;
    } catch { /* 浏览器可拒绝屏幕常亮，炉火仍会运行。 */ }
    finally { pending = false; }
  }
  document.addEventListener('visibilitychange', acquire, { signal });
  signal.addEventListener('abort', () => { void lock?.release().catch(() => {}); }, { once: true });
  void acquire();
}

export function mountYule({ net, feed, audio, motion, close }) {
  const controller = new AbortController(), { signal } = controller;
  const hearth = createHearth(), sound = hearthAudio(audio), store = getWatchStore(net.key);
  const dialog = add(document.body, 'dialog', 'xmas-yule');
  const backdrop = add(dialog, 'div', 'yule-room');
  const header = add(dialog, 'header', 'yule-header');
  const heading = add(header, 'h1', 'yule-heading');
  const controls = add(header, 'div', 'yule-controls');
  const mute = button(controls, 'yule-mute', () => {
    muted = !muted;
    if (muted) sound.clear();
    else sound.unlock();
    localize();
  });
  let fullscreenOwned = false;
  const full = button(controls, 'yule-fullscreen', () => {
    if (fullscreenOwned && document.fullscreenElement) {
      fullscreenOwned = false;
      void document.exitFullscreen().catch(() => {});
    } else if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().then(() => {
        fullscreenOwned = true;
        if (closed && document.fullscreenElement) return document.exitFullscreen();
      }).catch(() => {});
    }
  });
  const exit = button(controls, 'yule-exit', close);
  const hearthFrame = add(backdrop, 'div', 'yule-hearth');
  const stone = add(hearthFrame, 'div', 'yule-stone');
  const surround = add(stone, 'div', 'yule-surround');
  const opening = add(surround, 'div', 'yule-opening');
  const fire = createFire(add(opening, 'canvas', 'yule-fire'), motion);
  const logs = add(opening, 'div', 'yule-logs');
  const mantel = add(hearthFrame, 'div', 'yule-mantel');
  const greenery = add(mantel, 'div', 'yule-greenery');
  for (let i = 0; i < 37; i++) {
    const tip = add(greenery, 'i', 'yule-pine');
    tip.style.setProperty('--i', i);
    tip.style.setProperty('--fall', Math.sin(i * Math.PI / 36) * 2);
  }
  const ledge = add(mantel, 'div', 'yule-ledge');
  for (const side of ['left', 'right']) {
    const candles = add(ledge, 'div', 'yule-candles ' + side);
    for (let i = 0; i < 3; i++) add(candles, 'i', 'yule-candle');
  }
  const clock = add(ledge, 'div', 'yule-clock');
  const blockLabel = add(clock, 'small', 'yule-block-label');
  const block = add(clock, 'strong', 'yule-block');
  const stockings = add(hearthFrame, 'div', 'yule-stockings');
  const windowFrame = add(backdrop, 'div', 'yule-city-window');
  windowFrame.setAttribute('aria-hidden', 'true');
  const caption = add(dialog, 'footer', 'yule-caption');
  const telemetry = add(caption, 'strong', 'yule-telemetry');
  const hint = add(caption, 'span', 'yule-hint');
  const detail = add(dialog, 'div', 'yule-detail');
  detail.hidden = true;
  const openedAt = performance.now();
  let muted = false, frame, lastFrame = openedAt, lastPaint = -Infinity, selected, logSignature, closed = false;
  if (feed()) hearth.block(feed(), openedAt);

  function paintDetail() {
    if (!selected) return;
    const { hash, idx, block, payload } = selected;
    const card = describeDetailCard({
      detailTitle: copy('原始 USDC 销毁交易', 'Original USDC Burn'),
      ref: { tx: hash, logIndex: idx }, block,
      fields: [
        { label: copy('销毁金额', 'Burned amount'), value: fmtRaw6(payload.amountRaw) + ' USDC' },
        ...(payload.from ? [{ label: copy('来源地址', 'From'), value: payload.from, address: payload.from }] : []),
      ],
      seasonNote: copy('每根柴火对应一条已观测的 USDC 销毁日志。', 'Each log represents an observed USDC burn.'),
    }, { net, close: hideDetail });
    detail.replaceChildren(renderNode(document, card));
    detail.hidden = false;
    detail.querySelector('button')?.focus({ preventScroll: true });
  }
  function hideDetail() {
    const key = selected?.key;
    selected = undefined;
    detail.hidden = true;
    detail.replaceChildren();
    ([...logs.children].find(node => node.dataset.log === key) ?? exit).focus({ preventScroll: true });
  }
  function stockingLabels() {
    const addresses = store.addresses();
    stockings.replaceChildren(...[0, 1].map(i => {
      const entry = addresses[i];
      const stocking = document.createElement('span');
      stocking.className = 'yule-stocking';
      if (entry) {
        stocking.title = entry.note || entry.address;
        add(stocking, 'small', 'yule-stocking-address').textContent = entry.address.slice(0, 6) + '…';
      } else stocking.setAttribute('aria-hidden', 'true');
      return stocking;
    }));
  }
  function paintLogs(list) {
    const key = lang() + list.map(({ key }) => key).join('|');
    if (key === logSignature) return;
    logSignature = key;
    const focus = document.activeElement?.dataset?.log;
    logs.replaceChildren(...list.map((entry, i) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'yule-log';
      control.dataset.log = entry.key;
      control.style.setProperty('--slot', i);
      control.style.left = (13 + i % 4 * 17) + '%';
      control.style.top = (77 + Math.floor(i / 4) * 7) + '%';
      control.title = control.ariaLabel = copy('查看 USDC 销毁交易 ', 'View USDC burn ') + fmtRaw6(entry.payload.amountRaw);
      control.onclick = () => { selected = entry; paintDetail(); };
      return control;
    }));
    if (focus) [...logs.children].find(log => log.dataset.log === focus)?.focus({ preventScroll: true });
  }

  function readouts(now) {
    const snapshot = hearth.read(now);
    block.textContent = snapshot.head == null ? '—' : '#' + snapshot.head.toLocaleString(lang());
    telemetry.textContent = snapshot.embers ? copy('炉火转弱 · 等待新区块', 'Low fire · Waiting for blocks')
      : copy(`近 10 秒 · ${snapshot.count} 笔 USDC 转账`, `${snapshot.count} USDC ${snapshot.count === 1 ? 'transfer' : 'transfers'} · Last 10 sec`);
    hint.textContent = snapshot.logs.length ? copy('点击柴火查看原始交易', 'Select a log to view its transaction')
      : copy('USDC 销毁时添柴', 'A USDC burn adds a log');
    paintLogs(snapshot.logs);
    return snapshot;
  }

  function localize() {
    heading.textContent = copy('链上壁炉', 'The Chain Hearth');
    dialog.setAttribute('aria-label', heading.textContent);
    blockLabel.textContent = copy('Arc 区块', 'ARC BLOCK');
    exit.textContent = copy('退出 · Esc', 'Exit · Esc');
    mute.textContent = muted ? copy('打开声音', 'Unmute') : copy('静音', 'Mute');
    mute.setAttribute('aria-pressed', String(muted));
    full.textContent = copy('全屏', 'Fullscreen');
    readouts(performance.now());
    if (selected) paintDetail();
  }

  let height = .13;
  function animate(now) {
    if (closed) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden || now - lastFrame < 32) return;
    const dt = Math.min(.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (now - lastPaint > 200) {
      lastPaint = now;
      height = readouts(now).height;
      if (!muted) sound.music();
    }
    fire.draw(dt, (now - openedAt) / 1000, height);
  }

  const offEvents = bus.on('city:events', ({ raw = [], compound = [] }) => {
    const now = performance.now();
    for (const event of hearth.ingest([...raw, ...compound.filter(({ kind }) => kind === 'burn')], now)) {
      fire.ignite(event);
      if (!muted && !document.hidden) sound.pop(event);
    }
  });
  const offFeed = bus.on('feed:status', status => hearth.block(status, performance.now()));
  const offLang = bus.on('lang', localize);
  const offWatch = bus.on('watch:change', key => { if (key === net.key) stockingLabels(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.clear(); }, { signal });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (selected) hideDetail();
    else close();
  }, { capture: true, signal });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, { signal });
  document.addEventListener('fullscreenchange', () => {
    if (fullscreenOwned && !document.fullscreenElement) {
      fullscreenOwned = false;
      close();
    }
  }, { signal });
  const debug = globalThis.__debug;
  const inspect = () => hearth.read(performance.now());
  if (debug) debug.yule = inspect;
  audio?.setScreening(true);
  stockingLabels();
  localize();
  dialog.showModal();
  keepScreenAwake(signal);
  exit.focus({ preventScroll: true });
  frame = requestAnimationFrame(animate);
  return {
    dispose() {
      closed = true;
      controller.abort();
      offEvents();
      offFeed();
      offLang();
      offWatch();
      cancelAnimationFrame(frame);
      sound.clear();
      audio?.setScreening(false);
      if (fullscreenOwned && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      dialog.remove();
      if (debug?.yule === inspect) delete debug.yule;
    },
  };
}
