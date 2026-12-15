import { lang, t } from './i18n-city.js';
import { count } from './readouts.js';
import { createBroadcastQueue } from './broadcast-queue.js';
import { broadcastEvent, broadcastText, broadcastTime } from './broadcast-text.js';

export function createBroadcast({ element, button, select, reduced }) {
  const root = element('section', 'city-broadcast city-glass');
  const message = button('', () => { const entry = replay ? replay.entry : shown; if (entry) select(entry.place); }, 'city-broadcast-message');
  const label = element('span', 'city-broadcast-label');
  const age = element('span', 'city-broadcast-age');
  const heartbeat = button('', () => select('clock'), 'city-heart');
  root.append(label, message, age, heartbeat);
  const queue = createBroadcastQueue();
  let shown, height, elapsed, connected, replay, festive;

  function paint() {
    label.textContent = lang() === 'zh' ? '城市广播' : 'City feed';
    const entry = replay ? replay.entry : shown;
    const templates = entry?.kind === 'whale' && (replay || !entry.sleigh) ? undefined : festive;
    const text = replay && !entry ? t('cityRewindStatus')
      : broadcastText(entry, lang(), replay ? true : connected, true, false, templates);
    age.textContent = replay || elapsed == null ? '' : broadcastTime(elapsed, lang());
    if (message.textContent !== text) message.title = message.textContent = text;
    message.disabled = replay ? !replay.entry : !shown;
    heartbeat.textContent = replay ? '⟲' : height ? '#' + count(height) : '—';
    heartbeat.setAttribute('aria-label', t('cityAbout') + ' · ' + heartbeat.textContent);
  }

  return {
    root,
    localize: paint,
    season(templates) { festive = templates; paint(); },
    rewind(entry, active) {
      if (Boolean(replay) === active && replay?.entry === entry) return;
      replay = active ? { entry } : null;
      message.getAnimations().forEach(animation => animation.cancel());
      heartbeat.getAnimations().forEach(animation => animation.cancel());
      paint();
    },
    head(value, ready) {
      if (height === value && connected === ready) return;
      height = value;
      connected = ready;
      paint();
    },
    beat() {
      if (reduced || replay) return;
      heartbeat.getAnimations().forEach(animation => animation.cancel());
      heartbeat.animate([{ boxShadow: '0 0 26px #7fe3ff' }, { boxShadow: '0 0 0 #0000' }], { duration: 420 });
    },
    canHighlight: queue.canHighlight,
    highlight(entry, now, show) {
      if (show?.sleigh) entry = { ...entry, sleigh: true };
      queue.highlight(window.__debug?.promoBroadcast && show?.hash
        ? { ...entry, promoHash: show.hash, promoTime: show.eventAt } : entry, now);
    },
    clearHighlight: queue.clearHighlight,
    events(compound, now) {
      for (const event of compound) {
        const entry = broadcastEvent(event);
        if (entry) queue.push(window.__debug?.promoBroadcast
          ? { ...entry, promoHash: event.hash, promoTime: event.blockTime ?? event.seenAt } : entry, now);
      }
    },
    sample(place, sample) { queue.push({ place, sample }, performance.now()); },
    update(now) {
      if (replay) return;
      const live = queue.read(now);
      const latest = live ? null : queue.latest(now);
      const next = live ?? latest?.entry;
      const nextAge = latest ? Math.floor((now - latest.at) / 60_000) * 60_000 : null;
      if (next === shown && elapsed === nextAge) return;
      const changed = next !== shown;
      shown = next;
      elapsed = nextAge;
      paint();
      if (changed && live) window.__debug?.promoBroadcast?.(shown);
      if (changed && live && !reduced) {
        message.getAnimations().forEach(animation => animation.cancel());
        message.animate([{ opacity: 0, transform: 'translateY(60%)' }, { opacity: 1 }], { duration: 260 });
      }
    },
  };
}
