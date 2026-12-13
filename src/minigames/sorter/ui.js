import { LIVE_SECONDS, PERKS, STEP } from './rules.js';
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
  const hud = element(play, 'div', 'sorter-hud');
  const route = element(hud, 'div', 'sorter-route');
  const shift = element(route, 'strong', 'sorter-shift');
  const countdown = element(route, 'span', 'sorter-countdown');
  const bellRush = element(route, 'span', 'sorter-bell-rush', copy.bellRush);
  bellRush.hidden = true;
  const margin = element(hud, 'div', 'sorter-margin');
  element(margin, 'span', 'sorter-label', copy.margin);
  const gap = element(margin, 'strong');
  const dash = element(hud, 'div', 'sorter-dash');
  dash.setAttribute('aria-label', copy.dash);
  element(dash, 'span', '', copy.dash);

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
    ranking.classList.toggle('sorter-obscured', boxesOverlap(board, train));
    const pos = panelPosition(panelBounds(hud, false), train, frame, [panelBounds(pause), board], hudOffset);
    if (pos.x === hudOffset.x && pos.y === hudOffset.y) return;
    hudOffset = pos;
    hud.style.transform = pos.x || pos.y ? 'translate(' + pos.x + 'px,' + pos.y + 'px)' : '';
  }

  const goal = element(play, 'div', 'sorter-goal');
  const destination = element(goal, 'strong');
  const next = element(goal, 'small');
  const pause = button(play, copy.pause, actions.pause);
  pause.className = 'sorter-pause';
  pause.setAttribute('aria-keyshortcuts', 'Escape');
  const instructions = element(play, 'p', 'sorter-controls', copy.controls);
  const banner = element(play, 'strong', 'sorter-banner');
  banner.setAttribute('role', 'status');
  banner.hidden = true;
  const feedback = element(play, 'div', 'sorter-feedback');
  const tags = new Map();
  feedback.setAttribute('role', 'status');
  const arrows = {};
  for (const kind of ['mailbox', 'gold', 'threat']) {
    const marker = element(play, 'div', 'sorter-arrow');
    marker.dataset.kind = kind;
    const icon = element(marker, 'i');
    icon.setAttribute('aria-hidden', 'true');
    arrows[kind] = { marker, icon, name: element(marker, 'span') };
    marker.hidden = true;
  }
  const scrim = element(root, 'div', 'sorter-scrim');
  let phase, tick = 0, mute;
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
    clearFeedback();
    play.hidden = phase !== 'playing';
    scrim.hidden = phase === 'playing';
    scrim.replaceChildren();
    mute = null;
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
      const buttons = element(panel, 'div', 'sorter-buttons');
      const first = button(buttons, copy.resume, actions.resume, true);
      button(buttons, copy.restart, actions.restart);
      mute = button(buttons, actions.muted() ? copy.unmute : copy.mute, () => {
        actions.mute();
        setText(mute, actions.muted() ? copy.unmute : copy.mute);
      });
      button(buttons, copy.exit, actions.exit);
      first.focus({ preventScroll: true });
    }
  }

  function updateBoard(state) {
    if (state === lastBoardState) return;
    const reset = !lastBoardState || state.tick <= lastBoardState.tick;
    const cars = [state.player, ...state.rivals];
    const out = cars.filter(car => car.eliminated).sort((a, b) => b.eliminatedAt - a.eliminatedAt);
    const order = [...state.ranking, ...out.map(car => car.id)];
    const last = state.ranking.at(-1);
    const atRisk = last === 0;
    const cutScore = cars[atRisk ? state.ranking.at(-2) : last].shiftScore;
    const difference = state.player.shiftScore - cutScore;
    setText(gap, (atRisk ? '−' : '+') + copy.number(Math.abs(difference)));
    margin.classList.toggle('sorter-at-risk', atRisk);
    setText(active, copy.active(state.ranking.length));
    for (const [i, id] of order.entries()) {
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
        const line = element(node, 'span', 'sorter-cutoff', copy.cutoff);
        row = { node, pos, change, points, tail, line, key: car.name, place, changedUntil: 0 };
        rows.set(id, row);
      }
      if (reset) row.changedUntil = 0;
      else if (place !== row.place && !car.eliminated) {
        row.change.dataset.direction = place < row.place ? 'up' : 'down';
        setText(row.change, place < row.place ? '▲' : '▼');
        row.changedUntil = state.tick + Math.round(.85 / STEP);
      }
      hide(row.change, car.eliminated || state.tick >= row.changedUntil);
      hide(row.line, id !== last);
      if (row.node.dataset.danger !== String(id === last)) row.node.dataset.danger = String(id === last);
      if (row.node.dataset.out !== String(car.eliminated)) row.node.dataset.out = String(car.eliminated);
      if (list.children[i] !== row.node) list.insertBefore(row.node, list.children[i] ?? null);
      setText(row.pos, String(place));
      setText(row.points, String(car.shiftScore));
      setText(row.tail, car.eliminated ? copy.out : String(car.tail.length));
      row.place = place;
    }
    lastBoardState = state;
  }

  function update(value, state, objective) {
    setPhase(value);
    if (mute) setText(mute, actions.muted() ? copy.unmute : copy.mute);
    if (phase !== 'playing' || !state) return;
    if (state.tick < tick) clearFeedback();
    tick = state.tick;
    const car = state.player;
    const closing = state.shiftLeft <= 10;
    setText(shift, copy.shift(state.shift));
    setText(countdown, copy.countdown(Math.ceil(state.shiftLeft)));
    hide(bellRush, !closing);
    route.classList.toggle('sorter-closing', closing);
    updateBoard(state);
    const recharge = 1.2 * (1 - PERKS.dash[state.perks.dash]);
    const degrees = Math.round(360 * Math.max(0, 1 - car.cooldown / recharge)) + 'deg';
    if (dash.style.getPropertyValue('--charge') !== degrees) dash.style.setProperty('--charge', degrees);
    setText(destination, objective.kind === 'deliver' ? copy.destination(copy.bags[objective.bag]) : copy.pickup);
    hide(next, !objective.next);
    if (objective.next) setText(next, copy.next(objective.next.need, objective.next.multiplier));
    hide(instructions, tick * STEP >= 6);
    bannerQueue = updateBannerQueue(bannerQueue, tick);
    const current = bannerQueue[0];
    hide(banner, !current);
    if (current) {
      setText(banner, current.text);
      if (banner.dataset.event !== current.type) banner.dataset.event = current.type;
    }
    while (notices.length && tick >= notices[0].until) notices.shift().node.remove();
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

  function notice(text, eventTick, type) {
    if (notices.length >= 2) notices.shift().node.remove();
    const node = element(feedback, 'strong', 'sorter-delivery', text);
    node.dataset.event = type;
    notices.push({ node, until: eventTick + Math.round(1.6 / STEP) });
  }

  function headline(text, type, eventTick) {
    bannerQueue = updateBannerQueue(bannerQueue, eventTick, { text, type });
  }

  function event(e, eventTick = tick) {
    if (phase !== 'playing') return;
    if (e.type === 'deliver' && !e.id) notice(copy.delivery(e), eventTick, e.type);
    if (e.type === 'scatter' && !e.attacker) notice(copy.steal(e.score), eventTick, e.type);
    if (e.type === 'revenge' && !e.id) notice(copy.revenge, eventTick, e.type);
    if (e.type === 'streak' && !e.id) notice(copy.streak(e.count), eventTick, e.type);
    if (e.type === 'clutch') notice(copy.clutch, eventTick, e.type);
    if (e.type === 'eliminate') {
      if (e.player) notice(copy.fired, eventTick, e.type);
      else headline(copy.eliminated(rows.get(e.id).key), e.type, eventTick);
    }
    if ((e.type === 'shift' && e.final) || e.type === 'rush') {
      if (e.final) headline(copy.final, 'final', eventTick);
      else headline(copy.rush(copy.bags[e.bag]), e.type, eventTick);
    }
  }

  function arrow(kind, point, label) {
    const { marker, icon, name } = arrows[kind];
    hide(marker, !point || phase !== 'playing');
    if (marker.hidden) return;
    setText(name, label ?? (kind === 'gold' ? copy.gold : ''));
    icon.style.transform = 'rotate(' + point.angle.toFixed(3) + 'rad)';
    if (kind !== 'threat') {
      marker.style.left = (point.x * 100).toFixed(2) + '%';
      marker.style.top = (point.y * 100).toFixed(2) + '%';
      return;
    }
    const width = play.clientWidth, height = play.clientHeight;
    const panels = [hud, ranking, pause].map(node => panelBounds(node));
    const center = placeThreatLabel({ x: point.x * width, y: point.y * height, width, height },
      marker.offsetWidth, marker.offsetHeight, panels);
    if (!center) { marker.hidden = true; return; }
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
    const champion = report.result === 'champion';
    panel.dataset.result = report.result;
    const headline = element(panel, 'div', 'sorter-headline');
    element(headline, 'p', 'sorter-label', copy.name + ' / ' + (champion ? copy.win : copy.fired));
    const stars = element(headline, 'span', 'sorter-stars', '★'.repeat(report.stars) + '☆'.repeat(3 - report.stars));
    stars.setAttribute('aria-label', copy.stars(report.stars));
    const hero = element(panel, 'div', 'sorter-result-hero');
    element(hero, 'strong', 'sorter-final-place', copy.place(report.place));
    element(hero, 'h2', '', copy.titles[report.title]);
    const trace = element(panel, 'div', 'sorter-history');
    element(trace, 'span', 'sorter-label', copy.history);
    element(trace, 'strong', '', copy.historyText(report.history, report.result));
    if (!champion) element(panel, 'p', 'sorter-gap', copy.nearMiss(report.shift, report.nearMiss));
    const stats = element(panel, 'dl', 'sorter-stats');
    for (const [key, value, className] of [
      [copy.steals, copy.number(report.steals)], [copy.stolen, copy.number(report.stolen)],
      [copy.nemesis, report.nemesis ? copy.courierName(report.nemesis) : copy.none],
      [copy.best, copy.place(best), 'sorter-best sorter-best-place'],
    ]) {
      const group = element(stats, 'div', className);
      element(group, 'dt', '', key);
      element(group, 'dd', '', value);
    }
    element(panel, 'p', 'sorter-recap', copy.recap(report.recap));
    const data = element(panel, 'div', 'sorter-data');
    for (const line of copy.data(report.data, startedAt)) element(data, 'p', '', line);
    const buttons = element(panel, 'div', 'sorter-buttons');
    const again = button(buttons, copy.retry, actions.restart, true);
    button(buttons, copy.exit, actions.exit);
    again.focus({ preventScroll: true });
  }

  setPhase('loading');
  return { root, stage, update, hasFeedback, placePanels, placeFeedback, event, arrow, liveTags, result, empty: () => setPhase('empty') };
}
