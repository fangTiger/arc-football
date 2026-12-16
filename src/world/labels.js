import { lookupAddress, renderHexChip } from '../ui/hex-chip.js';
// 地图 HUD 的节点和定位都局限在自己的根节点内。
import { Vector3 } from 'three';
import { lang, t } from './i18n-city.js';
import { DISTRICTS } from './catalog.js';
import { layoutLabels } from './label-layout.js';
import { createSpectacleLabels } from './spectacle-labels.js';
import { createMapLabels, element, localizeMapLabel } from './map-labels.js';
import { newsTime } from './i18n-city-common.js';
import { count, name, placeSummary, pulseKeys, pulseLabel, pulseValues } from './readouts.js';
import { createBroadcast } from './broadcast.js';
import { broadcastText, broadcastTime } from './broadcast-text.js';
import { createBrandReadout } from './brand-readout.js';
import { createCityGuide } from './city-guide.js';
import { createStoryArt } from './story-art.js';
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

function screeningButton(ep, openCinema, fromHover = false) {
  const language = lang();
  const released = isReleased(ep);
  const show = seriesFor(ep);
  const title = ep.title[language];
  const showTitle = show.title[language];
  const label = show.id === 'night-school' ? t('cinemaEpisode', { n: ep.number, title }) : showTitle + ' · ' + title;
  const enabled = released || !fromHover;
  const screening = button(undefined, enabled ? () => openCinema(ep, fromHover) : null, 'city-cinema-episode');
  screening.title = released ? '▶ ' + label : label + ' · ' + t('cinemaComing');
  screening.setAttribute('aria-label', screening.title);
  screening.disabled = !enabled;

  const icon = element('span', 'city-cinema-icon', released ? '▶' : '○');
  icon.setAttribute('aria-hidden', 'true');
  const shortTitle = show.shortTitle?.[language] ?? showTitle.replace(/^(.{12}).+/u, '$1…');
  screening.append(icon, element('b', 'city-cinema-name', `${shortTitle} E${ep.number}`), released
    ? element('span', 'city-cinema-title', title)
    : element('small', 'city-cinema-soon', t('cinemaSoon')));
  return screening;
}

function updateText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function introRow(list, label, value, cls) {
  const body = element('dd', cls, value);
  list.append(element('dt', '', t('cityIntro' + label)), body);
  return body;
}

