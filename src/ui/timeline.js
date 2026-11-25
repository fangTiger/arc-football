// 时间轴组件：滑块以区块为单位；播放只走 rAF，提交时才通知网址。
import { cutoffState } from '../graph/timeline.js';
import { t } from '../i18n.js';
import { fmtInt } from './format.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, cls) => { const node = document.createElement(tag); if (cls) node.className = cls; return node; };

export function createTimeline(host, { onChange, onCommit, formatTime = String } = {}) {
  let data = null, block = 0, position = 0, playing = false, speed = 1, frame = null, previous = null, dropped = false, before = false;
  const bars = document.createElementNS(NS, 'svg'); bars.setAttribute('viewBox', '0 0 120 24'); bars.setAttribute('preserveAspectRatio', 'none'); bars.setAttribute('aria-hidden', 'true'); bars.setAttribute('class', 'timeline-bars');
  const slider = el('input', 'timeline-slider'); slider.type = 'range'; slider.step = '1';
  const controls = el('div', 'timeline-controls'), readout = el('p', 'timeline-readout mono'), warning = el('p', 'lookup-warning timeline-warning');
  const buttons = new Map();
  function button(action, icon, run) {
    const b = el('button'); b.type = 'button'; b.setAttribute('data-action', 'timeline-' + action);
    const glyph = el('span', 'timeline-icon'), label = el('span', 'timeline-label'); glyph.textContent = icon; glyph.setAttribute('aria-hidden', 'true'); b.append(glyph, label);
    b.addEventListener('click', run); controls.append(b); buttons.set(action, b); return b;
  }
  button('start', '⏮', () => { pause(false); seek(data.minBlock, true); });
  button('play', '▶', () => playing ? pause() : play());
  button('speed', '1×', () => { speed = speed === 4 ? 1 : speed * 2; texts(); });
  button('latest', '⏭', () => { pause(false); seek(data.maxBlock, true); });
  host.append(bars, slider, controls, readout, warning); host.hidden = true;
  function latest() { return !data || block === data.maxBlock; }
  function commit() { onCommit?.(latest() ? null : block); }
  function notify() { onChange?.({ block, latest: latest(), stepBlocks: Math.max(1, (data.maxBlock - data.minBlock) / 1200 * speed) }); }
  function seek(value, submit = false) {
    if (!data) return;
    block = Math.max(data.minBlock, Math.min(data.maxBlock, Math.round(value))); position = block;
    slider.value = String(block); texts(); notify(); if (submit) commit();
  }
  function pause(submit = true) {
    const wasPlaying = playing; playing = false; previous = null;
    if (frame != null) globalThis.cancelAnimationFrame(frame); frame = null;
    texts(); if (submit && wasPlaying) commit();
  }
  function tick(now) {
    if (!playing || !data) return;
    if (document.hidden) { pause(); return; }
    const elapsed = previous == null ? 0 : Math.max(0, now - previous); previous = now;
    position = Math.min(data.maxBlock, position + elapsed / 20000 * speed * (data.maxBlock - data.minBlock));
    block = Math.floor(position); slider.value = String(block); texts(); notify();
    if (block >= data.maxBlock) { pause(); return; }
    frame = globalThis.requestAnimationFrame(tick);
  }
  function play() {
    if (!data || document.hidden) return;
    if (latest()) seek(data.minBlock);
    if (data.minBlock === data.maxBlock) { commit(); return; }
    playing = true; previous = null; texts(); frame = globalThis.requestAnimationFrame(tick);
  }
  slider.addEventListener('input', () => { pause(false); seek(Number(slider.value)); });
  slider.addEventListener('change', commit);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  function texts() {
    slider.setAttribute('aria-label', t('timelineTitle'));
    for (const [action, key] of [['start', 'timelineStart'], ['play', playing ? 'timelinePause' : 'timelinePlay'], ['speed', 'timelineSpeed'], ['latest', 'timelineLatest']]) {
      const b = buttons.get(action), label = t(key, { speed }); b.setAttribute('aria-label', label); b.setAttribute('title', label); b.children[1].textContent = label;
    }
    buttons.get('play').children[0].textContent = playing ? '⏸' : '▶'; buttons.get('play').setAttribute('aria-pressed', String(playing));
    buttons.get('speed').children[0].textContent = `${speed}×`;
    if (data) { const totals = cutoffState(data, block).totals; readout.textContent = t('timelineReadout', { date: formatTime(block), n: fmtInt(totals.count), m: fmtInt(totals.counterparties) }); }
    warning.hidden = !dropped && !before; warning.textContent = [before ? t('timelineBefore') : '', dropped ? t('timelineDropped') : ''].filter(Boolean).join(' · ');
  }
  function setData(next, options = {}) {
    const follow = latest(), selected = block; data = next; dropped = !!options.dropped; before = !!options.before;
    host.hidden = !data || !data.totalBlocks.length;
    if (host.hidden) { pause(false); return; }
    slider.min = String(data.minBlock); slider.max = String(data.maxBlock);
    bars.replaceChildren(); const max = Math.max(1, ...data.bins);
    data.bins.forEach((n, i) => { const rect = document.createElementNS(NS, 'rect'); for (const [key, value] of Object.entries({ x: i * 120 / data.bins.length, y: 24 - n / max * 24, width: 120 / data.bins.length * 0.85, height: n / max * 24 })) rect.setAttribute(key, value); bars.append(rect); });
    seek(options.block ?? (follow ? data.maxBlock : selected));
  }
  return { setData, seek, pause, texts, state: () => ({ block, latest: latest(), playing, speed, minBlock: data?.minBlock, maxBlock: data?.maxBlock }) };
}
