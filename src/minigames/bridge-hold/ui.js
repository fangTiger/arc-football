import { WHALE_WARNING } from './rules.js';
import { createUTeacherBadge } from '../shared/u-teacher.js';

export function createUI(container, copy, lang, actions) {
  const format = new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US');
  let panel;
  function element(tag, className, parent, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }

  function button(parent, text, action, className = '') {
    const node = element('button', className, parent, text);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  const root = element('section', 'bridge', container);
  root.setAttribute('aria-label', copy.bridge);
  const stage = element('div', 'bridge-stage', root);
  stage.tabIndex = 0;
  stage.setAttribute('aria-label', copy.controls);
  const top = element('div', 'bridge-top', root);
  const notice = element('strong', 'bridge-notice', top);
  notice.setAttribute('role', 'status');
  const goal = element('span', 'bridge-goal', top);
  const warning = element('progress', 'bridge-warning-meter', top);
  warning.setAttribute('aria-hidden', 'true');
  warning.max = WHALE_WARNING;
  const health = element('div', 'bridge-boss', top);
  const bossName = element('strong', '', health);
  const bar = element('progress', '', health);
  const bossHp = element('span', '', health);
  const pause = button(root, copy.pause, actions.pause, 'bridge-pause');
  pause.setAttribute('aria-keyshortcuts', 'Escape P');

  const hud = element('div', 'bridge-hud', root);
  const squad = element('div', 'bridge-squad', hud);
  const badge = createUTeacherBadge();
  badge.setAttribute('aria-hidden', 'true');
  squad.append(badge);
  const stats = element('div', '', squad);
  element('span', '', stats, copy.squad);
  const coins = element('strong', '', stats);
  const track = element('div', 'bridge-track', hud);
  const distance = element('strong', '', track);
  const source = element('span', '', track);
  const weapon = element('div', 'bridge-weapon', hud);
  element('span', '', weapon, copy.weapon);
  const weaponName = element('strong', '', weapon);
  const weaponMeter = element('div', 'bridge-weapon-meter', weapon);
  const pips = copy.weapons.map(() => element('i', '', weaponMeter));
  const combo = element('strong', 'bridge-combo', root);
  let lastPhase, lastWeapon = -1, lastScore = -1;

  function set(node, value) { if (node.textContent !== value) node.textContent = value; }

  function modal(phase, game) {
    panel?.remove();
    panel = null;
    if (!['intro', 'paused', 'over'].includes(phase)) {
      stage.focus({ preventScroll: true });
      return;
    }
    const modal = element('div', 'bridge-curtain', root);
    panel = modal;
    const card = element('section', 'bridge-card', modal);
    element('p', 'bridge-kicker', card, copy.bridge);
    let action;
    if (phase === 'intro') {
      element('h1', '', card, copy.intro);
      element('p', 'bridge-lead', card, copy.introLead);
      const list = element('ul', 'bridge-guide', card);
      const icons = ['↔', '⊞', '✦'];
      for (let i = 0; i < icons.length; i++) {
        const item = element('li', '', list);
        element('b', '', item, icons[i]).setAttribute('aria-hidden', 'true');
        element('span', '', item, copy.steps[i]);
      }
      element('kbd', '', card, copy.controls);
      action = button(card, game.viewingGuide ? copy.continue : copy.begin, actions.begin, 'bridge-primary');
    } else if (phase === 'paused') {
      element('h1', '', card, copy.paused);
      element('kbd', '', card, copy.pauseKeys);
      action = button(card, copy.continue, actions.pause, 'bridge-primary');
      button(card, copy.review, actions.review);
      button(card, copy.back, actions.back);
    } else {
      card.classList.toggle('bridge-record', game.result.isNew);
      element('h1', '', card, game.result.isNew ? copy.newBest : copy.over);
      element('p', 'bridge-score-label', card, copy.score);
      element('strong', 'bridge-final-score', card, format.format(game.score));
      const result = element('dl', 'bridge-result', card);
      element('dt', '', result, copy.best);
      element('dd', '', result, format.format(game.result.best));
      element('p', 'bridge-gap', card, game.result.isNew ? '' : copy.gap(format.format(game.result.gap)));
      action = button(card, copy.retry, actions.retry, 'bridge-primary');
      button(card, copy.back, actions.back);
    }
    action.focus({ preventScroll: true });
  }

  function update(game) {
    if (lastPhase !== game.phase) {
      lastPhase = game.phase;
      root.dataset.phase = lastPhase;
      modal(lastPhase, game);
    }
    if (lastScore !== game.score) {
      lastScore = game.score;
      actions.score(game.score);
    }
    const active = game.phase === 'playing' || game.phase === 'practice';
    pause.hidden = !active;
    top.hidden = hud.hidden = !active;
    combo.hidden = !active || game.combo < 2;
    health.hidden = !game.boss;
    if (!active) return;
    const message = copy[game.notice] || (game.rest ? copy.rest : game.phase === 'practice' ? copy.gate : copy.objective);
    set(notice, game.noticeDetail == null ? message : message + ' ' + copy.weapons[game.noticeDetail]);
    if (notice.dataset.cue !== game.notice) notice.dataset.cue = game.notice;
    warning.hidden = game.notice !== 'warning';
    if (!warning.hidden) warning.value = game.whaleWarningUntil - game.time;
    set(goal, game.phase === 'practice' ? copy.practice : copy.bridge);
    set(coins, String(game.coins));
    set(distance, format.format(Math.floor(game.distance)) + ' m');
    set(source, game.density >= 1.06 ? copy.trafficBusy : copy.trafficCalm);
    if (game.combo >= 2) set(combo, copy.combo(game.combo));
    if (lastWeapon !== game.weapon) {
      lastWeapon = game.weapon;
      set(weaponName, copy.weapons[game.weapon]);
      for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('ready', i <= lastWeapon);
    }
    if (game.boss) {
      const name = game.boss.kind === 'whale' ? copy.whaleName : copy.bossName;
      set(bossName, name);
      if (bar.getAttribute('aria-label') !== name) bar.setAttribute('aria-label', name);
      bar.max = game.boss.maxHp;
      bar.value = game.boss.hp;
      set(bossHp, format.format(game.boss.hp) + ' / ' + format.format(game.boss.maxHp));
    }
  }
  return { root, stage, update };
}
