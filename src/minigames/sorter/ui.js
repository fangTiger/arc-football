import { LIVE_SECONDS, PERKS, STEP, TITLES } from './rules.js';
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

function duration(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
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
  const time = element(hud, 'div', 'sorter-time');
  const timeLabel = element(time, 'span', 'sorter-label', copy.time);
  const clock = element(time, 'strong', 'sorter-clock');
  const route = element(hud, 'div', 'sorter-route');
  const shift = element(route, 'strong', 'sorter-shift');
  const cargo = element(route, 'span', 'sorter-cargo');
  const dash = element(hud, 'div', 'sorter-dash');
  dash.setAttribute('aria-label', copy.dash);
  element(dash, 'span', '', copy.dash);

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
  for (const kind of ['mailbox', 'gold']) {
    const marker = element(play, 'div', 'sorter-arrow');
    marker.dataset.kind = kind;
    const icon = element(marker, 'i');
    icon.setAttribute('aria-hidden', 'true');
    arrows[kind] = { marker, icon, name: element(marker, 'span') };
    marker.hidden = true;
  }
  const scrim = element(root, 'div', 'sorter-scrim');
  let phase, tick = 0, bannerUntil = 0, mute;
  const notices = [];

  function clearFeedback() {
    for (const { node } of tags.values()) node.remove();
    tags.clear();
    banner.hidden = true;
    bannerUntil = 0;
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

  function update(value, state, objective) {
    setPhase(value);
    if (mute) setText(mute, actions.muted() ? copy.unmute : copy.mute);
    if (phase !== 'playing' || !state) return;
    if (state.tick < tick) clearFeedback();
    tick = state.tick;
    const car = state.player;
    time.classList.toggle('sorter-last-bus', state.lastBus);
    setText(timeLabel, state.lastBus ? copy.lastBus : copy.time);
    setText(clock, String(Math.ceil(state.clock)));
    setText(shift, copy.shift(state.shift));
    setText(cargo, copy.tail + '  ' + car.tail.length + ' / ' + car.capacity);
    const recharge = 1.2 * (1 - PERKS.dash[state.perks.dash]);
    const degrees = Math.round(360 * Math.max(0, 1 - car.cooldown / recharge)) + 'deg';
    if (dash.style.getPropertyValue('--charge') !== degrees) dash.style.setProperty('--charge', degrees);
    setText(destination, objective.kind === 'deliver' ? copy.destination(copy.bags[objective.bag]) : copy.pickup);
    next.hidden = !objective.next;
    if (objective.next) setText(next, copy.next(objective.next.need, objective.next.multiplier));
    instructions.hidden = tick * STEP >= 6;
    banner.hidden = tick >= bannerUntil;
    while (notices.length && tick >= notices[0].until) notices.shift().node.remove();
  }

  function hasFeedback() {
    return phase === 'playing' && (!banner.hidden || notices.length > 0);
  }

  function placeFeedback(train) {
    const size = node => ({ width: node.offsetWidth, height: node.offsetHeight });
    const layout = layoutFeedback({ width: play.clientWidth, height: play.clientHeight,
      hudBottom: hud.offsetTop + hud.offsetHeight, train,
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

  function event(e, eventTick = tick) {
    if (phase !== 'playing') return;
    if (e.type === 'deliver' && e.id === 0) {
      if (notices.length >= 2) notices.shift().node.remove();
      const node = element(feedback, 'strong', 'sorter-delivery', copy.delivery(e));
      notices.push({ node, until: eventTick + Math.round(1.6 / STEP) });
    }
    if (e.type === 'shift' || e.type === 'rush') {
      // 爆单随升班同时发生，一条横幅并列展示两种提示。
      const shiftText = e.type === 'shift' ? copy.shift(e.shift) : '';
      const prefix = e.type === 'rush' && bannerUntil > eventTick ? banner.textContent + '　' : '';
      setText(banner, shiftText || prefix + copy.rush(copy.bags[e.bag]));
      banner.dataset.event = e.type;
      banner.hidden = false;
      bannerUntil = eventTick + Math.round(1.5 / STEP);
    }
  }

  function arrow(kind, point, label) {
    const { marker, icon, name } = arrows[kind];
    marker.hidden = !point || phase !== 'playing';
    if (marker.hidden) return;
    marker.style.left = (point.x * 100).toFixed(2) + '%';
    marker.style.top = (point.y * 100).toFixed(2) + '%';
    icon.style.transform = 'rotate(' + point.angle.toFixed(3) + 'rad)';
    setText(name, label ?? (kind === 'gold' ? copy.gold : ''));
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
    const headline = element(panel, 'div', 'sorter-headline');
    element(headline, 'p', 'sorter-label', copy.name + ' / ' + copy.timeUp);
    const stars = element(headline, 'span', 'sorter-stars', '★'.repeat(report.stars) + '☆'.repeat(3 - report.stars));
    stars.setAttribute('aria-label', copy.stars(report.stars));
    element(panel, 'h2', '', copy.titles[report.title]);
    element(panel, 'span', 'sorter-label', copy.score);
    element(panel, 'strong', 'sorter-final-score', copy.number(report.score));
    const stats = element(panel, 'dl', 'sorter-stats');
    for (const [key, value] of [[copy.survived, duration(report.survived)], [copy.reached, copy.shift(report.shift)],
      [copy.biggest, copy.batch(report.biggest.count, copy.number(report.biggest.score))], [copy.best, copy.number(best)]]) {
      const group = element(stats, 'div');
      element(group, 'dt', '', key);
      element(group, 'dd', '', value);
    }
    element(panel, 'p', 'sorter-recap', copy.recap(report.recap));
    const reminders = [];
    if (report.toNextTitle) reminders.push(copy.nextTitle(copy.number(report.toNextTitle), copy.titles[TITLES[report.titleIndex + 1].key]));
    if (report.toBest) reminders.push(copy.toBest(copy.number(report.toBest)));
    reminders.push(copy.voided(report.voided));
    element(panel, 'p', 'sorter-gap', reminders.join(' '));
    const data = element(panel, 'div', 'sorter-data');
    for (const line of copy.data(report.data, startedAt)) element(data, 'p', '', line);
    const buttons = element(panel, 'div', 'sorter-buttons');
    const again = button(buttons, copy.retry, actions.restart, true);
    button(buttons, copy.exit, actions.exit);
    again.focus({ preventScroll: true });
  }

  setPhase('loading');
  return { root, stage, update, hasFeedback, placeFeedback, event, arrow, liveTags, result, empty: () => setPhase('empty') };
}
