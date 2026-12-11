import { lookupAddress, renderHexChip } from '../ui/hex-chip.js';
// 地图 HUD 的节点和定位都局限在自己的根节点内。
import { Vector3 } from 'three';
import { lang, t } from './i18n-city.js';
import { DISTRICTS } from './catalog.js';
import { newsTime } from './i18n-city-common.js';
import { count, name, placeSummary, pulseKeys, pulseLabel, pulseValues } from './readouts.js';
import { createBroadcast } from './broadcast.js';
import { episodesForVenue, isReleased, seriesFor } from '../cinema/catalog.js';
import { cinemaSchedule, cinemaVisit, releaseDateLabel } from '../cinema/releases.js';
import brandMark from './brand-mark.svg';

// 总览给靠得很近的标注错开锚点，屏幕上的实际重叠仍按优先级隐藏。
// 港口区标签移到码头下方，游戏厅标签放在灯环右侧。
const OVERVIEW_OFFSETS = {
  finance: [-42, 27], gold: [-30, -78], exchange: [64, 13], lending: [101, 12], post: [-36, 0],
  // 工坊和长廊的标注向左上错开屋顶，报刊亭保留钟楼下方的位置。
  keys: [-55, -5], vending: [-49, -12], newsstand: [18, -5],
  harbor: [40, 90], workshop: [27, 40], civic: [0, 25], council: [0, 18], launchpad: [42, 39], arcade: [59, 1],
};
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

function introRow(list, label, value, cls) {
  const body = element('dd', cls, value);
  list.append(element('dt', '', t('cityIntro' + label)), body);
  return body;
}

