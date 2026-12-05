import { bus } from '../bus.js';
import { t } from '../world/i18n-city-common.js';
import { REGISTRY } from '../city/registry.js';
import { BRIDGE, DISTRICTS, LAYOUT } from '../world/catalog.js';
import { name, placeSummary, pulseKeys, pulseLabel, pulseValues } from '../world/readouts.js';
import '../world/hud-common.css';
import './city-lite.css';

const svgNS = 'http://www.w3.org/2000/svg';
const places = [...LAYOUT, BRIDGE];

function element(tag, cls, value) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value != null) node.textContent = value;
  return node;
}

function glyph(id, color) {
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.color = color;
  const shape = document.createElementNS(svgNS, 'path');
  const silhouettes = {
    stadium: 'M16 6c-6 0-11 5-11 10s5 10 11 10 11-5 11-10S22 6 16 6ZM10 13h12v6H10Z',
    bridge: 'M3 24h26M8 24V9m16 15V9M8 11l8 10 8-10M3 19h26',
    clock: 'M10 28V10l6-6 6 6v18M13 13h6v6h-6z',
    lighthouse: 'M10 27h12l-2-15h-8Zm1-15h10V7H11zM4 6l6 2m12 0 6-2',
  };
  shape.setAttribute('d', silhouettes[id] ?? 'M6 27h20M8 27V11l7-5 9 5v16M12 13h3m3 0h3m-9 5h3m3 0h3m-9 5h3m3 0h3');
  shape.setAttribute('fill', 'none');
  shape.setAttribute('stroke', 'currentColor');
  shape.setAttribute('stroke-width', '1.25');
  svg.append(shape);
  return svg;
}

export function createLiteCity(engine, stadium, { openedAt }) {
  let root, title, label, disclaimer, list, pulseCells, rows, groups, notice, route, go, listeners;
  let data, nextClock = 0;

  function updateClock() {
    for (const { key, caption } of pulseCells) {
      const label = pulseLabel(key, openedAt, Date.now());
      if (caption.textContent !== label) caption.textContent = label;
    }
  }

  function update() {
    for (const [place, row] of rows) {
      row.metric.textContent = placeSummary(place, data);
      if (row.backoff) row.backoff.textContent = t('cityBackoff', { n: data.status?.level ?? 0 });
    }
    pulseValues(data).forEach((value, i) => { pulseCells[i].value.textContent = value; });
    updateClock();
  }

  function localize() {
    title.textContent = t('cityName');
    label.textContent = t('cityLite');
    disclaimer.textContent = t('cityDisclaimer');
    notice.textContent = t('cityUnknown');
    for (const [district, heading] of groups) heading.textContent = district === 'center' ? name('stadium') : name(district);
    for (const [place, row] of rows) {
      row.title.textContent = name(place.id);
      row.status.textContent = t('cityStatus_' + place.status);
      row.details.textContent = t('cityDesc_' + place.id);
      if (row.action) row.action.textContent = t(place.id === 'stadium' ? 'cityEnterMatch' : 'cityEnter');
      if (row.explanation) paintClock(row);
    }
    update();
  }

  function paintRoute() {
    notice.hidden = !route.notice;
    for (const [place, row] of rows) {
      const selected = route.focus === place.id;
      row.button.setAttribute('aria-expanded', String(selected));
      row.panel.hidden = !selected;
      if (selected) row.button.scrollIntoView({ block: 'nearest' });
    }
  }

  function paintClock({ explanation, backoff }) {
    const contracts = REGISTRY[data.feed.net.key]?.contracts ?? {};
    const sources = element('ul');
    for (const [address, { role }] of Object.entries(contracts)) {
      sources.append(element('li', '', role.toUpperCase() + ' · ' + address));
    }
    explanation.replaceChildren(element('h3', '', t('cityAbout')), element('p', '', t('citySources')), sources,
      element('p', '', t('cityBudget')), element('p', '', t('cityERC20')), backoff, element('p', '', t('cityDisclaimer')));
  }

  function makeRow(place, list, color) {
    const li = element('li');
    const button = element('button', 'lite-row');
    button.type = 'button';
    const title = element('strong'), status = element('small'), metric = element('span', 'lite-metric');
    button.append(glyph(place.id, color), title, status, metric);
    const panel = element('div', 'lite-details');
    const details = element('p');
    panel.append(details);
    const action = place.id === 'stadium' || place.status === 'open-soon' ? element('button', 'city-primary') : null;
    const explanation = place.id === 'clock' ? element('section', 'city-about') : null;
    const backoff = explanation && element('p');
    if (action) {
      action.type = 'button';
      action.onclick = () => go(place.id);
      panel.append(action);
    }
    if (explanation) panel.append(explanation);
    button.onclick = () => place.id === 'stadium' ? go('stadium') : go('map', { focus: route.focus === place.id ? null : place.id });
    li.append(button, panel);
    list.append(li);
    rows.set(place, { button, title, status, metric, panel, details, action, explanation, backoff });
  }

  const city = {
    id: 'map', quality: '2d', scene: null, camera: null,
    mount(ctx) {
      root = element('main', 'city-hud city-lite');
      root.dataset.cityMode = '2d';
      const brand = element('header', 'city-brand city-glass');
      title = element('h1');
      label = element('small', 'lite-mode');
      brand.append(title, label);
      list = element('section', 'lite-list');
      notice = element('p', 'lite-notice');
      list.append(notice);
      rows = new Map(); groups = new Map();
      for (const [district, color] of [['center', '#8fe3ff'], ...Object.entries(DISTRICTS).map(([id, d]) => [id, d.color])]) {
        const section = element('section', 'city-glass');
        const heading = element('h2'), items = element('ul');
        heading.style.color = color;
        groups.set(district, heading);
        section.append(heading, items);
        for (const place of places.filter(p => p.district === district)) makeRow(place, items, color);
        list.append(section);
      }
      const pulse = element('section', 'city-pulse city-glass');
      pulseCells = pulseKeys.map(key => {
        const cell = element('div'), value = element('b'), caption = element('span');
        cell.append(value, caption); pulse.append(cell);
        return { key, value, caption };
      });
      disclaimer = element('small', 'city-disclaimer');
      root.append(brand, list, pulse, disclaimer);
      document.body.append(root);
      city.resume(ctx);
    },
    resume(ctx) {
      ({ route, go } = ctx);
      document.body.classList.add('city-active', 'city-lite-active');
      root.hidden = false;
      const status = window.__debug.city();
      data = { feed: stadium.feedStatus(), status, heat: status.heat, settle: status.lastSettle, settleAt: status.heat['fx.settle']?.lastAt };
      localize();
      paintRoute();
      listeners = new AbortController();
      addEventListener('keydown', e => {
        if (e.key === 'Escape' && route.focus) go('map');
      }, { signal: listeners.signal });
      for (const unsubscribe of [
        bus.on('lang', localize),
        bus.on('feed:status', feed => { data.feed = feed; update(); }),
        bus.on('city:status', status => {
          Object.assign(data, { status, heat: status.heat, settle: status.lastSettle, settleAt: status.heat['fx.settle']?.lastAt });
          update();
        }),
      ]) listeners.signal.addEventListener('abort', unsubscribe, { once: true });
    },
    onRoute(next) { route = next; paintRoute(); },
    update(dt, now) { if (now >= nextClock) { nextClock = now + 1000; updateClock(); } },
    suspend() { listeners.abort(); root.hidden = true; document.body.classList.remove('city-active', 'city-lite-active'); },
    dispose() { root.remove(); },
    stats: () => ({ webgl: engine.webgl }),
  };
  return city;
}