export function createCityHud({ recentActivity, places, contracts, low, reduced, quietBrand, openedAt, onPanelChange, openCinema }) {
  function entryButton(text, id, style) {
    const entry = button(text, () => actions.enter(id), style);
    entry.onpointerenter = event => { if (event.pointerType === 'mouse') actions.hintVenue?.(id); };
    entry.onpointerleave = () => actions.hintVenue?.(null);
    return entry;
  }
  const root = element('section', 'city-hud');
  root.hidden = true;
  const glass = 'city-glass';
  const guide = createCityGuide();
  const brand = element('header', 'city-brand city-sign ' + glass);
  const nameplate = document.querySelector('.city-boot-brand .city-nameplate').cloneNode(true);
  const art = document.getElementById('city-brand-art').content;
  const brandArt = selector => art.querySelector(selector).cloneNode(true);
  const brandReadout = createBrandReadout();
  brandReadout.root.append(guide.entry);
  const brandActions = element('div', 'city-brand-actions');
  const overview = button('', () => actions.select(null));
  overview.hidden = true;
  const watch = entryButton('', 'stadium', 'city-watch city-primary');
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
  const hint = element('p', 'city-controls-hint');
  const broadcast = createBroadcast({ element, button, select: id => actions.select(id), reduced });
  function noticeText() {
    if (noticeKey === 'house-closed') return lang() === 'zh' ? '圣诞小屋每年十二月开门' : 'The Christmas House opens each December';
    return t('cityUnknown');
  }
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
  const pulseHeading = element('div', 'city-pulse-heading');
  const pulseLive = element('span', 'city-pulse-live');
  const pulseWindow = element('span', 'city-pulse-window');
  pulseHeading.append(pulseLive, pulseWindow);
  pulse.append(pulseHeading);
  // 读取数值行的固有宽度，让各格能独立过渡。
  const pulseResize = globalThis.ResizeObserver && new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      target.parentElement.style.setProperty('--pulse-reading', contentRect.width + 'px');
    }
  });
  const pulseCells = pulseKeys.map(key => {
    const cell = element('div', 'city-pulse-cell');
    cell.dataset.metric = key;
    const label = element('span', 'city-pulse-label');
    const row = element('div', 'city-pulse-reading');
    const number = element('b');
    const unit = element('small');
    row.append(number, unit);
    cell.append(label, row);
    pulse.append(cell);
    pulseResize?.observe(row);
    return { key, label, row, number, unit };
  });
  const labelObstacles = [panel, card, tour, brand, pulse, guide.root];
  // 选中场所时，它的名字已隐藏，悬停建筑只在指针旁提示“再点一下进入”。
  const enterTip = element('div', 'city-enter-tip');
  enterTip.hidden = true;
  const eventObstacles = [broadcast.root, notice, tour.parentElement, enterTip];
  root.append(brand, broadcast.root, notice, tags, hint, panel, card, pulse, guide.root, enterTip);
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
  let meterSummary, meterBody, panelArt;
  let hoverPointer, hoverTimer, recentLabel, recentTimer, hoverActivity, hoverMinutes, hoverAbove;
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
    for (const ep of episodes) row.append(screeningButton(ep, openCinema, fromHover));
  }

  function recent(id) {
    clearTimeout(recentTimer);
    recentLabel?.el.classList.remove('city-pin-recent');
    recentLabel = placeLabels.get(id);
    if (!recentLabel) return;
    recentLabel.el.classList.add('city-pin-recent');
    recentTimer = setTimeout(() => recent(null), 3000);
  }
  const isTv = () => document.body.classList.contains('tv');
  const projected = new Vector3();

  let clockSeason;
  function paintPanel(p, preserve = false) {
    if (focused?.id !== p?.id) {
      panelArt?.button.remove();
      panelArt = p && createStoryArt(p.id);
      panel.scrollTop = 0;
    }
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
    const heading = element('h2', '', p.panelTitle ? t(p.panelTitle) : name(p.id));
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
      } else if (!p.panelActions) addScreenings(intro, episodesForVenue(p.id));
      if (p.id === 'clock') {
        const meter = element('section', 'city-meter');
        meterBody = element('div');
        meter.append(element('h3', '', t('cityMeterTitle')), meterBody);
        paintMeter();
        if (clockSeason) content.push(clockSeason);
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
        if (p.panelActions) p.panelActions(buttons, button);
        else {
          buttons.append(entryButton(t(p.id === 'stadium' ? 'cityEnterMatch' : 'cityEnter'), p.id, 'city-primary'));
          if (!low) buttons.append(element('small', '', t('cityEnterOr')));
        }
        content.push(buttons);
      }
    }
    if (inspection?.id === p.id) {
      content.push(inspection.render(() => {
        inspection = null;
        paintPanel(p, true);
      }));
    }
    if (panelArt?.button.parentNode === panel) {
      // 文案刷新保留题图节点、播放进度和焦点。
      while (panel.lastChild !== panelArt.button) panel.lastChild.remove();
      panel.append(...content);
      panelArt.localize();
    } else {
      if (panelArt) content.unshift(panelArt.button);
      panel.replaceChildren(...content);
    }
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
    const { rewind } = value;
    brandReadout.network(value.feed, rewind);
    const values = rewind ? null : pulseValues(value);
    pulseCells.forEach(({ key, label, row, number, unit }, i) => {
      if (rewind && key !== 'cityEvents') return;
      const labelText = t(rewind ? 'cityRewindActivity' : key);
      const reading = rewind ? { value: count(rewind.total) } : values[i];
      const { value: numberText, unit: unitText = '', muted = false, district } = reading;
      updateText(label, labelText);
      updateText(number, numberText);
      updateText(unit, unitText);
      row.dataset.tone = muted ? 'muted' : district ? 'district' : '';
      if (district) row.style.setProperty('--district', DISTRICTS[district]?.color ?? 'var(--city-cyan)');
    });
    updateClock();
    updateDetails();
  }

  function updateClock() {
    const now = data.rewind?.at ?? Date.now();
    brandReadout.clock(now);
    if (data.rewind) return;
    updateText(pulseWindow, pulseLabel(openedAt, now));
  }

  function localize() {
    pulseLive.textContent = t('cityPulseLive');
    hint.textContent = low ? t('cityTouch') : t('cityControls') + ' · ' + t('cityAmbientTitle');
    overview.textContent = t('cityHome');
    watchLabel.textContent = t('cityWatch');
    tour.textContent = t(touring ? 'cityTourStop' : 'cityTour');
    for (const label of labels) {
      const { id, metric } = label;
      if (metric && id !== 'newsstand' && id !== 'council' && id !== 'lending') metric.title = t('cityHeatHint');
      if (label.onLocalize) { label.width = 0; label.onLocalize(); }
      else localizeMapLabel(label);
    }
    if (noticeKey) notice.textContent = noticeText();
    if (focused) paintPanel(focused, true);
    guide.localize();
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
    positionHover(pointer, pin?.getBoundingClientRect(), card.offsetWidth, card.offsetHeight);
  }

  function positionHover(pointer, anchor, width, height, follow = false) {
    let left = anchor ? (anchor.left + anchor.right - width) / 2 : pointer.clientX + 22;
    const above = (anchor?.top ?? pointer.clientY) - height - 12;
    const below = (anchor?.bottom ?? pointer.clientY) + 12;
    const maxTop = innerHeight - height - 12;
    // 环绕时保留当前摆放方向，直到这一侧放不下，避免在阈值附近反复换边。
    hoverAbove = above >= 68 && (!follow || hoverAbove || below > maxTop);
    const top = hoverAbove ? above : Math.min(below, maxTop);
    if (!hoverAbove && below > maxTop) {
      const right = (anchor?.right ?? pointer.clientX) + 12;
      left = right + width <= innerWidth - 12 ? right : (anchor?.left ?? pointer.clientX) - width - 12;
    }
    card.style.left = Math.max(12, Math.min(innerWidth - width - 12, left)) + 'px';
    card.style.top = Math.max(68, top) + 'px';
  }

  localize();
  return {
    tv: isTv,
    attachClockSeason(node) {
      clockSeason = node;
      if (focused?.id === 'clock') paintPanel(focused, true);
      return () => { clockSeason = undefined; node.remove(); };
    },
    focusSeasonPlace(id) { actions.select(id); },
    attachSeasonLabel({ id = 'christmas-tree', focusPlace, el, point, card, onLocalize, visible }) {
      const label = { el, point, card, onLocalize, id, focusPlace, visible, priority: 3.5 };
      labels.push(label);
      el.hidden = card.hidden = true;
      tags.append(el);
      root.append(card);
      onLocalize();
      return () => {
        labels.splice(labels.indexOf(label), 1);
        el.remove();
        card.remove();
      };
    },
    attachSeasonOverlay(node) { root.append(node); },
    attachWeather(node) {
      const next = node.matches('.city-weather') ? brandReadout.root.querySelector('.city-festive-toggle') : null;
      brandReadout.root.insertBefore(node, next ?? guide.entry);
    },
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
    attachAmbientHint(hint) { guide.root.after(hint); },
    get guideComplete() { return guide.complete; },
    syncGuide: guide.sync,
    seasonGuide: guide.season,
    dismissGuide: guide.dismiss,
    escapeGuide: guide.escape,
    interact(value) { actions = value; },
    show(value) {
      root.hidden = !value;
      if (value && !brandShown) {
        brandShown = true;
        if (!quietBrand && !reduced) brand.classList.add('city-brand-ignite');
      }
      if (!value) {
        guide.sync(false);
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
    dispose() { recent(null); cancelHoverClose(); pulseResize?.disconnect(); tour.onclick = null; root.remove(); },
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
    notice(key) { noticeKey = key; notice.hidden = !key; notice.textContent = key ? noticeText() : ''; },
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
    labels(camera, { focus, district: selectedDistrict, near, flight, orbiting }) {
      if (flight || isTv()) return;
      const hot = Object.entries(data.heatMap?.places ?? {}).filter(([, ratio]) => ratio > 1)
        .sort((a, b) => b[1] - a[1]).slice(0, low || data.low ? 2 : 3);
      const candidates = [];
      for (const label of labels) {
        const { id, district, point, el, metric } = label;
        const ratio = hot.find(([place]) => place === id)?.[1];
        const base = label === recentLabel || district || id === 'stadium' || id === 'bridge';
        const visible = label.card ? !focus && !selectedDistrict || Boolean(focus && focus.id === label.focusPlace) : label.spectacle || (selectedDistrict ? district ? id === selectedDistrict : places[id]?.district === selectedDistrict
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
        if (label.visible?.() === false || !visible || projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > .95 || Math.abs(projected.y) > .95) {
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
      const occupied = [];
      let hoverRect;
      for (const element of labelObstacles) {
        if (element.hidden) continue;
        const rect = element.getBoundingClientRect();
        if (element === card) hoverRect = rect;
        if (rect.width > 0 && rect.height > 0) occupied.push(rect);
      }
      layoutLabels(candidates, occupied);
      const hoverPin = orbiting && hoverRect && pinFrom(hoverPointer);
      const anchor = hoverPin && !hoverPin.hidden && placeLabels.get(hoverPin.dataset.place)?.rect;
      if (anchor) {
        // 使用标注刚算出的矩形，避免读回 DOM 布局，让悬停卡与标注同帧移动。
        positionHover(hoverPointer, anchor, hoverRect.width, hoverRect.height, true);
      }
      if (showEventNotes) {
        for (const element of eventObstacles) if (!element.hidden) occupied.push(element.getBoundingClientRect());
        eventLabels.layout(occupied, eventNow);
      }
    },
  };
}
