import { LANES } from './chart.js';
import { beatCabinet } from '../../venue/arcade/catalog.js';
import { copy } from './copy.js';
import './style.css';

const grades = ['perfect', 'great', 'good', 'miss'];

function element(tag, className, value) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  return el;
}

function button(value, onClick, primary = false) {
  const el = element('button', primary ? 'beat-primary' : '', value);
  el.type = 'button';
  el.onclick = onClick;
  return el;
}

export function createBeatUi(container, language) {
  const words = copy[language] ?? copy.en;
  const root = element('section', 'beat-stage');
  const layer = element('div', 'beat-layer');
  const flash = element('div', 'beat-flash');
  const vignette = element('div', 'beat-vignette');
  const count = element('div', 'beat-count');
  const countNumber = element('strong');
  count.append(countNumber, element('small', '', words.ready));
  const rating = element('div', 'beat-rating');
  const grade = element('strong');
  rating.append(grade);
  const hud = element('div', 'beat-hud');

  function meter(label, className) {
    const wrapper = element('label', className, label);
    const control = element('progress');
    control.max = 100;
    wrapper.append(control);
    return { wrapper, control };
  }
  const hp = meter(words.hp, 'beat-hp');
  const progress = meter(words.progress, 'beat-progress');
  const combo = element('output', 'beat-combo');
  hud.append(hp.wrapper, combo, progress.wrapper);
  const holdTicks = Array.from({ length: LANES }, () => {
    const label = element('span', 'beat-hold-tick');
    label.setAttribute('aria-hidden', 'true');
    label.hidden = true;
    return { label, animation: undefined };
  });
  layer.append(flash, vignette, hud, rating, count, ...holdTicks.map(tick => tick.label));
  root.append(layer);
  root.tabIndex = -1;
  container.append(root);
  let card, transferProgress;
  function hideTick(tick) {
    if (tick.animation) {
      tick.animation.onfinish = null;
      tick.animation.cancel();
      tick.animation = undefined;
    }
    tick.label.hidden = true;
  }

  function write(target, value) {
    if (target.textContent !== value) target.textContent = value;
  }

  function phase(value) {
    root.dataset.phase = value;
    card?.remove();
    card = transferProgress = undefined;
    hud.hidden = !['countdown', 'playing', 'paused'].includes(value);
    count.hidden = value !== 'countdown';
    rating.hidden = true;
    if (value === 'countdown') combo.classList.add('beat-combo-empty');
    if (['playing', 'countdown', 'loading', 'calibration'].includes(value)) root.focus({ preventScroll: true });
  }

  function panel(title, className = '') {
    card = element('section', 'beat-panel ' + className);
    card.append(element('h1', '', title));
    layer.append(card);
    return card;
  }

  function actions(...buttons) {
    const bar = element('div', 'beat-actions');
    bar.append(...buttons);
    card.append(bar);
  }

  function status(value) {
    const line = element('p', 'beat-status', value);
    line.setAttribute('role', 'status');
    card.append(line);
    return line;
  }

  function intro({ difficulty, onDifficulty, reduced, onReduced, onStart, onCalibrate }) {
    phase('intro');
    panel(beatCabinet.name[language], 'beat-intro');
    card.append(element('p', 'beat-pitch', beatCabinet.pitch[language]),
      element('p', 'beat-controls', beatCabinet.controls[language]));
    transferProgress = element('p', 'beat-data');
    card.append(transferProgress);
    const options = element('fieldset', 'beat-difficulties');
    options.append(element('legend', '', words.difficulty));
    for (const key of ['easy', 'normal', 'hard']) {
      const input = element('input');
      input.type = 'radio';
      input.name = 'beat-difficulty';
      input.checked = key === difficulty;
      input.onchange = () => onDifficulty(key);
      const option = element('label');
      option.append(input, element('span', '', words[key]));
      options.append(option);
    }
    const toggle = element('label', 'beat-toggle');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = reduced;
    checkbox.onchange = () => onReduced(checkbox.checked);
    toggle.append(checkbox, document.createTextNode(words.lowFlash));
    card.append(options, toggle);
    actions(button(words.start, onStart, true), button(words.recalibrate, onCalibrate));
    card.querySelector('.beat-primary').focus({ preventScroll: true });
  }

  function calibration(onSkip) {
    phase('calibration');
    panel(words.calibration);
    status(words.tap);
    const beats = element('div', 'beat-calibration');
    const lamps = Array.from({ length: 8 }, () => element('span'));
    beats.append(...lamps);
    beats.setAttribute('aria-hidden', 'true');
    card.append(beats);
    actions(button(words.skip, onSkip, true));
    return n => lamps.forEach((lamp, i) => {
      lamp.classList.toggle('passed', i < n);
      lamp.classList.toggle('current', i === n - 1);
    });
  }

  function result(chart, result, best, onReplay, onExit) {
    phase('result');
    panel(words.finish, 'beat-result');
    const summary = element('div', 'beat-summary');
    const scoreText = element('div');
    scoreText.append(element('small', '', words.score), element('strong', '', result.score.toLocaleString(language)));
    summary.append(scoreText, element('strong', 'beat-letter', result.grade));
    const detail = element('dl', 'beat-details');
    for (const [name, value] of [[words.maxCombo, result.maxCombo], [words.best, best], [words.largest, words.tiers[chart.maxTier]]]) {
      detail.append(element('dt', '', name), element('dd', '', typeof value === 'number' ? value.toLocaleString(language) : value));
    }
    const counts = element('dl', 'beat-counts');
    for (const key of grades) {
      const column = element('div', 'beat-' + key);
      column.append(element('dt', '', words[key]), element('dd', '', result.counts[key]));
      counts.append(column);
    }
    const format = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const range = format.format(chart.from) + '–' + format.format(chart.to);
    const data = element('p', 'beat-data');
    const [prefix, suffix] = words.data(chart.count);
    data.append(prefix, element('span', 'beat-data-range', range), suffix);
    card.append(summary, counts, detail, data);
    if (chart.short) card.append(element('p', 'beat-data', words.short(chart.count)));
    actions(button(words.replay, onReplay, true), button(words.back, onExit));
    card.querySelector('button').focus({ preventScroll: true });
  }

  return {
    root, words, intro, calibration, phase, result,
    transferProgress(count, remaining) { write(transferProgress, words.transferProgress(count, remaining)); },
    loading() { phase('loading'); panel(words.loading); },
    empty(message, onRetry, onExit) {
      phase('empty');
      panel(message);
      actions(button(words.retry, onRetry, true), button(words.back, onExit));
      card.querySelector('button').focus({ preventScroll: true });
    },
    pause(onResume, onRestart, onExit) {
      phase('paused');
      panel(words.paused);
      actions(button(words.resume, onResume, true), button(words.restart, onRestart), button(words.back, onExit));
      card.querySelector('button').focus({ preventScroll: true });
    },
    update({ time, length, lead, judge, last, age, reduced }) {
      if (judge) {
        hp.control.value = judge.hp;
        progress.control.value = Math.max(0, Math.min(100, time / length * 100));
        const display = words.combo + ' ×' + judge.combo.toLocaleString(language);
        if (combo.value !== display) combo.value = display;
        combo.classList.toggle('beat-combo-empty', judge.combo === 0);
      }
      if (!count.hidden) write(countNumber, String(Math.max(1, Math.min(lead, Math.ceil(lead - time)))));
      rating.hidden = !last || age < 0 || age > .82 || root.dataset.phase !== 'playing';
      if (!rating.hidden) {
        grade.className = 'beat-' + last.grade;
        write(grade, last.grade.toUpperCase());
        const pop = reduced ? 0 : .24 * (1 - Math.min(1, age / .18)) ** 2;
        grade.style.transform = 'scale(' + (1 + pop) + ')';
        rating.style.opacity = String(Math.min(1, (.82 - age) * 7));
      }
      flash.classList.toggle('beat-flash-soft', reduced);
    },
    holdTick(lane, value, { x, y }, reduced) {
      const tick = holdTicks[lane];
      const { label } = tick;
      hideTick(tick);
      write(label, '×' + value.toLocaleString(language));
      label.style.left = x + '%';
      label.style.top = y + '%';
      label.hidden = false;
      tick.animation = reduced
        ? label.animate([{ opacity: .72 }, { opacity: 0 }], { duration: 245 })
        : label.animate([
          { opacity: 1, transform: 'translate(-50%, -100%) scale(1.2)' },
          { opacity: 0, transform: 'translate(-50%, -165%)' },
        ], { duration: 245, easing: 'ease-out' });
      tick.animation.onfinish = () => {
        tick.animation = undefined;
        label.hidden = true;
      };
    },
    whale() {
      flash.classList.remove('beat-flash-active');
      // 重新触发同一个柔光层，避免叠加多张全屏卡片。
      void flash.offsetWidth;
      flash.classList.add('beat-flash-active');
    },
    kick() {
      vignette.classList.remove('beat-vignette-active');
      void vignette.offsetWidth;
      vignette.classList.add('beat-vignette-active');
    },
    resetFeedback() {
      for (const tick of holdTicks) hideTick(tick);
      rating.hidden = true;
      flash.classList.remove('beat-flash-active');
      vignette.classList.remove('beat-vignette-active');
    },
  };
}
