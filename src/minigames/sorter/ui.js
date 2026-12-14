import { LIVE_SECONDS, STEP } from './rules.js';
import { CAR_COLORS } from './palette.js';
import { layoutFeedback } from './view.js';

function element(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

function button(parent, label, action, primary = false) {
  const node = element(parent, 'button', primary ? 'sorter-primary' : '', label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function hide(node, value) {
  if (node.hidden !== value) node.hidden = value;
}

const origin = { x: 0, y: 0 };

function offsetBox(box, shift) {
  return { left: box.left + shift.x, right: box.right + shift.x,
    top: box.top + shift.y, bottom: box.bottom + shift.y };
}

export function boxesOverlap(a, b, padding = 0) {
  return a.left < b.right + padding && a.right > b.left - padding &&
    a.top < b.bottom + padding && a.bottom > b.top - padding;
}

export function boardObscuresFleet(board, train) {
  return boxesOverlap(board, train) || train.obstacles.some(bounds => boxesOverlap(board, bounds));
}

const bannerTicks = Math.round(1.4 / STEP);

export function updateBannerQueue(queue, tick, entry) {
  if (queue.length && queue[0].until <= tick) queue = queue.filter(item => item.until > tick);
  if (!entry) return queue;
  // 队首即正在显示的一条。满三条时让位给下一条，从此刻起算它的展示时间。
  if (queue.length === 3) {
    queue = queue.slice(1).map((item, i) => ({ ...item, until: tick + (i + 1) * bannerTicks }));
  }
  const start = queue.at(-1)?.until ?? tick;
  return [...queue, { ...entry, until: start + bannerTicks }];
}

// 擦边时优先只挪几像素。车尾离开原位十六像素才归位，避免转弯时反复跳。
export function panelPosition(anchor, train, frame, obstacles, previous = origin) {
  const inside = r => r.left >= 2 && r.right <= frame.width - 2 && r.top >= 2 && r.bottom <= frame.height - 2;
  const clear = (r, pad) => !boxesOverlap(r, train, pad) && obstacles.every(box => !boxesOverlap(r, box, 4));
  if (clear(anchor, previous.x || previous.y ? 16 : 6)) return origin;
  const last = offsetBox(anchor, previous);
  if (inside(last) && clear(last, 5)) return previous;
  const gaps = [train, ...obstacles];
  const xs = [0, ...gaps.flatMap(b => [Math.ceil(b.right + 6 - anchor.left), Math.floor(b.left - 6 - anchor.right)])];
  const ys = [0, ...gaps.flatMap(b => [Math.ceil(b.bottom + 6 - anchor.top), Math.floor(b.top - 6 - anchor.bottom)])];
  let best = origin, cost = Infinity;
  for (const x of xs) for (const y of ys) {
    // HUD 尽量留在左侧，仅当竖向也放不下时横移。
    const distance = x * x * 4 + y * y;
    if (distance >= cost) continue;
    const offset = { x, y }, box = offsetBox(anchor, offset);
    if (inside(box) && clear(box, 6)) { best = offset; cost = distance; }
  }
  return best;
}

// 在原来指向的屏幕边缘尝试各面板的四侧，候选必须同时避开所有面板。
export function placeThreatLabel(target, width, height, panels) {
  const halfW = width / 2 + 5, halfH = height / 2 + 5;
  const x = Math.max(halfW, Math.min(target.width - halfW, target.x));
  const y = Math.max(halfH, Math.min(target.height - halfH, target.y));
  const candidates = [{ x, y }];
  for (const box of panels) candidates.push(
    { x: box.left - halfW, y }, { x: box.right + halfW, y },
    { x, y: box.top - halfH }, { x, y: box.bottom + halfH });
  let best, distance = Infinity;
  for (const point of candidates) {
    const left = point.x - halfW, right = point.x + halfW, top = point.y - halfH, bottom = point.y + halfH;
    if (left < 0 || right > target.width || top < 0 || bottom > target.height) continue;
    if (panels.some(p => left < p.right && right > p.left && top < p.bottom && bottom > p.top)) continue;
    const cost = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (cost < distance) { best = point; distance = cost; }
  }
  return best;
}

export function createSorterUI(container, copy, actions) {
  const root = element(container, 'section', 'sorter');
  root.tabIndex = -1;
  root.setAttribute('aria-label', copy.name);
  const stage = element(root, 'div', 'sorter-stage');
  stage.tabIndex = 0;
  stage.setAttribute('aria-label', copy.controls);
  const play = element(root, 'div', 'sorter-play');
  const speedLines = element(play, 'div', 'sorter-speed-lines');
  speedLines.setAttribute('aria-hidden', 'true');
  const hud = element(play, 'div', 'sorter-hud');
  function metric(section, label, field) {
    const group = element(hud, 'div', section);
    element(group, 'span', 'sorter-label', label);
    return element(group, 'strong', field);
  }
  const countdown = metric('sorter-route', copy.time, 'sorter-countdown');
  const rush = element(countdown.parentNode, 'small', 'sorter-bell-rush', copy.bellRush);
  const banked = metric('sorter-score', copy.banked, 'sorter-banked');
  const tail = metric('sorter-tail', copy.tail, 'sorter-length');
  const gear = element(hud, 'div', 'sorter-gears');
  const boost = element(gear, 'div', 'sorter-boost');
  const boostLabel = element(boost, 'span');
  const fuel = element(boost, 'strong');
  const meter = element(boost, 'meter', 'sorter-meter');
  meter.setAttribute('aria-label', copy.boost);
  meter.min = 0; meter.max = 3;
  const drift = element(gear, 'div', 'sorter-drift');
  element(drift, 'span', '', copy.drift);
  const driftTier = element(drift, 'strong');

  const ranking = element(play, 'section', 'sorter-ranking');
  ranking.setAttribute('aria-label', copy.ranking);
  const boardTitle = element(ranking, 'div', 'sorter-board-title');
  element(boardTitle, 'strong', '', copy.ranking);
  const active = element(boardTitle, 'span');
  const headings = element(ranking, 'div', 'sorter-columns');
  for (const label of ['#', copy.driver, copy.points, copy.tail]) element(headings, 'span', '', label);
  const list = element(ranking, 'ol', 'sorter-ranks');
  const rows = new Map();
  let lastBoardState;
  let hudOffset = origin;

  function panelBounds(node, translated = true) {
    const rect = { left: node.offsetLeft, right: node.offsetLeft + node.offsetWidth,
      top: node.offsetTop, bottom: node.offsetTop + node.offsetHeight };
    return translated && node === hud ? offsetBox(rect, hudOffset) : rect;
  }

  function placePanels(train) {
    const frame = { width: play.clientWidth, height: play.clientHeight };
    const board = panelBounds(ranking);
    ranking.classList.toggle('sorter-obscured', boardObscuresFleet(board, train));
    const pos = panelPosition(panelBounds(hud, false), train, frame, [panelBounds(pause), board], hudOffset);
    if (pos.x === hudOffset.x && pos.y === hudOffset.y) return;
    hudOffset = pos;
    hud.style.transform = pos.x || pos.y ? 'translate(' + pos.x + 'px,' + pos.y + 'px)' : '';
  }

  const pause = button(play, copy.pause, actions.pause);
  pause.className = 'sorter-pause';
  pause.setAttribute('aria-keyshortcuts', 'Escape');
  const instructions = element(play, 'div', 'sorter-controls');
  element(instructions, 'strong', '', copy.rules);
  element(instructions, 'span', '', copy.controls);
  const crash = element(play, 'div', 'sorter-crash');
  const crashText = element(crash, 'strong');
  const countdownText = element(crash, 'span');
  const order = element(play, 'div', 'sorter-order');
  const orderHeader = element(order, 'div', 'sorter-order-header');
  const orderLabel = element(orderHeader, 'span');
  const hotMark = element(orderHeader, 'b', '', copy.hotOrder);
  const orderBody = element(order, 'div', 'sorter-order-body');
  const orderCount = element(orderBody, 'strong', 'sorter-order-count');
  const orderMultiplier = element(orderBody, 'span', 'sorter-order-multiplier');
  const banner = element(play, 'strong', 'sorter-banner');
  banner.setAttribute('role', 'status');
  banner.hidden = true;
  const feedback = element(play, 'div', 'sorter-feedback');
  const tags = new Map();
  feedback.setAttribute('role', 'status');
  const arrows = {};
  const arrowBounds = [];
  for (const kind of ['mailbox', 'gold', 'threat', 'preview', 'recovery']) {
    const marker = element(play, 'div', 'sorter-arrow');
    marker.dataset.kind = kind;
    const icon = element(marker, 'i');
    icon.setAttribute('aria-hidden', 'true');
    arrows[kind] = { marker, icon, name: element(marker, 'span') };
    marker.hidden = true;
  }
  const scrim = element(root, 'div', 'sorter-scrim');
  let phase, tick = 0, mute, motion;
  let lastCrash, lastOrder, lastShownCount, pickupTotal = 0, pickupTick = -Infinity;
  let releaseTier = 0;
  let bannerQueue = [];
  const notices = [];

  function clearFeedback() {
    for (const { node } of tags.values()) node.remove();
    tags.clear();
    banner.hidden = true;
    bannerQueue = [];
    notices.length = 0;
    feedback.replaceChildren();
    for (const { marker } of Object.values(arrows)) marker.hidden = true;
  }

  function card() {
    const panel = element(scrim, 'section', 'sorter-card');
    panel.dataset.phase = phase;
    return panel;
  }

  function setPhase(value) {
    if (phase === value) return;
    phase = value;
    root.dataset.phase = value;
    play.hidden = phase !== 'playing';
    scrim.hidden = phase === 'playing';
    scrim.replaceChildren();
    mute = motion = null;
    if (phase === 'playing') {
      stage.focus({ preventScroll: true });
    } else if (phase === 'loading') {
      element(scrim, 'p', 'sorter-loading', copy.loading).setAttribute('role', 'status');
      root.focus({ preventScroll: true });
    } else if (phase === 'empty') {
      const panel = card();
      element(panel, 'h2', '', copy.empty);
      button(panel, copy.exit, actions.exit, true).focus({ preventScroll: true });
    } else if (phase === 'paused') {
      const panel = card();
      element(panel, 'p', 'sorter-label', copy.name);
      element(panel, 'h2', '', copy.paused);
      element(panel, 'p', 'sorter-pause-help', copy.rules);
      element(panel, 'p', 'sorter-pause-help', copy.controls);
      element(panel, 'p', 'sorter-pause-help', copy.help);
      const buttons = element(panel, 'div', 'sorter-buttons');
      const first = button(buttons, copy.resume, actions.resume, true);
      button(buttons, copy.restart, actions.restart);
      mute = button(buttons, actions.muted() ? copy.unmute : copy.mute, () => {
        actions.mute();
        setText(mute, actions.muted() ? copy.unmute : copy.mute);
      });
      motion = button(buttons, copy.lessMotion, () => {
        actions.toggleReduced();
        motion.setAttribute('aria-pressed', String(actions.reduced()));
      });
      motion.setAttribute('aria-pressed', String(actions.reduced()));
      button(buttons, copy.exit, actions.exit);
      first.focus({ preventScroll: true });
    }
  }

  function updateBoard(state) {
    if (state === lastBoardState) return;
    const reset = !lastBoardState || state.tick <= lastBoardState.tick;
    const cars = [state.player, ...state.rivals];
    setText(active, copy.active(cars.length));
    for (const [i, id] of state.ranking.entries()) {
      const car = cars[id], place = i + 1;
      let row = rows.get(id);
      if (!row) {
        const node = element(list, 'li', 'sorter-rank-row');
        node.dataset.id = String(id);
        node.style.setProperty('--car', CAR_COLORS[id]);
        const pos = element(node, 'span', 'sorter-position');
        const name = element(node, 'strong', 'sorter-driver', copy.courierName(car.name));
        const change = element(name, 'i', 'sorter-change');
        const points = element(node, 'b');
        const tail = element(node, 'span', 'sorter-rank-tail');
        row = { node, pos, change, points, tail, key: car.name, place, changedUntil: 0 };
        rows.set(id, row);
      }
      if (reset) row.changedUntil = 0;
      else if (place !== row.place) {
        if (id === 0 && place < row.place) notice(copy.rankUp(place), state.tick, 'rank');
        row.change.dataset.direction = place < row.place ? 'up' : 'down';
        setText(row.change, place < row.place ? '▲' : '▼');
        row.changedUntil = state.tick + Math.round(.85 / STEP);
      }
      hide(row.change, state.tick >= row.changedUntil);
      if (list.children[i] !== row.node) list.insertBefore(row.node, list.children[i] ?? null);
      setText(row.pos, String(place));
      setText(row.points, String(car.banked));
      setText(row.tail, String(car.tail.length));
      row.place = place;
    }
    lastBoardState = state;
  }

  function reset() {
    clearFeedback();
    lastBoardState = lastCrash = lastOrder = lastShownCount = null;
    pickupTick = -Infinity;
    pickupTotal = releaseTier = tick = 0;
  }

  function update(value, state) {
    setPhase(value);
    if (mute) setText(mute, actions.muted() ? copy.unmute : copy.mute);
    if (motion) motion.setAttribute('aria-pressed', String(actions.reduced()));
    if (phase !== 'playing' || !state) return;
    if (state.tick < tick) reset();
    tick = state.tick;
    arrowBounds.length = 0;
    const car = state.player, seconds = Math.ceil(state.timeLeft);
    setText(countdown, Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
    hide(rush, !state.rush);
    countdown.parentNode.classList.toggle('sorter-closing', state.rush);
    setText(banked, copy.number(car.banked));
    setText(tail, String(car.tail.length));
    const burning = car.boost <= 1e-8 && car.boosting && !car.driftBoostLeft;
    if (boost.dataset.burning !== String(burning)) boost.dataset.burning = String(burning);
    setText(boostLabel, burning ? copy.burning : copy.boost);
    setText(fuel, copy.boostSeconds((car.boost * 3).toFixed(1)));
    if (meter.value !== car.boost * 3) meter.value = car.boost * 3;
    const tier = car.driftBoostLeft ? releaseTier : car.drift.tier;
    if (drift.dataset.tier !== String(tier)) drift.dataset.tier = String(tier);
    setText(driftTier, !tier && car.drift.seconds ? copy.charging : copy.tiers[tier]);
    hide(speedLines, !car.boosting || actions.reduced());
    updateBoard(state);
    hide(instructions, tick * STEP >= 6 || !!car.crashed);
    hide(crash, !car.crashed || !lastCrash);
    if (!crash.hidden) {
      setText(crashText, copy.crash(lastCrash.key, lastCrash.letters));
      const remaining = state.scattered.filter(l => l.owner === 0 && l.dropped === lastCrash.tick).length;
      setText(countdownText, copy.respawn(Math.ceil(car.crashed), remaining));
    }
    const delivering = car.delivering?.count ? car.delivering : null;
    const receipt = delivering || (tick < lastOrder?.until && lastOrder);
    hide(order, !receipt || !!car.crashed);
    if (!order.hidden) {
      setText(orderLabel, delivering ? copy.receiving : copy.delivered);
      hide(hotMark, !receipt.hot);
      setText(orderCount, copy.letters(receipt.count));
      setText(orderMultiplier, '×' + receipt.multiplier);
      if (order.dataset.tier !== String(receipt.multiplier)) order.dataset.tier = String(receipt.multiplier);
      if (lastShownCount !== receipt.count) {
        pulse(orderCount);
        lastShownCount = receipt.count;
      }
    } else lastShownCount = null;
    bannerQueue = updateBannerQueue(bannerQueue, tick);
    const current = bannerQueue[0];
    hide(banner, !current);
    if (current) {
      setText(banner, current.text);
      if (banner.dataset.event !== current.type) banner.dataset.event = current.type;
    }
    for (let i = notices.length - 1; i >= 0; i--) {
      if (tick >= notices[i].until) notices.splice(i, 1)[0].node.remove();
    }
  }

  function hasFeedback() {
    return phase === 'playing' && (!banner.hidden || notices.length > 0);
  }

  function placeFeedback(train) {
    const size = node => ({ width: node.offsetWidth, height: node.offsetHeight });
    const layout = layoutFeedback({ width: play.clientWidth, height: play.clientHeight,
      hudBottom: hud.offsetTop + hud.offsetHeight, train,
      ranking: panelBounds(ranking), hud: panelBounds(hud),
      banner: !banner.hidden && size(banner), delivery: notices.length && size(feedback) });
    function position(node, bounds) {
      node.style.visibility = bounds ? '' : 'hidden';
      if (!bounds) return;
      node.style.left = bounds.left + 'px';
      node.style.top = bounds.top + 'px';
    }
    position(banner, layout.banner);
    position(feedback, layout.delivery);
  }

  function pulse(node) {
    if (actions.reduced()) return;
    for (const anim of node.getAnimations()) anim.cancel();
    node.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 150, easing: 'ease-out' });
  }

  function notice(text, eventTick, type) {
    let item = notices.find(n => n.type === type);
    if (!item) {
      if (notices.length >= 2) notices.shift().node.remove();
      item = { type, node: element(feedback, 'strong', 'sorter-delivery') };
      item.node.dataset.event = type;
      notices.push(item);
    }
    item.until = eventTick + Math.round(1.1 / STEP);
    setText(item.node, text);
    pulse(item.node);
  }

  function event(e, eventTick = tick, state) {
    if (phase !== 'playing') return;
    const key = id => (id === 0 ? 'player' : state?.rivals[id - 1]?.name) ?? rows.get(id)?.key;
    let text, type = e.type;
    switch (type) {
      case 'pickup':
        if (!e.id) {
          pickupTotal = (eventTick - pickupTick <= .7 / STEP ? pickupTotal : 0) + e.count;
          pickupTick = eventTick;
          notice('+' + pickupTotal, eventTick, 'pickup');
        }
        break;
      case 'driftRelease':
        if (!e.id) releaseTier = e.tier;
        break;
      case 'deliver':
        if (!e.id) lastOrder = { ...e, until: eventTick + Math.round(1.1 / STEP) };
        break;
      case 'crash':
        if (e.by === 0) { type = 'kill'; text = copy.kill(key(e.victim)); }
        if (e.victim === 0) lastCrash = { key: key(e.by), letters: e.letters, tick: eventTick };
        break;
      case 'audit': text = copy.audit(key(e.id), e.count); break;
      case 'rush': text = copy.bellRush; break;
      case 'burst': text = copy.burst(copy.bags[e.bag]); break;
      case 'hot': {
        const box = String(e.box + 1).padStart(2, '0');
        text = e.preview ? copy.hotSoon(box) : copy.hotChange(box);
        break;
      }
    }
    if (text) bannerQueue = updateBannerQueue(bannerQueue, eventTick, { text, type });
  }

  function arrow(kind, point, label) {
    const { marker, icon, name } = arrows[kind];
    hide(marker, !point || phase !== 'playing');
    if (marker.hidden) return;
    setText(name, label ?? (kind === 'gold' ? copy.gold : ''));
    icon.style.transform = 'rotate(' + point.angle.toFixed(3) + 'rad)';
    const width = play.clientWidth, height = play.clientHeight;
    const panels = [hud, ranking, pause].map(node => panelBounds(node)).concat(arrowBounds);
    if (!instructions.hidden) {
      const rect = panelBounds(instructions);
      panels.push(offsetBox(rect, { x: -instructions.offsetWidth / 2, y: 0 }));
    }
    if (!order.hidden) panels.push(panelBounds(order));
    const labelWidth = marker.offsetWidth, labelHeight = marker.offsetHeight;
    const center = placeThreatLabel({ x: point.x * width, y: point.y * height, width, height },
      labelWidth, labelHeight, panels);
    if (!center) { marker.hidden = true; return; }
    arrowBounds.push({ left: center.x - labelWidth / 2, right: center.x + labelWidth / 2,
      top: center.y - labelHeight / 2, bottom: center.y + labelHeight / 2 });
    marker.style.left = center.x + 'px';
    marker.style.top = center.y + 'px';
  }

  function liveTags(mail, project) {
    if (!mail.length && !tags.size) return;
    const visible = new Set();
    for (const letter of mail) {
      const { left, top } = project(letter.x, letter.z, letter.y + 1.45);
      if (left < 0 || left > 100 || top < 0 || top > 100) continue;
      visible.add(letter.id);
      let tag = tags.get(letter.id);
      if (!tag) {
        const node = element(play, 'span', 'sorter-live-tag');
        const ring = element(node, 'span', 'sorter-live-ring');
        const time = element(ring, 'b');
        element(node, 'span', '', copy.liveLabel(copy.bags[letter.bag]));
        tag = { node, ring, time };
        tags.set(letter.id, tag);
      }
      tag.node.style.left = left.toFixed(2) + '%';
      tag.node.style.top = top.toFixed(2) + '%';
      const fraction = Math.max(0, Math.min(1, letter.remaining / LIVE_SECONDS));
      tag.ring.style.setProperty('--remaining', Math.ceil(360 * fraction) + 'deg');
      setText(tag.time, String(Math.ceil(letter.remaining)));
    }
    for (const [id, tag] of tags) {
      if (visible.has(id)) continue;
      tag.node.remove();
      tags.delete(id);
    }
  }

  function result(report, best, startedAt) {
    setPhase('over');
    scrim.replaceChildren();
    const panel = card();
    panel.dataset.result = report.place === 1 ? 'champion' : 'finished';
    const headline = element(panel, 'div', 'sorter-headline');
    element(headline, 'p', 'sorter-label', copy.name + ' / ' + copy.settlement);
    const stars = element(headline, 'span', 'sorter-stars', '★'.repeat(report.stars) + '☆'.repeat(3 - report.stars));
    stars.setAttribute('aria-label', copy.stars(report.stars));
    const hero = element(panel, 'div', 'sorter-result-hero');
    element(hero, 'strong', 'sorter-final-place', copy.place(report.place));
    element(hero, 'h2', '', copy.titles[report.title]);
    const stats = element(panel, 'dl', 'sorter-stats');
    for (const [key, value, className] of [
      [copy.banked, copy.number(report.score)], [copy.kills, copy.number(report.kills)],
      [copy.crashes, copy.number(report.crashes)], [copy.longest, copy.letters(report.longest)],
      [copy.biggest, copy.letters(report.biggest.count) + ' · ' + copy.pointsUnit(copy.number(report.biggest.score))],
      [copy.nemesis, report.nemesis ? copy.courierName(report.nemesis) : copy.none],
      [copy.best, copy.place(best), 'sorter-best sorter-best-place'],
    ]) {
      const group = element(stats, 'div', className);
      element(group, 'dt', '', key);
      element(group, 'dd', '', value);
    }
    element(panel, 'p', 'sorter-gap', copy.nearMiss(report));
    element(panel, 'p', 'sorter-recap', copy.recap(report.recap));
    const data = element(panel, 'div', 'sorter-data');
    for (const line of copy.data(report.data, startedAt)) element(data, 'p', '', line);
    const buttons = element(panel, 'div', 'sorter-buttons');
    const again = button(buttons, copy.retry, actions.restart, true);
    button(buttons, copy.exit, actions.exit);
    again.focus({ preventScroll: true });
  }

  setPhase('loading');
  return { root, stage, update, reset, hasFeedback, placePanels, placeFeedback, event, arrow, liveTags, result, empty: () => setPhase('empty') };
}
