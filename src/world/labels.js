import { lookupAddress, renderHexChip } from '../ui/hex-chip.js';
// 地图 HUD 的节点和定位都局限在自己的根节点内。
import { Vector3 } from 'three';
import { lang, t } from './i18n-city.js';
import { layoutLabels } from './label-layout.js';
import { createSpectacleLabels } from './spectacle-labels.js';
import { createMapLabels, element, localizeMapLabel } from './map-labels.js';
import { newsTime } from './i18n-city-common.js';
import { count, name, placeSummary, pulseKeys, pulseLabel, pulseValues } from './readouts.js';
import { createBroadcast } from './broadcast.js';
import { broadcastText, broadcastTime } from './broadcast-text.js';
import { createBrandReadout } from './brand-readout.js';
import { episodesForVenue, isReleased, seriesFor } from '../cinema/catalog.js';
import { cinemaSchedule, cinemaVisit, releaseDateLabel } from '../cinema/releases.js';

// 总览给靠得很近的标注错开锚点，屏幕上的实际重叠仍按优先级隐藏。
// 港口区标签移到码头下方，游戏厅标签放在灯环右侧。
const OVERVIEW_OFFSETS = {
  finance: [-42, 27], gold: [-30, -78], exchange: [64, 13], lending: [101, 12], post: [-36, 0],
  // 工坊和长廊的标注向左上错开屋顶，报刊亭保留钟楼下方的位置。
  keys: [-55, -5], vending: [-49, -12], newsstand: [18, -5],
  harbor: [40, 90], workshop: [27, 40], civic: [0, 25], council: [0, 18], launchpad: [42, 39], arcade: [59, 1],
};
const NO_OFFSET = [0, 0];
const pinFrom = pointer => pointer?.target?.closest('.city-pin');
let brandShown = false;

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

