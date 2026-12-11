import { Vector3 } from 'three';
import { DISTRICTS } from './catalog.js';
import { t } from './i18n-city-common.js';

export function element(tag, cls, value) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value != null) el.textContent = value;
  return el;
}

function labelButton(className, color) {
  const el = element('button', className);
  el.type = 'button';
  el.style.setProperty('--district', color);
  return el;
}

function createPlaceLabel({ id, district, at, base, status }) {
  const el = labelButton('city-pin', DISTRICTS[district]?.color ?? '#8fe3ff');
  const pill = element('span'), planned = element('small'), metric = element('small', 'city-hot');
  el.append(pill, planned, metric);
  el.dataset.place = id;
  return { id, point: at, base, el, pill, planned, metric, status,
    priority: id === 'stadium' ? 4 : status === 'planned' ? 1 : 3 };
}

export function createMapLabels(places) {
  const labels = Object.entries(DISTRICTS).map(([id, { label: [x, z], color }]) => ({
    id, district: true, priority: 2, point: new Vector3(x, 32, z),
    el: labelButton('city-district', color),
  }));
  for (const place of Object.values(places)) {
    labels.push(createPlaceLabel(place));
  }
  return labels;
}

export function localizeMapLabel(label) {
  const { id, el, pill, planned, status } = label;
  (pill ?? el).textContent = t('cityPlace_' + id);
  if (planned) planned.textContent = status === 'planned' ? t('cityStatus_planned') : '';
  label.width = 0;
}
