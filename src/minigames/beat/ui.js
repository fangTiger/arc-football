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
  const chapterLabel = element('span', 'beat-chapter');
  const banner = element('div', 'beat-chapter-banner');
  banner.setAttribute('role', 'status');
  banner.hidden = true;
  const progress = meter(words.progress, 'beat-progress');
  const combo = element('output', 'beat-combo');
  hud.append(chapterLabel, combo, progress.wrapper);
  const holdTicks = Array.from({ length: LANES }, () => {
    const label = element('span', 'beat-hold-tick');
    label.setAttribute('aria-hidden', 'true');
    label.hidden = true;
    return { label, animation: undefined };
  });
  layer.append(flash, vignette, hud, rating, count, banner, ...holdTicks.map(tick => tick.label));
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
    banner.hidden = true;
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
      element('p', 'beat-controls', beatCabinet.controls[language]),
      element('p', 'beat-pitch', words.instructions),
      element('p', 'beat-pitch', words.bluetoothTip));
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
      if (key === 'easy') {
        // 推荐语作为描述，单选框的名称仍只是难度名。
        const note = element('small', 'beat-recommended', words.recommended);
        note.id = 'beat-recommended-note';
        input.setAttribute('aria-label', words[key]);
        input.setAttribute('aria-describedby', note.id);
        option.append(note);
      }
      options.append(option);
    }
    const toggle = element('label', 'beat-toggle');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = reduced;
    checkbox.onchange = () => onReduced(checkbox.checked);
    toggle.append(checkbox, document.createTextNode(words.lowFlash));
    card.append(options, toggle);
    actions(button(words.start, onStart, true), button(words.calibrate, onCalibrate));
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

  function result(run, result, best, onReplay, onExit) {
    phase('result');
    panel(words.finish, 'beat-result');
    const summary = element('div', 'beat-summary');
    const scoreText = element('div');
    scoreText.append(element('small', '', words.score), element('strong', '', result.score.toLocaleString(language)));
    summary.append(scoreText, element('strong', 'beat-letter', result.grade));
    const detail = element('dl', 'beat-details');
    for (const [name, value] of [[words.accuracy, Math.round(result.accuracy * 100) + '%'], [words.maxCombo, result.maxCombo], [words.best, best]]) {
      detail.append(element('dt', '', name), element('dd', '', typeof value === 'number' ? value.toLocaleString(language) : value));
    }
    const counts = element('dl', 'beat-counts');
    for (const key of grades) {
      const column = element('div', 'beat-' + key);
      column.append(element('dt', '', words[key]), element('dd', '', result.counts[key]));
      counts.append(column);
    }
    const chapters = element('p', 'beat-result-chapters', words.cleared(run.chaptersCleared)
      + ' · ' + words.partial(run.chapter, Math.floor(run.progress * 100)));
    const data = element('p', 'beat-data');
    if (run.count) {
      const format = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      const range = format.format(run.from) + '–' + format.format(run.to);
      const [prefix, suffix] = words.data(run.count);
      data.append(prefix, element('span', 'beat-data-range', range), suffix);
    } else data.textContent = words.noData;
    card.append(summary, chapters, counts, detail, data);
    if (run.reused) card.append(element('p', 'beat-data', words.reused));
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
    pause(onResume, onFinish, onRestart, onExit) {
      phase('paused');
      panel(words.paused);
      actions(button(words.resume, onResume, true), button(words.settle, onFinish),
        button(words.restart, onRestart), button(words.exit, onExit));
      card.querySelector('button').focus({ preventScroll: true });
    },
    update({ time, chapter, progress: fraction, lead, judge, last, age, reduced, banner: cleared }) {
      if (judge) {
        write(chapterLabel, words.chapter(chapter));
        progress.control.value = fraction * 100;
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
      const elapsed = cleared ? time - cleared.start : Infinity;
      banner.hidden = elapsed < 0 || elapsed >= 3;
      if (!banner.hidden) {
        write(banner, words.banner(cleared.chapter, cleared.score.toLocaleString(language), Math.round(cleared.accuracy * 100)));
        banner.style.opacity = String(Math.min(1, (3 - elapsed) / .45));
        banner.style.transform = reduced ? '' : 'translateY(' + Math.min(0, elapsed * 36 - 8) + 'px)';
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
      banner.hidden = true;
      rating.hidden = true;
      flash.classList.remove('beat-flash-active');
      vignette.classList.remove('beat-vignette-active');
    },
  };
}
