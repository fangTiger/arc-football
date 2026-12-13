import { broadcastShort } from './broadcast-text.js';
import { lang } from './i18n-city-common.js';
import { fitsLabel } from './label-layout.js';
import { element } from './map-labels.js';

const maxNotes = 3;
const lifetime = show => show.entry.tier === 'major' ? 3800 : 3000;

export function visibleSpectacleNotes(shows, now) {
  return shows.filter(show => now >= show.at && now - show.at < lifetime(show))
    .sort((a, b) => Number(b.entry.tier === 'major') - Number(a.entry.tier === 'major') || b.at - a.at)
    .slice(0, maxNotes);
}

export function placeSpectacleNote(pin, width, height, occupied, viewportWidth, viewportHeight) {
  const gap = 8, x = (pin.left + pin.right - width) / 2, y = (pin.top + pin.bottom - height) / 2;
  for (const [left, top] of [
    [pin.right + gap, y], [pin.left - gap - width, y], [x, pin.top - gap - height], [x, pin.bottom + gap],
    [pin.right + gap, pin.top - height], [pin.left - gap - width, pin.top - height],
  ]) {
    const rect = { left, top, right: left + width, bottom: top + height };
    if (fitsLabel(rect, occupied, viewportWidth, viewportHeight)) return rect;
  }
}

export function createSpectacleLabels(layer, labels) {
  const pins = new Map(labels.filter(label => !label.district).map(label => [label.id, label]));
  const notes = Array.from({ length: maxNotes }, () => {
    const el = element('span', 'city-spectacle-note');
    el.hidden = true;
    layer.append(el);
    return { el };
  });
  let active = false;

  return {
    sync(shows, now) {
      if (!active && !shows.length) return;
      active = Boolean(shows.length);
      for (const [id, label] of pins) {
        const tier = shows.find(show => show.entry.place === id)?.entry.tier;
        if (label.spectacle === tier) continue;
        label.spectacle = tier;
        if (tier) label.el.dataset.spectacle = tier;
        else delete label.el.dataset.spectacle;
        label.width = 0;
      }
      const visible = visibleSpectacleNotes(shows, now);
      for (let i = 0; i < maxNotes; i++) {
        const note = notes[i], show = visible[i];
        note.show = show;
        if (!show) note.el.hidden = true;
      }
    },
    layout(occupied, now) {
      for (const note of notes) {
        const { el, show } = note;
        const pin = show && pins.get(show.entry.place);
        if (!pin?.rect || pin.el.hidden) { el.hidden = true; continue; }
        const language = lang();
        if (note.entry !== show.entry || note.language !== language) {
          note.entry = show.entry;
          note.language = language;
          el.textContent = broadcastShort(show.entry, language);
          el.style.setProperty('--district', pin.el.style.getPropertyValue('--district'));
          el.dataset.tone = show.entry.tier;
          note.width = 0;
        }
        if (!note.width) {
          el.hidden = false;
          note.width = el.offsetWidth;
          note.height = el.offsetHeight;
        }
        const rect = placeSpectacleNote(pin.rect, note.width, note.height, occupied, innerWidth, innerHeight);
        el.hidden = !rect;
        if (!rect) continue;
        const remaining = lifetime(show) - (now - show.at);
        el.style.opacity = Math.min(1, remaining / 640);
        el.style.left = rect.left.toFixed(1) + 'px';
        el.style.top = rect.top.toFixed(1) + 'px';
        occupied.push(rect);
      }
    },
  };
}
