// 地图 HUD 的节点和定位都局限在自己的根节点内。
import { Vector3 } from 'three';
import { lang, t } from './i18n-city.js';
import { DISTRICTS } from './catalog.js';
import { count, name, placeSummary, pulseKeys, pulseLabel, pulseValues } from './readouts.js';
import { createBroadcast } from './broadcast.js';

// 总览给靠得很近的标注错开锚点，屏幕上的实际重叠仍按优先级隐藏。
const OVERVIEW_OFFSETS = { finance: [-42, 27], gold: [-30, -78], post: [-36, 0] };
const NO_OFFSET = [0, 0];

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
  const broadcast = createBroadcast({ element, button, select: id => actions.select(id), reduced });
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
  const onboarding = element('aside', 'city-onboard ' + glass);
  const stepText = element('p'), stepNext = button('', advanceHint);
  onboarding.append(stepText, stepNext);
  root.append(brand, tour, broadcast.root, notice, tags, hint, panel, card, pulse, onboarding);
  document.body.append(root);

  const tourIds = ['stadium', 'fx', 'bridge', 'bazaar', 'lighthouse', 'mint', 'clock'];
  const labels = Object.entries(DISTRICTS).map(([id, d]) => ({
    id, district: true, priority: 2, point: new Vector3(d.label[0], 32, d.label[1]),
    el: button('', () => actions.flyToDistrict(id), 'city-district'),
  }));
  for (const p of Object.values(places)) {
    const el = button('', () => actions.select(p.id), 'city-pin');
    const pill = element('span'), planned = element('small'), metric = element('small', 'city-hot');
    el.replaceChildren(pill, planned, metric);
    el.dataset.place = p.id;
    el.onpointerenter = e => { if (e.pointerType === 'mouse') actions.hoverLabel(p, e); };
    el.onpointermove = e => { if (e.pointerType === 'mouse') actions.hoverLabel(p, e); };
    el.onpointerleave = () => actions.hoverLabel(null);
    el.style.setProperty('--district', DISTRICTS[p.district]?.color ?? '#8fe3ff');
    const priority = p.id === 'stadium' ? 4 : p.status === 'planned' ? 1 : 3;
    labels.push({ id: p.id, point: p.at, el, pill, planned, metric, priority });
  }
  for (const label of labels) {
    if (label.district) {
      label.el.style.setProperty('--district', DISTRICTS[label.id].color);
      label.el.onpointerenter = event => { if (event.pointerType === 'mouse') actions.hoverDistrict(label.id); };
      label.el.onpointerleave = () => actions.hoverDistrict(null);
    }
    tags.append(label.el);
  }

  let actions, data = {}, focused, hovering, panelMetric, aboutStatus, clockStatus, clockUpdated, touring, noticeKey;
  let step = 0, hoverPointer;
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
    const expanded = preserve && panel.querySelector('details')?.open;
    focused = p;
    panel.hidden = !p;
    panelMetric = aboutStatus = clockStatus = clockUpdated = null;
    if (!p) return;
    const status = element('small', 'city-kicker', name(p.district) + ' · ' + t('cityStatus_' + p.status));
    const heading = element('h2', '', name(p.id));
    const description = element('p', '', t('cityDesc_' + p.id));
    const content = p.id === 'clock' ? [heading] : [status, heading, description];
    if (p.status !== 'planned') {
      panelMetric = element('p', 'city-metric', placeSummary(p, data));
      content.push(panelMetric);
      if (p.id === 'fx' && net.key === 'testnet') content.push(element('small', '', t('cityTestnet')));
      if (p.id === 'clock') {
        clockStatus = element('p');
        clockUpdated = element('p');
        const details = element('details', 'city-about');
        details.open = Boolean(expanded);
        const list = element('ul');
        for (const [address, { role }] of Object.entries(contracts)) {
          const row = element('li', '', role.toUpperCase() + ' · ' + address + ' ');
          row.append(button(t('copy'), async event => {
            const control = event.currentTarget;
            try { await navigator.clipboard.writeText(address); control.textContent = t('copied'); }
            catch { control.textContent = t('copyFail'); }
          }));
          list.append(row);
        }
        aboutStatus = element('p');
        details.append(element('summary', '', t('cityTechnical')), element('p', '', t('citySources')), aboutStatus,
          element('p', '', t('cityBudget')), element('p', '', t('cityERC20')), list);
        content.push(clockStatus, clockUpdated, details);
      }
      const hops = element('div', 'city-hop');
      hops.append(element('small', '', t('cityHop')));
      for (const id of tourIds.filter(id => id !== p.id)) hops.append(button(name(id), () => actions.select(id)));
      if (p.id !== 'clock') content.push(hops);
    }
    const buttons = element('div', 'city-actions');
    if (p.status !== 'planned' && p.id !== 'clock') buttons.append(button(
      t(p.id === 'stadium' ? 'cityEnterMatch' : 'cityEnter'), () => actions.enter(p.id), 'city-primary',
    ));
    if (buttons.childElementCount) content.push(buttons);
    panel.replaceChildren(...content);
    updateDetails();
  }

  function updateDetails() {
    if (panelMetric) panelMetric.textContent = placeSummary(focused, data);
    if (aboutStatus) aboutStatus.textContent = t('cityBackoff', { n: data.status?.level ?? 0 }) +
      (data.fog == null ? '' : ' · ' + t('cityFog' + data.fog));
    if (clockStatus) {
      clockStatus.textContent = t(data.feed?.rpcOk === false ? 'cityRetrying' : data.feed?.lastBlock ? 'citySynced' : 'cityConnecting');
      clockUpdated.textContent = t('cityUpdated', { time: data.feedAt ? new Date(data.feedAt).toLocaleTimeString(lang(), {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }) : '—' });
    }
    if (hovering) hoverData.textContent = placeSummary(hovering, data);
  }

  function updateData(value) {
    data = value;
    const values = pulseValues(value);
    values.forEach((text, i) => { pulseCells[i].val.textContent = text; });
    pulseCells[2].text.hidden = values[2] === t('cityQuiet');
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
    for (const label of labels) {
      const { id, el, pill, planned, metric } = label;
      if (metric) metric.title = t('cityHeatHint');
      (pill ?? el).textContent = name(id);
      if (planned) planned.textContent = places[id].status === 'planned' ? t('cityStatus_planned') : '';
      label.width = 0;
    }
    if (noticeKey) notice.textContent = t('cityUnknown');
    if (focused) paintPanel(focused, true);
    hints();
    if (hovering) paintHover(hovering, hoverPointer, true);
    broadcast.localize();
    updateData(data);
  }

  function paintHover(place, pointer, force = false) {
    card.hidden = !place;
    if (place && (place !== hovering || force)) {
      hoverStatus.textContent = name(place.district) + ' · ' + t('cityStatus_' + place.status);
      hoverName.textContent = name(place.id);
      hoverData.textContent = placeSummary(place, data);
    }
    hovering = place;
    if (!place || (pointer === hoverPointer && !force)) return;
    hoverPointer = pointer;
    const anchor = pointer.target?.closest('.city-pin')?.getBoundingClientRect();
    const left = anchor ? anchor.x + (anchor.width - card.offsetWidth) / 2 : pointer.clientX + 22;
    const top = (anchor?.top ?? pointer.clientY) - card.offsetHeight - 12;
    card.style.left = Math.max(12, Math.min(innerWidth - card.offsetWidth - 12, left)) + 'px';
    card.style.top = Math.max(68, top) + 'px';
  }

  localize();
  return {
    tv: isTv,
    interact(value) { actions = value; },
    show(value) { root.hidden = !value; },
    dispose() { root.remove(); },
    localize,
    data: updateData,
    broadcast,
    head: broadcast.head,
    beat: broadcast.beat,
    overview(value) { overview.hidden = !value; },
    clock: updateClock,
    panel: paintPanel,
    notice(key) { noticeKey = key; notice.hidden = !key; notice.textContent = key ? t('cityUnknown') : ''; },
    flying(value) { root.classList.toggle('city-flying', value); },
    touring(value) { touring = value; tour.textContent = t(value ? 'cityTourStop' : 'cityTour'); },
    hover: paintHover,
    labels(camera, { focus, district: selectedDistrict, near, flight }) {
      if (flight || isTv()) return;
      const hot = Object.entries(data.heatMap?.places ?? {}).filter(([, ratio]) => ratio > 1)
        .sort((a, b) => b[1] - a[1]).slice(0, low || data.low ? 2 : 3);
      const candidates = [];
      for (const label of labels) {
        const { id, district, point, el, metric } = label;
        const ratio = hot.find(([place]) => place === id)?.[1];
        const base = district || id === 'stadium' || id === 'bridge';
        const visible = selectedDistrict ? district ? id === selectedDistrict : places[id]?.district === selectedDistrict
          : (!low && !focus) || base || ratio || (near && places[id]?.status !== 'planned') || focus?.id === id;
        projected.copy(point).project(camera);
        if (selectedDistrict && visible) {
          projected.x = Math.max(-.86, Math.min(.86, projected.x));
          projected.y = Math.max(-.69, Math.min(.73, projected.y));
        }
        if (low && district && !near && !focus) {
          projected.x = Math.max(-.82, Math.min(.82, projected.x));
          projected.y = Math.max(-.62, Math.min(.72, projected.y));
        }
        if (!visible || projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > .95 || Math.abs(projected.y) > .95) {
          el.hidden = true;
          continue;
        }
        if (metric) {
          const text = ratio ? ratio.toFixed(2) + '×' : '';
          if (metric.textContent !== text) {
            metric.textContent = text;
            label.width = 0;
          }
        }
        const [dx, dy] = (!low && !focus && !near && OVERVIEW_OFFSETS[id]) || NO_OFFSET;
        label.x = (projected.x + 1) * innerWidth / 2 + dx;
        label.y = (1 - projected.y) * innerHeight / 2 + dy;
        label.distance = camera.position.distanceToSquared(point);
        candidates.push(label);
      }
      // 先批量显示待量尺寸的标注，再读尺寸，避免逐项触发布局。
      for (const label of candidates) if (!label.width) label.el.hidden = false;
      for (const label of candidates) {
        if (label.width) continue;
        label.width = label.el.offsetWidth;
        label.height = label.el.offsetHeight;
      }
      candidates.sort((a, b) => b.priority - a.priority || a.distance - b.distance);
      const occupied = [];
      for (const { el, x, y, width, height } of candidates) {
        const left = x - width / 2, right = x + width / 2, top = y - height;
        el.hidden = occupied.some(box => left < box.right && right > box.left && top < box.bottom && y > box.top);
        if (el.hidden) continue;
        occupied.push({ left, right, top, bottom: y });
        el.style.left = x.toFixed(1) + 'px';
        el.style.top = y.toFixed(1) + 'px';
      }
    },
  };
}
