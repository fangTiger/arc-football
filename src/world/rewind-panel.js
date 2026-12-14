import { broadcastShort } from './broadcast-text.js';
import { lang, t } from './i18n-city.js';
import { element } from './map-labels.js';
import { bucketMs, createRewindPlayer, timelineBuckets } from './rewind-player.js';
import './rewind-panel.css';

const clockFormat = (language, seconds) => new Intl.DateTimeFormat(language, {
  hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }), hourCycle: 'h23',
});

export function createRewindPanel(record, { attach, focus, ...effects }) {
  const player = createRewindPlayer(record, effects);
  const { range, rows } = player, span = Math.max(1, range.to - range.from);
  let shortTime, fullTime, chartWidth = 0;
  const root = element('section', 'city-rewind-panel city-glass');
  const badge = element('span', 'city-rewind-badge');
  const header = element('header', 'city-rewind-header');
  const heading = element('h2', '', t('cityRewindTitle'));
  const coverage = element('span', 'city-rewind-coverage');
  const chart = element('div', 'city-rewind-chart');
  const canvas = element('canvas', 'city-rewind-bars');
  canvas.setAttribute('aria-hidden', 'true');
  const scrub = element('input', 'city-rewind-scrub');
  scrub.type = 'range';
  scrub.min = 0;
  scrub.max = span;
  const needle = element('div', 'city-rewind-needle');
  const stamp = element('time', 'city-rewind-time');
  needle.append(stamp);
  const markers = element('div', 'city-rewind-markers');
  const scale = element('div', 'city-rewind-scale');
  const from = element('time'), to = element('time');
  const legend = element('span', 'city-rewind-legend');
  const majorLabel = element('span', 'city-rewind-major-label');
  const mediumLabel = element('span', 'city-rewind-medium-label');
  legend.append(majorLabel, mediumLabel);
  scale.append(from, legend, to);
  const controls = element('footer', 'city-rewind-controls');
  const speeds = element('div', 'city-rewind-speeds');
  speeds.setAttribute('role', 'group');

  function button(text, title, action, className) {
    const el = element('button', className, text);
    el.type = 'button';
    if (title) el.setAttribute('aria-label', title);
    el.onclick = () => { action(); paint(); };
    return el;
  }
  function label(el, key, shortcut) {
    const name = t(key);
    el.setAttribute('aria-label', name);
    el.title = shortcut ? name + ' · ' + shortcut : name;
  }

  const play = button('', '', player.toggle, 'city-rewind-play');
  const prev = button('‹', '', () => player.jump(-1));
  const next = button('›', '', () => player.jump(1));
  const close = button('×', '', () => panel.close(true), 'city-rewind-close');
  const rateButtons = [10, 30, 60].map(speed => button(speed + '×', '', () => player.setSpeed(speed)));
  speeds.append(...rateButtons);
  controls.append(prev, play, next, speeds);
  header.append(heading, coverage, close);
  chart.append(canvas, scrub, needle, markers);
  root.append(header, chart, scale, controls);

  const fraction = at => (at - range.from) / span;
  const showRow = row => { player.seek(row.at, row); focus(row.entry.place); };
  const majorMarkers = rows.filter(row => row.entry.tier === 'major').map(row => {
    const el = button('', '', () => showRow(row), 'city-rewind-major');
    el.style.left = 100 * fraction(row.at) + '%';
    markers.append(el);
    return { el, row };
  });
  const buckets = timelineBuckets(record, range);
  let promoLargest;
  if (document.documentElement.dataset.promoCapture === '') {
    let largest, amount = 0;
    for (const row of rows) {
      const { kind, payload } = row.entry;
      if (kind === 'record.volume' || kind === 'goal') continue;
      const value = payload?.amountUsd ?? payload?.usdcOut ?? payload?.amount ??
        (payload?.usdc ? Number(payload.value) / 1e6 : 0);
      if (Number.isFinite(value) && value > amount) { largest = row; amount = value; }
    }
    if (largest) {
      const marker = majorMarkers.find(({ row }) => row === largest)?.el;
      if (marker) marker.dataset.promoLargest = '';
      promoLargest = jump => {
        if (jump) { showRow(largest); paint(); }
        const { kind, place, tier } = largest.entry;
        return { at: largest.at, kind, place, tier, amount, marker: Boolean(marker) };
      };
      window.__debug.promoRewindLargest = promoLargest;
    }
  }
  const peak = Math.max(1, ...buckets);
  function draw() {
    const { clientWidth: width, clientHeight: height } = canvas;
    chartWidth = width;
    needle.style.transform = 'translateX(' + fraction(player.at) * width + 'px)';
    const dpr = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const first = Math.floor(range.from / 1000) * 1000;
    const barWidth = width * bucketMs / span;
    const bar = ctx.createLinearGradient(0, 2, 0, height);
    bar.addColorStop(0, '#8fe3ffe0');
    bar.addColorStop(1, '#327c9c75');
    ctx.fillStyle = bar;
    for (const [i, value] of buckets.entries()) {
      const h = value ? 3 + (height - 11) * Math.sqrt(value / peak) : 1;
      const left = Math.max(0, width * fraction(first + i * bucketMs));
      const right = Math.min(width, width * fraction(first + (i + 1) * bucketMs));
      if (right > left) ctx.fillRect(left, height - h, Math.max(.7, right - left - Math.min(2, barWidth / 4)), h);
    }
    ctx.fillStyle = '#8fe3ff';
    for (const row of rows) {
      if (row.entry.tier !== 'medium') continue;
      ctx.beginPath();
      ctx.arc(Math.max(2, Math.min(width - 2, fraction(row.at) * width)), 6, 2.2, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  const firstMajor = majorMarkers[0]?.row.at ?? Infinity;
  const lastMajor = majorMarkers.at(-1)?.row.at ?? -Infinity;
  let lastAt, lastSecond, lastPlaying, lastSpeed;
  function paint() {
    if (lastAt !== player.at) {
      lastAt = player.at;
      const progress = fraction(lastAt);
      scrub.value = lastAt - range.from;
      needle.style.transform = 'translateX(' + progress * chartWidth + 'px)';
      const edge = progress < .14 ? 'start' : progress > .86 ? 'end' : '';
      if (needle.dataset.edge !== edge) needle.dataset.edge = edge;
      if (prev.disabled !== (lastAt <= firstMajor)) prev.disabled = lastAt <= firstMajor;
      if (next.disabled !== (lastAt >= lastMajor)) next.disabled = lastAt >= lastMajor;
    }
    const second = Math.floor(lastAt / 1000);
    if (lastSecond !== second) {
      lastSecond = second;
      const clock = fullTime.format(lastAt);
      stamp.dateTime = clock;
      stamp.textContent = t('cityRewindClock', { time: clock });
      scrub.setAttribute('aria-valuetext', clock);
    }
    if (lastPlaying !== player.playing) {
      lastPlaying = player.playing;
      play.textContent = t(lastPlaying ? 'cityRewindPause' : 'cityRewindPlay');
      label(play, lastPlaying ? 'cityRewindPause' : 'cityRewindPlay', t('cityRewindSpace'));
    }
    if (lastSpeed !== player.speed) {
      lastSpeed = player.speed;
      rateButtons.forEach(el => el.setAttribute('aria-pressed', String(el.textContent === lastSpeed + '×')));
    }
  }

  function localize() {
    const language = lang();
    shortTime = clockFormat(language, false);
    fullTime = clockFormat(language, true);
    heading.textContent = t('cityRewindTitle');
    root.setAttribute('aria-label', heading.textContent);
    badge.textContent = t('cityRewindStatus');
    coverage.textContent = t('cityRewindCoverage', { n: Math.floor(span / 60_000) });
    label(close, 'cityRewindClose', 'Esc');
    label(prev, 'cityRewindPrev', '←');
    label(next, 'cityRewindNext', '→');
    label(scrub, 'cityRewindSeek');
    speeds.setAttribute('aria-label', t('cityRewindSpeed'));
    from.dateTime = from.textContent = shortTime.format(range.from);
    to.dateTime = to.textContent = shortTime.format(range.to);
    majorLabel.textContent = t('cityRewindMajor');
    mediumLabel.textContent = t('cityRewindMedium');
    for (const { el, row } of majorMarkers) {
      el.title = fullTime.format(row.at) + ' · ' + t('cityPlace_' + row.entry.place) + ' · ' + broadcastShort(row.entry, language);
      el.setAttribute('aria-label', el.title);
    }
    lastSecond = lastPlaying = undefined;
    paint();
  }

  scrub.oninput = () => { player.seek(range.from + Number(scrub.value)); paint(); };
  const detach = attach(root, badge);
  const resize = new ResizeObserver(draw);
  resize.observe(canvas);
  localize();
  draw();
  scrub.focus({ preventScroll: true });

  const panel = {
    localize,
    update(dt) { player.update(dt * 1000); paint(); },
    key(event) {
      switch (event.key) {
        case ' ': player.toggle(); break;
        case 'ArrowLeft': player.jump(-1); break;
        case 'ArrowRight': player.jump(1); break;
        case 'Escape': panel.close(true); break;
        default: return false;
      }
      paint();
      return true;
    },
    close(returnFocus) {
      if (promoLargest) delete window.__debug.promoRewindLargest;
      resize.disconnect();
      detach();
      effects.returnFocus?.(returnFocus);
      player.close();
    },
  };
  return panel;
}
