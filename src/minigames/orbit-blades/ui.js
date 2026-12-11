import { DASH_COOLDOWN, EDGE, MAX_AI } from './core.js';
import { bladeTier, showRoundControls } from './feedback.js';
import { COPY } from './copy.js';

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(label, action, prominent = false) {
  const node = element('button', prominent ? 'orbit-primary' : '', label);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function setText(node, value) {
  if (node.textContent !== String(value)) node.textContent = value;
}

export function createUi(container, lang, actions) {
  const words = COPY[lang] ?? COPY.en;
  const fmt = new Intl.NumberFormat(lang);
  const root = element('section', 'orbit');
  root.tabIndex = -1;
  const labels = element('canvas', 'orbit-labels');
  labels.setAttribute('aria-hidden', 'true');
  const stats = element('div', 'orbit-stats');
  const meters = [words.stay, words.blades, words.kills].map((label, i) => {
    const slot = element('span', i === 1 ? 'orbit-blade-meter' : 'orbit-capsule');
    const value = element('strong', '', '0');
    slot.append(element('small', '', label), value);
    stats.append(slot);
    return value;
  });
  const board = element('aside', 'orbit-board');
  const rows = Array.from({ length: 6 }, () => {
    const row = element('li'), rank = element('span'), name = element('span'), count = element('b');
    row.append(rank, name, count);
    return { row, rank, name, count };
  });
  const list = element('ol');
  for (const { row } of rows) list.append(row);
  board.append(element('h3', '', words.board), list);
  const mapFrame = element('div', 'orbit-map');
  const mapLabel = element('div', 'orbit-map-label', words.map);
  const map = element('canvas');
  map.width = map.height = 240;
  map.setAttribute('aria-label', words.map);
  const status = element('small', 'orbit-source');
  mapFrame.append(mapLabel, map, status);
  const mapPen = map.getContext('2d');
  const dock = element('div', 'orbit-dock');
  const dash = element('div', 'orbit-dash');
  const dashRing = element('span', 'orbit-dash-ring', '↯');
  const dashTime = element('small');
  dash.append(dashRing, element('span', '', words.dash), dashTime);
  const pause = button('Ⅱ', actions.pause);
  pause.className = 'orbit-pause-button';
  pause.setAttribute('aria-label', words.pause);
  pause.title = words.pause + ' · ' + words.pauseKeys;
  dock.append(dash, pause);
  const controls = matchMedia('(pointer: coarse)').matches ? words.touchControls : words.controls;
  const controlsLine = element('p', 'orbit-controls', controls);
  const danger = element('div', 'orbit-danger');
  danger.setAttribute('aria-hidden', 'true');
  const banner = element('div', 'orbit-banner');
  banner.setAttribute('role', 'status');
  const bannerText = element('strong');
  const bannerDetail = element('span');
  banner.append(bannerText, bannerDetail);
  const overlay = element('div', 'orbit-overlay');
  const panel = element('div', 'orbit-panel');
  overlay.append(panel);
  root.append(labels, danger, stats, board, mapFrame, controlsLine, banner, dock, overlay);
  container.append(root);
  const ranks = [];
  const names = Array.from({ length: MAX_AI + 1 }, (_, id) => id ? words.walker(id) : words.teacher);
  const defaults = names.slice();
  const bladeBounce = meters[1].animate([
    { transform: 'scale(1)' }, { transform: 'scale(1.23)', offset: .28 }, { transform: 'scale(1)' },
  ], { duration: 260, easing: 'ease-out' });
  const bannerPunch = bannerText.animate([
    { opacity: 1, transform: 'scale(1.18)' }, { opacity: 1, transform: 'scale(.95)', offset: .18 },
    { opacity: 1, transform: 'scale(1)', offset: .73 }, { opacity: 0, transform: 'scale(1.06)' },
  ], { duration: 800, easing: 'ease-out' });
  bladeBounce.cancel();
  bannerPunch.cancel();
  let shownBlades, shownMessage, shownDanger = false, shownControls = true, shownCharge;

  function layer(content, focus) {
    panel.replaceChildren(...content);
    overlay.hidden = false;
    focus?.focus();
  }

  function pauseMenu(reduced) {
    const option = element('label', 'orbit-option', words.reduced);
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = reduced;
    checkbox.onchange = () => actions.reduced(checkbox.checked);
    option.prepend(checkbox);
    const resume = button(words.continue, actions.resume, true);
    const options = element('div', 'orbit-options');
    options.append(option, button(words.back, actions.back));
    layer([element('h2', '', words.pause), element('p', 'orbit-keys', controls), resume, options], resume);
  }

  function result(game, record) {
    const kicker = element('p', 'orbit-result-state' + (record.isNew ? ' orbit-record' : ''), record.isNew ? words.record : words.eliminate);
    const score = element('div', 'orbit-result-score');
    score.append(element('span', '', words.score), element('strong', '', fmt.format(game.score)));
    const best = element('p', 'orbit-best', words.best + '　' + fmt.format(record.best));
    const gap = element('p', 'orbit-gap', words.gap(fmt.format(record.gap)));
    gap.hidden = record.isNew;
    const details = element('p', 'orbit-keys', words.stay + ' ' + duration(game.time) + '　·　'
      + words.peak + ' ' + game.peak + '　·　' + words.kills + ' ' + game.kills);
    const restart = button(words.restart, actions.restart, true);
    layer([kicker, score, best, gap, details, restart, button(words.back, actions.back)], restart);
  }

  function duration(seconds) {
    const whole = Math.floor(seconds);
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }

  function updateNames(realNames, time) {
    for (let i = 1; i <= MAX_AI; i++) {
      names[i] = time < 3.3 && i < 3 ? (i === 1 ? words.threat : words.weak) : realNames[i - 1] ?? defaults[i];
    }
  }

  function paintMap(game) {
    const size = map.width;
    mapPen.fillStyle = '#101d2c';
    mapPen.fillRect(0, 0, size, size);
    mapPen.strokeStyle = '#293a50';
    mapPen.lineWidth = 1;
    for (let i = size / 8; i < size; i += size / 4) {
      mapPen.beginPath();
      mapPen.moveTo(i, 0);
      mapPen.lineTo(i, size);
      mapPen.moveTo(0, i);
      mapPen.lineTo(size, i);
      mapPen.stroke();
    }
    const player = game.player;
    const unit = (size - 12) / (EDGE * 2);
    for (const actor of game.actors) {
      if (!actor.active) continue;
      const own = actor === player;
      if (!own && (actor.knives <= player.knives || Math.hypot(actor.x - player.x, actor.z - player.z) > 38)) continue;
      const x = size / 2 + actor.x * unit, y = size / 2 + actor.z * unit;
      mapPen.fillStyle = own ? '#ffcb74' : '#f489a7';
      mapPen.beginPath();
      mapPen.arc(x, y, own ? 6 : 4, 0, Math.PI * 2);
      mapPen.fill();
      if (!own || Math.abs(actor.vx) + Math.abs(actor.vz) < 1) continue;
      const speed = Math.hypot(actor.vx, actor.vz);
      mapPen.strokeStyle = '#ffcb74';
      mapPen.lineWidth = 2;
      mapPen.beginPath();
      mapPen.moveTo(x, y);
      mapPen.lineTo(x + 14 * actor.vx / speed, y + 14 * actor.vz / speed);
      mapPen.stroke();
    }
  }

  function refresh(game, offline, reduced) {
    setText(meters[0], duration(game.time));
    const knives = game.player.knives;
    if (knives !== shownBlades) {
      setText(meters[1], knives);
      const tier = bladeTier(knives);
      if (stats.dataset.tier !== tier) stats.dataset.tier = tier;
      if (!reduced && shownBlades !== undefined) {
        bladeBounce.currentTime = 0;
        bladeBounce.play();
      }
      shownBlades = knives;
    }
    setText(meters[2], game.kills);
    setText(status, offline ? words.offline : words.live);
    status.classList.toggle('orbit-live', !offline);
    ranks.length = 0;
    for (const actor of game.actors) if (actor.active || actor === game.player) ranks.push(actor);
    ranks.sort((a, b) => b.knives - a.knives || a.id - b.id);
    const me = ranks.indexOf(game.player);
    for (let i = 0; i < rows.length; i++) {
      const { row, rank, name, count } = rows[i];
      const index = i === 5 && me >= 5 ? me : i;
      const actor = ranks[index];
      row.hidden = !actor || i === 5 && me < 5;
      if (row.hidden) continue;
      row.classList.toggle('orbit-me', actor === game.player);
      setText(rank, String(index + 1).padStart(2, '0'));
      setText(name, names[actor.id]);
      setText(count, actor.knives);
    }
    paintMap(game);
  }

  function animate(game, message, messageAge, reduced) {
    const playing = game.phase === 'playing';
    if (message !== shownMessage) {
      shownMessage = message;
      bannerPunch.cancel();
      if (message) {
        banner.dataset.kind = message.kind;
        setText(bannerText, message.title);
        setText(bannerDetail, message.detail ?? '');
        bannerPunch.effect.updateTiming({ duration: message.duration });
      }
    }
    banner.hidden = !playing || !message;
    if (!reduced && (message?.kind === 'fight' || message?.kind === 'combo')) {
      // 跳到本局当前帧，暂停恢复和快进都不会重播入场。
      bannerPunch.currentTime = messageAge;
    } else if (bannerPunch.currentTime !== null) {
      bannerPunch.cancel();
    }
    const controlsVisible = showRoundControls(game);
    if (controlsVisible !== shownControls) {
      controlsLine.hidden = !controlsVisible;
      shownControls = controlsVisible;
    }
    const { player } = game;
    let threatened = false;
    if (playing) {
      for (const actor of game.actors) {
        if (actor.active && actor.knives > player.knives && (actor.x - player.x) ** 2 + (actor.z - player.z) ** 2 < 8 ** 2) {
          threatened = true;
          break;
        }
      }
    }
    if (threatened !== shownDanger) {
      danger.classList.toggle('orbit-danger-active', threatened);
      shownDanger = threatened;
    }
    const percent = game.cooldown === 0 ? 60 : Math.floor((1 - game.cooldown / DASH_COOLDOWN) * 60);
    if (shownCharge !== percent) {
      shownCharge = percent;
      dashRing.style.setProperty('--orbit-charge', percent / 60);
      setText(dashTime, game.cooldown === 0 ? words.ready : game.cooldown.toFixed(1) + 's');
    }
  }

  function startRound() {
    shownBlades = undefined;
    shownMessage = undefined;
    banner.hidden = true;
    bladeBounce.cancel();
    bannerPunch.cancel();
  }

  function live() {
    overlay.hidden = true;
    root.focus({ preventScroll: true });
  }

  return { root, words, labels, names, startRound, pauseMenu, result, updateNames, refresh, animate, live };
}
