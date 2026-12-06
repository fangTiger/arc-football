import { lang, t } from './i18n-city.js';
import { count } from './readouts.js';
import { createBroadcastQueue } from './broadcast-queue.js';
import { broadcastEvent, broadcastText } from './broadcast-text.js';

export function createBroadcast({ element, button, select, reduced }) {
  const root = element('section', 'city-broadcast city-glass');
  const message = button('', () => { if (shown) select(shown.place); }, 'city-broadcast-message');
  const separator = element('span', 'city-broadcast-separator', ' · ');
  separator.setAttribute('aria-hidden', 'true');
  const heartbeat = button('', () => select('clock'), 'city-heart');
  root.append(message, separator, heartbeat);
  const queue = createBroadcastQueue();
  let shown, height;

  function paint() {
    const text = broadcastText(shown, lang());
    if (message.textContent !== text) message.textContent = text;
    message.disabled = !shown;
    heartbeat.textContent = height ? '#' + count(height) : t('cityStats');
    heartbeat.setAttribute('aria-label', t('cityAbout') + ' · ' + heartbeat.textContent);
  }

  return {
    root,
    localize: paint,
    head(value) { if (height !== value) { height = value; paint(); } },
    beat() {
      if (reduced) return;
      heartbeat.getAnimations().forEach(animation => animation.cancel());
      heartbeat.animate([{ boxShadow: '0 0 26px #7fe3ff' }, { boxShadow: '0 0 0 #0000' }], { duration: 420 });
    },
    events(compound, now) {
      for (const event of compound) {
        const entry = broadcastEvent(event);
        if (entry) queue.push(entry, now);
      }
    },
    sample(place, sample) { queue.push({ place, sample }, performance.now()); },
    update(now) {
      const next = queue.read(now);
      if (next === shown) return;
      const changedPlace = next?.place !== shown?.place;
      shown = next;
      paint();
      if (changedPlace && !reduced) {
        message.getAnimations().forEach(animation => animation.cancel());
        if (next) message.animate([
          { opacity: 0, transform: 'translateY(75%)' },
          { opacity: 1, transform: 'translateY(0)', offset: .05 },
          { opacity: 1, transform: 'translateY(0)', offset: .95 },
          { opacity: 0, transform: 'translateY(-75%)' },
        ], { duration: 6000 });
      }
    },
  };
}
