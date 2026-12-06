// 地图 HUD 的节点和定位都局限在自己的根节点内。
import { Vector3 } from 'three';
import { t } from './i18n-city.js';
import { DISTRICTS } from './catalog.js';
import { name, count, stats, placeSummary, pulseKeys, pulseLabel, pulseValues } from './readouts.js';

function element(tag, cls, value) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value != null) node.textContent = value;
  return node;
}

function button(value, action, cls) {
  const el = element('button', cls, value);
  el.type = 'button';
  el.onclick = action;
  return el;
}

export function createCityHud({ places, net, contracts, low, reduced, openedAt }) {
  const root = element('section', 'city-hud');
  root.hidden = true;
  const glass = 'city-glass';
  const brand = element('header', 'city-brand ' + glass);
  const title = element('h1');
  const overview = button('', () => actions.select(null));
  overview.hidden = true;
  const watch = button('', () => actions.enter('stadium'), 'city-watch city-primary');
  brand.append(title, watch, overview);
  const tour = button('', () => actions.tour(), 'city-tour ' + glass);
  const hint = element('p', 'city-controls-hint');
  const heartbeat = button('', () => actions.select('clock'), 'city-heart ' + glass);
  const notice = element('div', 'city-notice ' + glass);
  notice.hidden = true;
  const panel = element('aside', 'city-panel ' + glass);
  panel.hidden = true;
  const card = element('aside', 'city-hover ' + glass);
  card.hidden = true;
  const hoverStatus = element('small'), hoverName = element('strong'), hoverData = element('span');
  card.append(hoverStatus, hoverName, hoverData);
  const tags = element('div', 'city-labels');
  const pulse = element('section', 'city-pulse ' + glass);
  const pulseCells = pulseKeys.map(key => {
    const cell = element('div');
    const val = element('b'), text = element('span');
    cell.append(val, text); pulse.append(cell);
    return { key, val, text };
  });
  const disclaimer = element('small', 'city-disclaimer');
  const onboarding = element('aside', 'city-onboard ' + glass);
  const stepText = element('p'), stepNext = button('', advanceHint);
  onboarding.append(stepText, stepNext);
  root.append(brand, tour, heartbeat, notice, tags, hint, panel, card, pulse, disclaimer, onboarding);
  document.body.append(root);

  const tourIds = ['stadium', 'fx', 'bridge', 'bazaar', 'lighthouse', 'mint', 'clock'];
  const labels = Object.entries(DISTRICTS).map(([id, d]) => ({
    id, district: true, point: new Vector3(d.label[0], 32, d.label[1]), el: element('span', 'city-district'),
  }));
  for (const p of Object.values(places)) {
    const el = button('', () => actions.select(p.id), 'city-pin');
    const pill = element('span'), metric = element('small');
    el.replaceChildren(pill, metric);
    el.style.setProperty('--district', DISTRICTS[p.district]?.color ?? '#8fe3ff');
    labels.push({ id: p.id, point: p.at, el, pill, metric });
  }
  for (const label of labels) tags.append(label.el);

  let actions, data = {}, focused, hovering, panelMetric, about, aboutStatus, touring, noticeKey;
  let step = 0, height;
  try { if (localStorage.getItem('arc-city-hints') === 'seen') step = 3; } catch { /* 界面提示仍可关闭 */ }
  const isTv = () => document.body.classList.contains('tv');
  const projected = new Vector3();
  function advanceHint() {
    step++;
    if (step >= 3) {
      try { localStorage.setItem('arc-city-hints', 'seen'); } catch { /* 界面提示仍可关闭 */ }
    }
    hints();
  }

  function hints() {
    onboarding.hidden = step >= 3;
    if (step < 3) stepText.textContent = t('cityHint' + (step + 1));
    stepNext.textContent = t(step === 2 ? 'cityHintDone' : 'cityHintNext');
  }

  function paintPanel(p, preserve = false) {
    if (!preserve) about = p?.id === 'clock';
    focused = p;
    panel.hidden = !p;
    overview.hidden = !p;
    panelMetric = aboutStatus = null;
    if (!p) return;
    const status = element('small', 'city-kicker', name(p.district) + ' · ' + t('cityStatus_' + p.status));
    const heading = element('h2', '', name(p.id));
    const description = element('p', '', t('cityDesc_' + p.id));
    const content = [status, heading, description];
    if (p.status !== 'planned') {
      panelMetric = element('p', 'city-metric', placeSummary(p, data));
      content.push(panelMetric);
      if (p.id === 'fx' && net.key === 'testnet') content.push(element('small', '', t('cityTestnet')));
      if (p.id === 'clock' && about) {
        const details = element('section', 'city-about');
        const list = element('ul');
        for (const [address, { role }] of Object.entries(contracts)) list.append(element('li', '', role.toUpperCase() + ' · ' + address));
        aboutStatus = element('p');
        details.append(element('h3', '', t('cityAbout')), element('p', '', t('citySources')), list,
          element('p', '', t('cityBudget')), element('p', '', t('cityERC20')), aboutStatus, element('p', '', t('cityDisclaimer')));
        content.push(details);
      }
      const hops = element('div', 'city-hop');
      hops.append(element('small', '', t('cityHop')));
      for (const id of tourIds.filter(id => id !== p.id)) hops.append(button(name(id), () => actions.select(id)));
      content.push(hops);
    }
    const buttons = element('div', 'city-actions');
    if (p.status !== 'planned' && p.id !== 'clock') buttons.append(button(
      t(p.id === 'stadium' ? 'cityEnterMatch' : 'cityEnter'), () => actions.enter(p.id), 'city-primary',
    ));
    buttons.append(button(t('cityHome'), () => actions.select(null)));
    content.push(buttons);
    panel.replaceChildren(...content);
    updateDetails();
  }

  function hoverSummary(place) {
    return place.status === 'planned' ? t('cityDesc_' + place.id) : placeSummary(place, data);
  }

  function updateDetails() {
    if (panelMetric) panelMetric.textContent = placeSummary(focused, data);
    if (aboutStatus) aboutStatus.textContent = t('cityBackoff', { n: data.status?.level ?? 0 }) +
      (data.fog == null ? '' : ' · ' + t('cityFog' + data.fog));
    if (hovering) hoverData.textContent = hoverSummary(hovering);
  }

  function updateHead(value) {
    height = value;
    heartbeat.textContent = t('cityHead') + ' · ' + (height ? '#' + count(height) : stats());
  }

  function updateData(value) {
    data = value;
    pulseValues(value).forEach((text, i) => { pulseCells[i].val.textContent = text; });
    updateClock();
    updateDetails();
  }

  function updateClock() {
    for (const cell of pulseCells) {
      const label = pulseLabel(cell.key, openedAt, Date.now());
      if (cell.text.textContent !== label) cell.text.textContent = label;
    }
  }

  function localize() {
    title.textContent = t('cityName');
    hint.textContent = t(low ? 'cityTouch' : 'cityControls');
    overview.textContent = t('cityHome');
    watch.textContent = t('cityWatch');
    tour.textContent = t(touring ? 'cityTourStop' : 'cityTour');
    disclaimer.textContent = t('cityDisclaimer');
    for (const { id, el, pill } of labels) (pill ?? el).textContent = name(id);
    if (noticeKey) notice.textContent = t('cityUnknown');
    if (focused) paintPanel(focused, true);
    hints();
    updateHead(height);
    updateData(data);
  }

  localize();
  return {
    tv: isTv,
    interact(value) { actions = value; },
    show(value) { root.hidden = !value; },
    dispose() { root.remove(); },
    localize,
    data: updateData,
    head: updateHead,
    clock: updateClock,
    panel: paintPanel,
    notice(key) { noticeKey = key; notice.hidden = !key; notice.textContent = key ? t('cityUnknown') : ''; },
    flying(value) { root.classList.toggle('city-flying', value); },
    touring(value) { touring = value; tour.textContent = t(value ? 'cityTourStop' : 'cityTour'); },
    beat() {
      if (reduced) return;
      heartbeat.getAnimations().forEach(animation => animation.cancel());
      heartbeat.animate([{ boxShadow: '0 0 26px #7fe3ff' }, { boxShadow: '0 4px 20px #0004' }], { duration: 420 });
    },
    hover(place, pointer) {
      card.hidden = !place;
      if (!place) { hovering = null; return; }
      if (place !== hovering) {
        hoverStatus.textContent = name(place.district) + ' · ' + t('cityStatus_' + place.status);
        hoverName.textContent = name(place.id);
        hoverData.textContent = hoverSummary(place);
        hovering = place;
      }
      card.style.left = Math.min(innerWidth - 265, pointer.clientX + 15) + 'px';
      const top = Math.max(brand.offsetTop + brand.offsetHeight + 8, pointer.clientY + 18);
      card.style.top = Math.min(innerHeight - 105, top) + 'px';
    },
    labels(camera, { focus, near, flight }) {
      const hot = Object.entries(data.heatMap?.places ?? {}).filter(([, ratio]) => ratio > 1)
        .sort((a, b) => b[1] - a[1]).slice(0, low || data.low ? 2 : 3);
      for (const { id, district, point, el, metric } of labels) {
        const ratio = hot.find(([place]) => place === id)?.[1];
        const base = district || id === 'stadium' || id === 'bridge';
        const vis = !flight && !isTv() && (base || ratio || (near && places[id]?.status !== 'planned') || focus?.id === id);
        projected.copy(point).project(camera);
        if (district && !near && !focus) {
          projected.x = Math.max(-.82, Math.min(.82, projected.x));
          projected.y = Math.max(-.62, Math.min(.72, projected.y));
        }
        el.hidden = !vis || projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > .93 || Math.abs(projected.y) > .93;
        if (el.hidden) continue;
        el.style.left = ((projected.x + 1) * innerWidth / 2).toFixed(1) + 'px';
        el.style.top = ((1 - projected.y) * innerHeight / 2).toFixed(1) + 'px';
        if (metric) {
          const text = id === 'bridge' ? placeSummary(places[id], data) : ratio ? ratio.toFixed(2) + '×' : '';
          if (metric.textContent !== text) metric.textContent = text;
        }
      }
    },
  };
}
