import { lang, t } from './i18n-city.js';
import { count } from './readouts.js';
import { createBroadcastQueue } from './broadcast-queue.js';
import { broadcastEvent, broadcastText, broadcastTime } from './broadcast-text.js';

export function createBroadcast({ element, button, select, reduced }) {
  const root = element('section', 'city-broadcast city-glass');
  const message = button('', () => { if (shown) select(shown.place); }, 'city-broadcast-message');
  const label = element('span', 'city-broadcast-label');
  const age = element('span', 'city-broadcast-age');
  const heartbeat = button('', () => select('clock'), 'city-heart');
  root.append(label, message, age, heartbeat);
  const queue = createBroadcastQueue();
  let shown, height, elapsed, connected;

  function paint() {
    label.textContent = lang() === 'zh' ? '城市广播' : 'City feed';
    const text = broadcastText(shown, lang(), connected);
    age.textContent = elapsed == null ? '' : broadcastTime(elapsed, lang());
    if (message.textContent !== text) message.title = message.textContent = text;
    message.disabled = !shown;
    heartbeat.textContent = height ? '#' + count(height) : '—';
    heartbeat.setAttribute('aria-label', t('cityAbout') + ' · ' + heartbeat.textContent);
  }

  return {
    root,
    localize: paint,
    head(value, ready) {
      if (height === value && connected === ready) return;
      height = value;
      connected = ready;
      paint();
    },
    beat() {
      if (reduced) return;
      heartbeat.getAnimations().forEach(animation => animation.cancel());
      heartbeat.animate([{ boxShadow: '0 0 26px #7fe3ff' }, { boxShadow: '0 0 0 #0000' }], { duration: 420 });
    },
    canHighlight: queue.canHighlight,
    highlight: queue.highlight,
    clearHighlight: queue.clearHighlight,
    events(compound, now) {
      for (const event of compound) {
        const entry = broadcastEvent(event);
        if (entry) queue.push(entry, now);
      }
    },
    sample(place, sample) { queue.push({ place, sample }, performance.now()); },
    update(now) {
      const live = queue.read(now);
      const latest = live ? null : queue.latest(now);
      const next = live ?? latest?.entry;
      const nextAge = latest ? Math.floor((now - latest.at) / 60_000) * 60_000 : null;
      if (next === shown && elapsed === nextAge) return;
      const changed = next !== shown;
      shown = next;
      elapsed = nextAge;
      paint();
      if (changed && live && !reduced) {
        message.getAnimations().forEach(animation => animation.cancel());
        message.animate([{ opacity: 0, transform: 'translateY(60%)' }, { opacity: 1 }], { duration: 260 });
      }
    },
  };
}
