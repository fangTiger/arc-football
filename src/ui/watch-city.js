import { getSeasonState } from '../season/state.js';
import { lang } from '../i18n.js';
import { bus } from '../bus.js';
import { createWatchAlerts } from '../city/watch-alerts.js';
import { createWatchBeams } from '../world/watch-beams.js';
import { fmtInt, fmtUsd } from './format.js';
import { shortHex } from './hex-chip.js';
import { watchCopy } from './watch-copy.js';
import { getWatchStore } from './watch-store.js';
import { watchDesktop } from './watch-key.js';
import './watch-city.css';

function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}
function button(label, action, className) {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function away(copy, elapsed) {
  const minutes = Math.floor(elapsed / 60_000);
  return minutes >= 1440 ? copy.duration(Math.floor(minutes / 1440), 'day')
    : minutes >= 60 ? copy.duration(Math.floor(minutes / 60), 'hour') : copy.duration(minutes, 'minute');
}
const name = row => row.note || shortHex(row.address);
const value = raw => fmtUsd(Number(raw) / 1e6);
const visibleFor = 3900, stepMs = 1180;

export function createWatchCity({ net, getFeed, focus, route, mapView, canReplay }) {
  const store = getWatchStore(net.key);
  const takeAlerts = createWatchAlerts(net);
  const host = el('section', 'city-hud watch-host');
  document.body.append(host);
  const recap = el('aside', 'watch-recap city-glass'), title = el('h2'), duration = el('p');
  const close = button('×', () => { if (visit) visit.dismissed = true; cancel(); paint(); }, 'watch-close');
  title.id = 'watch-recap-title';
  recap.setAttribute('aria-labelledby', title.id);
  const heading = el('header');
  heading.append(title, close, duration);
  const list = el('ul', 'watch-recap-list');
  const loading = el('p', 'watch-loading');
  loading.setAttribute('role', 'status');
  recap.append(heading, list, loading);

  const live = el('aside', 'watch-live city-glass'), liveTitle = el('span'), liveText = el('p');
  liveText.setAttribute('role', 'status');
  live.append(liveTitle, liveText);
  const replay = el('aside', 'watch-replay city-glass'), replayTitle = el('span'), replayText = el('p');
  const exitReplay = button('×', () => { stopReplay(); paint(); }, 'watch-close');
  replayText.setAttribute('role', 'status');
  replay.append(replayTitle, exitReplay, replayText);
  const nodes = [recap, live, replay];
  host.append(...nodes);
  let visit, task, entries = [], playing, toast, view, detach, beams, frame, feedAt = -Infinity;
  let native, nativeLoading;
  const canShow = () => watchDesktop() && !document.hidden && !document.body.classList.contains('tv');

  function fly(id, replace = false) {
    playing.place = id;
    playing.waitUntil = performance.now() + 12_000;
    focus(id, replace);
  }

  function startReplay(row) {
    if (!canShow() || !canReplay || !row.replay.length) return;
    playing = { row, index: 0, next: 0 };
    fly(row.place);
    paint();
    scheduleFrame();
  }
  function stopReplay() {
    if (playing) beams?.clear();
    playing = null;
  }
  function paint() {
    const copy = watchCopy(), visible = canShow();
    const season = getSeasonState();
    title.textContent = season.enabled && season.phase === 'christmas'
      ? (lang() === 'zh' ? '圣诞清晨' : 'Christmas morning') : copy.recap;
    close.setAttribute('aria-label', copy.close);
    recap.hidden = !visible || !visit || visit.dismissed || !entries.length || Boolean(playing);
    if (!recap.hidden) {
      duration.textContent = away(copy, visit.returnedAt - visit.at);
      const rows = entries.flatMap(entry => {
        const row = visit.rows.get(entry.address);
        if (!row) return [];
        const li = el('li'), header = el('div', 'watch-row-head');
        const label = el('strong', '', name(entry));
        label.title = entry.address;
        header.append(label);
        if (row.days) header.append(el('small', '', copy.days(row.days)));
        li.append(header);
        if (row.sent == null && row.calls == null) {
          li.append(el('p', 'watch-loading', copy.unavailable));
          return [li];
        }
        const grid = el('div', 'watch-metrics');
        for (const [key, total] of [['received', row.received], ['sent', row.sent]]) {
          const box = el('div');
          box.append(el('span', '', copy[key](total ? fmtInt(total.count) : null)),
            el('strong', '', total ? value(total.amountRaw) + ' USDC' : '—'));
          grid.append(box);
        }
        const calls = el('span', 'watch-calls', copy.calls(row.calls));
        if (row.callsDays) calls.append(document.createTextNode(' · ' + copy.days(row.callsDays)));
        grid.append(calls);
        li.append(grid);
        if (canReplay && row.replay.length) {
          const go = button(copy.go, () => startReplay({ ...row, note: entry.note }), 'watch-go');
          go.dataset.watchAddress = row.address;
          li.append(go);
        }
        return [li];
      });
      const focusedAddress = document.activeElement?.dataset.watchAddress;
      list.replaceChildren(...rows);
      if (focusedAddress) list.querySelector(`[data-watch-address="${focusedAddress}"]`)?.focus({ preventScroll: true });
      loading.textContent = rows.length < entries.length ? copy.loading : '';
    }

    live.hidden = !visible || !view || !toast;
    if (toast) {
      liveTitle.textContent = copy.live;
      const [alert] = toast.alerts;
      liveText.textContent = toast.alerts.length > 1 ? copy.multiple(toast.alerts.length)
        : copy.event(name(alert), alert.direction, value(alert.event.amountRaw));
    }
    replay.hidden = !visible || !view || !playing?.event;
    exitReplay.setAttribute('aria-label', copy.stop);
    if (!replay.hidden) {
      replayTitle.textContent = copy.replay + ' · ' + view.placeName(playing.event.place);
      const { direction, amountRaw } = playing.event;
      replayText.textContent = copy.event(name(playing.row), direction, direction === 'call' ? '' : value(amountRaw));
    }
  }
  function cancel() {
    task?.abort();
    task = null;
  }
  function syncNative() {
    const watched = view && canShow() ? entries : [];
    const block = getFeed()?.lastBlock;
    if (native) { native.update(watched, block); return; }
    if (!watched.length || nativeLoading) return;
    nativeLoading = import('../chain/watch-native.js').then(({ createWatchNative }) => {
      native = createWatchNative(net, highlight);
      syncNative();
    }).catch(() => {}).finally(() => { nativeLoading = null; });
  }
  function sync() {
    if (!canShow()) { syncNative(); cancel(); toast = null; stopReplay(); beams?.clear(); paint(); return; }
    const next = store.visit(), watched = store.addresses();
    if (next?.returnedAt !== visit?.returnedAt) {
      cancel();
      visit = next && { ...next, rows: new Map() };
    }
    if (watched !== entries) {
      if (entries.some(row => !watched.some(item => item.address === row.address))) cancel();
      entries = watched;
    }
    syncNative();
    paint();
    const missing = entries.filter(entry => !visit?.rows.has(entry.address));
    if (task || !visit || visit.dismissed || !missing.length) return;
    const request = task = new AbortController(), current = visit;
    const feed = getFeed();
    if (feedAt >= current.returnedAt && feed?.lastBlock) current.head ??= feed.lastBlock;
    void import('../city/watch-recap.js').then(({ loadWatchRecap }) =>
      loadWatchRecap({ net, addresses: missing, visit: current, head: current.head, blockSeconds: feed?.blockTime,
        signal: request.signal, onRow: row => {
          if (task !== request) return;
          current.rows.set(row.address, row);
          store.rememberRecap(current.returnedAt, row);
          paint();
        } })).then(result => { if (task === request) current.head = result.head; }).catch(() => {}).finally(() => {
      if (task !== request) return;
      task = null;
      if (missing.every(row => current.rows.has(row.address))) sync();
    });
  }
  function highlight(events, previous) {
    if (!view || !canShow() || !previous || !events.length) return;
    const now = performance.now();
    const alerts = takeAlerts(entries, events, Date.now(), previous);
    if (!alerts.length) return;
    for (const alert of alerts) beams.show(alert.place, now);
    toast = { alerts, until: now + visibleFor };
    paint();
    scheduleFrame();
  }
  function scheduleFrame() {
    if (frame == null && (toast || playing)) frame = requestAnimationFrame(update);
  }
  function update(now) {
    frame = null;
    if (toast) {
      live.style.opacity = String(Math.min(1, (toast.until - now) / 600));
      if (now >= toast.until) { toast = null; paint(); }
    }
    if (playing) {
      // 刚回到城市时画面可能卡一下，卡住的时间不算进展示时间，免得第一条一闪而过
      const stall = now - (playing.last ?? now);
      if (stall > 200) { playing.next += stall; playing.waitUntil += stall; }
      playing.last = now;
    }
    if (playing && now >= playing.next) {
      if (!view || view.focused() !== playing.place) {
        if (now >= playing.waitUntil) { stopReplay(); paint(); }
      } else {
        const event = playing.row.replay[playing.index];
        if (!event) stopReplay();
        else if (event.place !== playing.place) {
          playing.event = null;
          fly(event.place, true);
        } else {
          beams.show(event.place, now);
          playing.event = event;
          playing.index++;
          playing.next = now + (playing.index === playing.row.replay.length ? 1800 : stepMs);
          playing.waitUntil = playing.next + 4000;
        }
        paint();
      }
    }
    beams?.update(now);
    scheduleFrame();
  }
  bus.on('watch:change', key => { if (key === net.key) sync(); });
  bus.on('feed:status', status => { if (status.net?.key === net.key && status.rpcOk && status.lastBlock) feedAt = Date.now(); });
  bus.on('transfers', events => highlight(events, getFeed()?.lastBlock));
  bus.on('city:events', ({ ranges }) => native?.offer(ranges?.primary));
  bus.on('lang', paint);
  bus.on('season:state', paint);
  bus.on('tv', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', sync);
  return {
    sceneChanged(routed = false) {
      const next = mapView();
      if (next?.attach !== view?.attach) {
        detach?.();
        beams?.dispose();
        view = next;
        toast = null;
        if (view) {
          detach = view.attach(...nodes);
          beams = createWatchBeams(view.scene, view.camera, view.places, view.reduced);
        } else {
          host.append(...nodes);
          detach = beams = null;
        }
      }
      if (routed && playing && (route()?.place !== 'map' || route()?.focus !== playing.place)) stopReplay();
      sync();
    },
  };
}