export function createCityHud({ recentActivity, places, contracts, low, reduced, quietBrand, openedAt, onPanelChange, openCinema }) {
  const root = element('section', 'city-hud');
  root.hidden = true;
  const glass = 'city-glass';
  const brand = element('header', 'city-brand city-sign ' + glass);
  const nameplate = document.querySelector('.city-boot-brand .city-nameplate').cloneNode(true);
  const art = document.getElementById('city-brand-art').content;
  const brandArt = selector => art.querySelector(selector).cloneNode(true);
  const brandReadout = createBrandReadout();
  const brandActions = element('div', 'city-brand-actions');
  const overview = button('', () => actions.select(null));
  overview.hidden = true;
  const watch = button('', () => actions.enter('stadium'), 'city-watch city-primary');
  const watchLabel = element('span');
  watch.append(brandArt('.city-watch-icon'), watchLabel);
  brandActions.append(watch, overview);
  brand.append(nameplate, brandReadout.root, brandActions, brandArt('.city-brand-skyline'));
  brand.classList.toggle('city-brand-quiet', quietBrand);
  brand.addEventListener('animationend', event => {
    if (event.animationName === 'city-brand-ignite') brand.classList.remove('city-brand-ignite');
  });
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
  const hoverRecent = element('p', 'city-hover-recent');
  hoverRecent.hidden = true;
  card.append(hoverName, hoverIntro, hoverRecent);
  const tags = element('div', 'city-labels');
  const pulse = element('section', 'city-pulse ' + glass);
  const pulseCells = pulseKeys.map(key => {
    const cell = element('div');
    const val = element('b'), text = element('span');
    cell.append(val, text); pulse.append(cell);
    return { key, val, text };
  });
  const labelObstacles = [panel, card, tour, brand, pulse];
  const eventObstacles = [broadcast.root, notice, tour.parentElement];
  const onboarding = element('aside', 'city-onboard ' + glass);
  const stepText = element('p'), stepNext = button('', advanceHint);
  onboarding.append(stepText, stepNext);
  // 选中场所时，它的名字已隐藏，悬停建筑只在指针旁提示“再点一下进入”。
  const enterTip = element('div', 'city-enter-tip');
  enterTip.hidden = true;
  eventObstacles.push(onboarding, enterTip);
  root.append(brand, broadcast.root, notice, tags, hint, panel, card, pulse, onboarding, enterTip);
  document.body.append(root);

  const labels = createMapLabels(places);
  for (const { id, district, el } of labels) {
    if (district) {
      el.onclick = () => actions.flyToDistrict(id);
      el.onpointerenter = event => { if (event.pointerType === 'mouse') actions.hoverDistrict(id); };
      el.onpointerleave = () => actions.hoverDistrict(null);
    } else {
      const place = places[id];
      el.onclick = () => actions.pickPlace(id);
      el.onpointerenter = el.onpointermove = e => { if (e.pointerType === 'mouse') actions.hoverLabel(place, e); };
      el.onpointerleave = () => actions.hoverLabel(null);
    }
    tags.append(el);
  }

  const eventLabels = createSpectacleLabels(tags, labels);
  let eventNow = 0, showEventNotes = false;
  let actions, data = {}, focused, hovering, aboutStatus, clockStatus, clockUpdated, touring, noticeKey;
  let inspection;
  let meterSummary, meterBody;
  let step = 0, hoverPointer, hoverTimer, recentLabel, recentTimer, hoverActivity, hoverMinutes;
  const placeLabels = new Map(labels.filter(label => !label.district).map(label => [label.id, label]));
  card.onpointerenter = cancelHoverClose;
  card.onpointerleave = deferHoverClose;

  function cancelHoverClose() {
    clearTimeout(hoverTimer);
    hoverTimer = undefined;
  }

  function deferHoverClose() {
    if (!hovering || hoverTimer !== undefined) return;
    hoverTimer = setTimeout(() => {
      hoverTimer = undefined;
      paintHover(null);
    }, 250);
  }

  function addScreenings(intro, episodes, fromHover = false) {
    if (!episodes.length) return;
    const row = introRow(intro, 'Cinema', undefined, 'city-cinema');
    for (const ep of episodes) {
      const released = isReleased(ep);
      const show = seriesFor(ep);
      const title = ep.title[lang()];
      const label = show.id === 'night-school' ? t('cinemaEpisode', { n: ep.number, title })
        : show.title[lang()] + ' · ' + title;
      const enabled = released || !fromHover;
      const screening = button(released ? '▶ ' + label : label + ' · ' + t('cinemaComing'),
        enabled ? () => openCinema(ep, fromHover) : null, 'city-cinema-episode');
      screening.disabled = !enabled;
      row.append(screening);
    }
  }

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
      } else addScreenings(intro, episodesForVenue(p.id));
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
        if (!low) buttons.append(element('small', '', t('cityEnterOr')));
        content.push(buttons);
      }
    }
    if (inspection?.id === p.id) {
      content.push(inspection.render(() => {
        inspection = null;
        paintPanel(p, true);
      }));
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
  }

  function updateData(value) {
    data = value;
    brandReadout.network(value.feed, value.rewind);
    const values = value.rewind
      ? ['', count(value.rewind.total), '', '', '']
      : pulseValues(value);
    values.forEach((text, i) => { if (pulseCells[i].val.textContent !== text) pulseCells[i].val.textContent = text; });
    pulseCells[2].text.hidden = values[2] === t('cityQuiet');
    pulseCells.at(-1).text.hidden = values.at(-1) !== t('cityStats');
    updateClock();
    updateDetails();
  }

  function updateClock() {
    const now = data.rewind?.at ?? Date.now();
    brandReadout.clock(now);
    for (const cell of pulseCells) {
      const label = data.rewind ? t('cityRewindActivity') : pulseLabel(cell.key, openedAt, now);
      if (cell.text.textContent !== label) cell.text.textContent = label;
    }
  }

  function localize() {
    hint.textContent = low ? t('cityTouch') : t('cityControls') + ' · ' + t('cityAmbientTitle');
    overview.textContent = t('cityHome');
    watchLabel.textContent = t('cityWatch');
    tour.textContent = t(touring ? 'cityTourStop' : 'cityTour');
    for (const label of labels) {
      const { id, metric } = label;
      if (metric && id !== 'newsstand' && id !== 'council' && id !== 'lending') metric.title = t('cityHeatHint');
      localizeMapLabel(label);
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
    const changed = place !== hovering;
    if (place && (changed || force)) {
      hoverName.textContent = name(place.id);
      hoverIntro.replaceChildren();
      introRow(hoverIntro, 'What', t('cityWhat_' + place.id));
      addScreenings(hoverIntro, episodesForVenue(place.id), true);
    }
    hovering = place;
    if (!place) {
      hoverPointer = null;
      return;
    }
    const now = Date.now();
    const activity = data.rewind ? null : recentActivity?.(place.id, now);
    const minutes = activity && Math.floor((now - activity.at) / 60_000);
    const recentChanged = activity !== hoverActivity || minutes !== hoverMinutes;
    if (recentChanged || force) {
      hoverActivity = activity;
      hoverMinutes = minutes;
      hoverRecent.hidden = !activity;
      hoverRecent.textContent = activity
        ? broadcastTime(now - activity.at, lang()) + ' · ' + broadcastText(activity.entry, lang(), true, false) : '';
    }
    const pin = pinFrom(pointer);
    // 从同一建筑移向卡片时保持锚点，切换到建筑的标注时才重新定位。
    if (!changed && !force && !recentChanged && pin === pinFrom(hoverPointer)) return;
    hoverPointer = pointer;
    const anchor = pin?.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = card;
    let left = anchor ? anchor.x + (anchor.width - width) / 2 : pointer.clientX + 22;
    const above = (anchor?.top ?? pointer.clientY) - height - 12;
    const below = (anchor?.bottom ?? pointer.clientY) + 12;
    const maxTop = innerHeight - height - 12;
    const top = above >= 68 ? above : Math.min(below, maxTop);
    if (above < 68 && below > maxTop) {
      const right = (anchor?.right ?? pointer.clientX) + 12;
      left = right + width <= innerWidth - 12 ? right : (anchor?.left ?? pointer.clientX) - width - 12;
    }
    card.style.left = Math.max(12, Math.min(innerWidth - width - 12, left)) + 'px';
    card.style.top = Math.max(68, top) + 'px';
  }

  localize();
  return {
    tv: isTv,
    attachWeather(node) { brandReadout.root.append(node); },
    attachRoamEntry(button) {
      button.prepend(brandArt('.city-roam-icon'));
      brandActions.insertBefore(button, overview);
    },
    attachRewind(panel, badge) {
      root.append(panel);
      brandActions.append(badge);
      labelObstacles.push(panel);
      return () => {
        labelObstacles.splice(labelObstacles.indexOf(panel), 1);
        panel.remove();
        badge.remove();
      };
    },
    attachAmbientHint(hint) { onboarding.after(hint); },
    get hintsDone() { return onboarding.hidden; },
    interact(value) { actions = value; },
    show(value) {
      root.hidden = !value;
      if (value && !brandShown) {
        brandShown = true;
        if (!quietBrand && !reduced) brand.classList.add('city-brand-ignite');
      }
      hints();
      if (!value) {
        brand.classList.remove('city-brand-ignite');
        recent(null);
        cancelHoverClose();
        paintHover(null);
      }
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
    dispose() { recent(null); cancelHoverClose(); tour.onclick = null; root.remove(); },
    recent,
    spectacles(shows, now) {
      eventNow = now;
      showEventNotes = Boolean(shows.length);
      eventLabels.sync(shows, now);
    },
    localize,
    data: updateData,
    broadcast,
    head: broadcast.head,
    beat: broadcast.beat,
    overview(value) { overview.hidden = !value; },
    clock: updateClock,
    panel: paintPanel,
    inspect(id, render) {
      inspection = { id, render };
      if (focused?.id === id) paintPanel(focused, true);
    },
    get inspection() { return inspection; },
    clearInspection() {
      const wasVisible = inspection && focused?.id === inspection.id;
      inspection = null;
      if (wasVisible) paintPanel(focused, true);
    },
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
    hover(place, pointer, canRepeat, grace) {
      enterTip.hidden = !canRepeat;
      if (!place && grace) {
        deferHoverClose();
        return;
      }
      cancelHoverClose();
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
        const visible = label.spectacle || (selectedDistrict ? district ? id === selectedDistrict : places[id]?.district === selectedDistrict
          : (!low && !focus) || base || ratio || (near && places[id]?.status !== 'planned'));
        // 被点中的场所由右侧介绍卡显示名字，地图上的名字隐藏。
        if (focus?.id === id && !(data.rewind && label.spectacle)) { el.hidden = true; continue; }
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
          const text = data.rewind
            ? (data.rewind.counts[id] ? placeSummary(places[id], data) : '')
            : id === 'council' ? placeSummary(places[id], data)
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
      const priority = label => label.spectacle ? 6 + (label.spectacle === 'major' ? 1 : 0)
        : label === recentLabel ? 5 : label.priority;
      candidates.sort((a, b) => priority(b) - priority(a) || a.distance - b.distance);
      const occupied = labelObstacles.filter(element => !element.hidden)
        .map(element => element.getBoundingClientRect())
        .filter(rect => rect.width > 0 && rect.height > 0);
      layoutLabels(candidates, occupied);
      if (showEventNotes) {
        for (const element of eventObstacles) if (!element.hidden) occupied.push(element.getBoundingClientRect());
        eventLabels.layout(occupied, eventNow);
      }
    },
  };
}