export function createCityHud({ places, contracts, low, reduced, openedAt, onPanelChange, openCinema }) {
  const root = element('section', 'city-hud');
  root.hidden = true;
  const glass = 'city-glass';
  const brand = element('header', 'city-brand ' + glass);
  // 城图标识取自本城真实海岸线、跨链桥和体育场的位置，不含任何 Arc 元素。
  const mark = element('img', 'city-mark');
  mark.src = brandMark; mark.alt = ''; mark.width = mark.height = 40;
  const title = element('h1'), builtOn = element('small', 'city-built-on');
  const nameplate = element('div', 'city-nameplate');
  const names = element('div');
  names.append(title, builtOn);
  nameplate.append(mark, names);
  const overview = button('', () => actions.select(null));
  overview.hidden = true;
  const watch = button('', () => actions.enter('stadium'), 'city-watch city-primary');
  brand.append(nameplate, watch, overview);
  const tour = document.querySelector('#tools .city-tour');
  tour.onclick = () => actions.tour();
  const lookupButton = document.getElementById('lookupBtn');
  const hint = element('p', 'city-controls-hint');
  const broadcast = createBroadcast({ element, button, select: id => actions.select(id), reduced });
  const notice = element('div', 'city-notice ' + glass);
  notice.hidden = true;
  const panel = element('aside', 'city-panel ' + glass);
  panel.hidden = true;
  const card = element('aside', 'city-hover ' + glass);
  card.hidden = true;
  const hoverName = element('strong'), hoverIntro = element('dl', 'city-intro');
  card.append(hoverName, hoverIntro);
  const tags = element('div', 'city-labels');
  const pulse = element('section', 'city-pulse ' + glass);
  const pulseCells = pulseKeys.map(key => {
    const cell = element('div');
    const val = element('b'), text = element('span');
    cell.append(val, text); pulse.append(cell);
    return { key, val, text };
  });
  const labelObstacles = [panel, card, tour, brand, pulse];
  const onboarding = element('aside', 'city-onboard ' + glass);
  const stepText = element('p'), stepNext = button('', advanceHint);
  onboarding.append(stepText, stepNext);
  // 选中场所时，它的名字已隐藏，悬停建筑只在指针旁提示“再点一下进入”。
  const enterTip = element('div', 'city-enter-tip');
  enterTip.hidden = true;
  root.append(brand, broadcast.root, notice, tags, hint, panel, card, pulse, onboarding, enterTip);
  document.body.append(root);

  const labels = Object.entries(DISTRICTS).map(([id, d]) => ({
    id, district: true, priority: 2, point: new Vector3(d.label[0], 32, d.label[1]),
    el: button('', () => actions.flyToDistrict(id), 'city-district'),
  }));
  for (const p of Object.values(places)) {
    const el = button('', () => actions.pickPlace(p.id), 'city-pin');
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

  let actions, data = {}, focused, hovering, aboutStatus, clockStatus, clockUpdated, touring, noticeKey;
  let meterSummary, meterBody;
  let step = 0, hoverPointer, hoverData, recentLabel, recentTimer, flightLabel;
  const placeLabels = new Map(labels.filter(label => !label.district).map(label => [label.id, label]));

  function recent(id) {
    clearTimeout(recentTimer);
    recentLabel?.el.classList.remove('city-pin-recent');
    recentLabel = placeLabels.get(id);
    if (!recentLabel) return;
    recentLabel.el.classList.add('city-pin-recent');
    recentTimer = setTimeout(() => recent(null), 3000);
  }
  const lastHint = 3;
  try { if (localStorage.getItem('arc-city-hints') === 'seen') step = lastHint + 1; } catch { /* 界面提示仍可关闭 */ }
  const isTv = () => document.body.classList.contains('tv');
  const projected = new Vector3();
  function advanceHint() {
    step++;
    if (step > lastHint) {
      try { localStorage.setItem('arc-city-hints', 'seen'); } catch { /* 界面提示仍可关闭 */ }
    }
    hints();
  }

  function hints() {
    onboarding.hidden = step > lastHint;
    if (!onboarding.hidden) stepText.textContent = t('cityHint' + (step + 1));
    stepNext.textContent = t(step === lastHint ? 'cityHintDone' : 'cityHintNext');
    lookupButton.classList.toggle('lookup-guided', !root.hidden && step === lastHint);
  }

  function paintPanel(p, preserve = false) {
    const expanded = preserve && panel.querySelector('details')?.open;
    focused = p;
    panel.hidden = !p;
    aboutStatus = clockStatus = clockUpdated = null;
    meterBody = null;
    if (!p) {
      onPanelChange?.();
      return;
    }
    const district = p.district === 'center' ? t('cityDistrictCenter') : name(p.district);
    const status = element('small', 'city-kicker', district + ' · ' + t('cityStatus_' + p.status));
    const heading = element('h2', '', name(p.id));
    const intro = element('dl', 'city-intro');
    introRow(intro, 'What', t('cityWhat_' + p.id));
    const content = [status, heading, intro];
    if (p.status === 'planned') {
      content.push(element('p', 'city-planned-note', t('cityPlannedNote')));
    } else {
      introRow(intro, p.id === 'clock' ? 'SeeClock' : 'See', t('citySee_' + p.id));
      const episodes = episodesForVenue(p.id);
      if (p.id === 'cinema') {
        const { latest, next } = cinemaSchedule();
        const fresh = latest && cinemaVisit.isNew(latest, true);
        const preview = next && !fresh;
        if (latest || preview) {
          const language = lang();
          const row = introRow(intro, 'Cinema', undefined, 'city-cinema');
          const line = element('p', 'city-cinema-summary', preview
            ? t('cinemaNext', { date: releaseDateLabel(next, language) }) + ' · ' + next.title[language]
            : t('cinemaLatest') + ' · ' + latest.title[language]);
          if (fresh) line.append(element('small', 'city-cinema-new', t('cinemaNew')));
          row.append(line);
        }
      } else if (episodes.length) {
        const row = introRow(intro, 'Cinema', undefined, 'city-cinema');
        for (const ep of episodes) {
          const released = isReleased(ep);
          const show = seriesFor(ep);
          const title = ep.title[lang()];
          const label = show.id === 'night-school' ? t('cinemaEpisode', { n: ep.number, title })
            : show.title[lang()] + ' · ' + title;
          row.append(button(released ? '▶ ' + label : label + ' · ' + t('cinemaComing'),
            () => openCinema(ep), 'city-cinema-episode'));
        }
      }
      if (p.id === 'clock') {
        const meter = element('section', 'city-meter');
        meterBody = element('div');
        meter.append(element('h3', '', t('cityMeterTitle')), meterBody);
        paintMeter();
        content.push(meter);
        clockStatus = element('p');
        clockUpdated = element('p');
        const details = element('details', 'city-about');
        details.open = Boolean(expanded);
        const list = element('ul', 'city-contracts');
        for (const [address, { role }] of Object.entries(contracts)) {
          const row = element('li');
          row.append(element('span', '', role.toUpperCase()),
            renderHexChip(document, address, { lookup: true, openLookup: lookupAddress }));
          list.append(row);
        }
        aboutStatus = element('p');
        details.append(element('summary', '', t('cityTechnical')), clockStatus, clockUpdated,
          element('p', '', t('citySources')), aboutStatus,
          element('p', '', t('cityBudget')), element('p', '', t('cityERC20')), list);
        content.push(details);
      } else {
        const buttons = element('div', 'city-actions');
        buttons.append(button(t(p.id === 'stadium' ? 'cityEnterMatch' : 'cityEnter'),
          () => actions.enter(p.id), 'city-primary'));
        if (!low && p.id !== 'stadium') buttons.append(element('small', '', t('cityEnterOr')));
        content.push(buttons);
      }
    }
    panel.replaceChildren(...content);
    updateDetails();
    onPanelChange?.();
  }

  function paintMeter() {
    if (!meterBody) return;
    if (!meterSummary) {
      meterBody.textContent = t('cityMeterLoading');
      return;
    }
    const { bars, emptyShare, avgUsed, baseGwei, tipP50Gwei, tipP90Gwei, per100k, oldestBlock, newestBlock } = meterSummary;
    const percent = new Intl.NumberFormat(lang(), { style: 'percent', maximumFractionDigits: 2 });
    const fee = new Intl.NumberFormat(lang(), { maximumFractionDigits: 9 });
    const cost = new Intl.NumberFormat(lang(), { useGrouping: false, minimumFractionDigits: 6, maximumFractionDigits: 6 });
    const blocks = new Intl.NumberFormat(lang());
    const chart = element('div', 'city-meter-chart');
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', t('cityMeterChart', { count: bars.length }));
    // Arc 的区块通常只用到上限的 1% 左右，按 0–100% 画会贴底：改按本窗口最满的一块（至少 1%）做图顶，
    // 再取平方根，避免一个特别满的块把其余的压平。
    const peak = Math.max(...bars, .01);
    for (const ratio of bars) {
      const bar = element('div', ratio === 0 ? 'city-meter-empty' : '');
      bar.style.height = (Math.sqrt(ratio / peak) * 100) + '%';
      chart.append(bar);
    }
    meterBody.replaceChildren(chart,
      element('p', '', t('cityMeterUsage', { empty: percent.format(emptyShare), average: percent.format(avgUsed), peak: percent.format(Math.max(...bars)) })),
      element('p', '', t('cityMeterFees', {
        base: fee.format(baseGwei), p50: fee.format(tipP50Gwei), p90: fee.format(tipP90Gwei),
      })),
      element('p', 'city-meter-cost', t('cityMeterCost', { cost: cost.format(per100k) })),
      element('p', '', t('cityMeterRange', { oldest: blocks.format(oldestBlock), newest: blocks.format(newestBlock) })));
  }

  function updateDetails() {
    if (aboutStatus) aboutStatus.textContent = t(data.status?.level > 0 ? 'cityNetworkSlow' : 'cityNetworkNormal') +
      (data.fog == null ? '' : ' · ' + t('cityFog' + data.fog));
    if (clockStatus) {
      clockStatus.textContent = t(data.feed?.rpcOk === false ? 'cityRetrying' : data.feed?.lastBlock ? 'citySynced' : 'cityConnecting');
      clockUpdated.textContent = t('cityUpdated', { time: data.feedAt ? new Date(data.feedAt).toLocaleTimeString(lang(), {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }) : '—' });
    }
    if (hovering && hoverData) hoverData.textContent = placeSummary(hovering, data);
  }

  function updateData(value) {
    data = value;
    const values = pulseValues(value);
    values.forEach((text, i) => { pulseCells[i].val.textContent = text; });
    pulseCells[2].text.hidden = values[2] === t('cityQuiet');
    pulseCells.at(-1).text.hidden = values.at(-1) !== t('cityStats');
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
    builtOn.textContent = t('cityBuiltOn');
    hint.textContent = t(low ? 'cityTouch' : 'cityControls');
    overview.textContent = t('cityHome');
    watch.textContent = t('cityWatch');
    tour.textContent = t(touring ? 'cityTourStop' : 'cityTour');
    for (const label of labels) {
      const { id, el, pill, planned, metric } = label;
      if (metric && id !== 'newsstand' && id !== 'council' && id !== 'lending') metric.title = t('cityHeatHint');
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
      hoverName.textContent = name(place.id);
      hoverIntro.replaceChildren();
      introRow(hoverIntro, 'What', t('cityWhat_' + place.id));
      hoverData = place.id !== 'council' || data.samples?.council
        ? introRow(hoverIntro, 'Now', placeSummary(place, data), 'city-metric') : null;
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
    show(value) {
      root.hidden = !value;
      hints();
      if (!value) recent(null);
      onPanelChange?.();
    },
    setLookupOpen(value) { root.inert = value; },
    attachWatch(...nodes) {
      root.append(...nodes);
      labelObstacles.push(...nodes);
      return () => {
        labelObstacles.splice(labelObstacles.indexOf(nodes[0]), nodes.length);
        for (const node of nodes) node.remove();
      };
    },
    dispose() { recent(null); tour.onclick = null; root.remove(); },
    recent,
    localize,
    data: updateData,
    broadcast,
    head: broadcast.head,
    beat: broadcast.beat,
    overview(value) { overview.hidden = !value; },
    clock: updateClock,
    panel: paintPanel,
    panelFocus: () => root.hidden || panel.hidden || isTv() ? null : focused?.id,
    meter(summary) { meterSummary = summary; paintMeter(); },
    notice(key) { noticeKey = key; notice.hidden = !key; notice.textContent = key ? t('cityUnknown') : ''; },
    flying(value) {
      // 飞行中隐藏全部标注（含城区名），飞行中再点建筑仍可排队进入。
      if (value) for (const { el } of labels) el.hidden = true;
      enterTip.hidden = true;
      root.classList.toggle('city-flying', value);
    },
    touring(value) { touring = value; tour.textContent = t(value ? 'cityTourStop' : 'cityTour'); },
    hover(place, pointer, canRepeat) {
      enterTip.hidden = !canRepeat;
      if (canRepeat) {
        // 右侧介绍卡已有详情，这里不再弹出重复的悬停卡。
        paintHover(null);
        enterTip.textContent = t('cityEnterAgain');
        enterTip.style.left = Math.min(innerWidth - 180, pointer.clientX + 16) + 'px';
        enterTip.style.top = Math.max(12, pointer.clientY - 34) + 'px';
        return;
      }
      paintHover(place, pointer);
    },
    labels(camera, { focus, district: selectedDistrict, near, flight }) {
      if (flight || isTv()) return;
      const hot = Object.entries(data.heatMap?.places ?? {}).filter(([, ratio]) => ratio > 1)
        .sort((a, b) => b[1] - a[1]).slice(0, low || data.low ? 2 : 3);
      const candidates = [];
      for (const label of labels) {
        const { id, district, point, el, metric } = label;
        const ratio = hot.find(([place]) => place === id)?.[1];
        const base = label === recentLabel || district || id === 'stadium' || id === 'bridge';
        const visible = selectedDistrict ? district ? id === selectedDistrict : places[id]?.district === selectedDistrict
          : (!low && !focus) || base || ratio || (near && places[id]?.status !== 'planned');
        // 被点中的场所由右侧介绍卡显示名字，地图上的名字隐藏。
        if (focus?.id === id) { el.hidden = true; continue; }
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
          const stamp = data.samples?.newsstand?.time;
          const utilization = data.samples?.lending?.utilization;
          const text = id === 'council' ? placeSummary(places[id], data)
            : id === 'lending' && utilization != null ? count(utilization * 100) + '%'
            : id === 'newsstand' && stamp != null ? newsTime(stamp) : ratio ? ratio.toFixed(2) + '×' : '';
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
      const priority = label => label === recentLabel ? 5 : label.priority;
      candidates.sort((a, b) => priority(b) - priority(a) || a.distance - b.distance);
      const occupied = labelObstacles.filter(element => !element.hidden)
        .map(element => element.getBoundingClientRect())
        .filter(rect => rect.width > 0 && rect.height > 0);
      const blocked = (left, right, top, bottom) => left < 4 || right > innerWidth - 4 || top < 4 || bottom > innerHeight - 4
        || occupied.some(box => left < box.right && right > box.left && top < box.bottom && bottom > box.top);
      for (const { el, x, y, width, height, district } of candidates) {
        // 撞到面板或别的标注时，先在附近（以上移为主）找空位，找不到才隐藏；小窗口下底部场所不再整片消失。
        const step = height + 4, side = width / 2 + 10;
        const tries = district ? [[0, 0]] : [[0, 0], [0, -step], [0, -2 * step], [side, 0], [-side, 0],
          [side, -step], [-side, -step], [0, -3 * step], [side, -2 * step], [-side, -2 * step]];
        const spot = tries.map(([dx, dy]) => [x + dx, y + dy])
          .find(([cx, cy]) => !blocked(cx - width / 2, cx + width / 2, cy - height, cy));
        el.hidden = !spot;
        if (!spot) continue;
        const [cx, cy] = spot;
        occupied.push({ left: cx - width / 2, right: cx + width / 2, top: cy - height, bottom: cy });
        el.style.left = cx.toFixed(1) + 'px';
        el.style.top = cy.toFixed(1) + 'px';
      }
    },
  };
}
