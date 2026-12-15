import { bus } from '../bus.js';
import { DICT, lang, t } from '../world/i18n-city.js';
import { fitText } from '../ui/report-card.js';

const FONT = 'system-ui, -apple-system, "PingFang SC", sans-serif';
const MUTED = '#a2b4bd';

export function venueReportLayout(metricCount) {
  const title = { x: 40, y: 19, width: 1120, height: 92 };
  const hero = { x: 40, y: 123, width: 1120, height: 352 };
  const cols = Math.max(1, Math.min(metricCount, Math.max(4, Math.ceil(Math.sqrt(metricCount)))));
  const rows = Math.max(1, Math.ceil(metricCount / cols));
  const cellWidth = 1120 / cols, cellHeight = 112 / rows;
  const metrics = Array.from({ length: metricCount }, (_, index) => ({
    x: 40 + index % cols * cellWidth, y: 488 + Math.floor(index / cols) * cellHeight,
    width: cellWidth, height: cellHeight,
  }));
  return { width: 1200, height: 675, title, hero, metrics, footer: { x: 40, y: 620, width: 1120, height: 55 } };
}

export function drawVenueReport(canvas, report, { language = lang() } = {}) {
  const { title, period = {}, net, firstBlock, lastBlock, metrics = [], hero, paper, footer = {} } = report;
  const L = venueReportLayout(metrics.length);
  const locale = language === 'zh' ? 'zh-CN' : 'en-GB';
  const tr = key => DICT[language]?.[key] ?? DICT.en[key] ?? key;
  const empty = period.empty ?? report.eventCount === 0;
  canvas.width = L.width;
  canvas.height = L.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b1620';
  ctx.fillRect(0, 0, L.width, L.height);
  ctx.textBaseline = 'middle';

  function text(value, x, y, width, size, color = '#eef5f7', weight = 400, align = 'left') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(fitText(s => ctx.measureText(s).width, value, width), x, y);
  }

  const bounds = Number.isFinite(period.start) && Number.isFinite(period.end);
  const date = time => new Date(time).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const timeZone = report.timeZone ? ' · ' + report.timeZone : '';
  const periodText = typeof period === 'string' ? period : bounds ? date(period.start) + ' – ' + date(period.end) : '—';
  const blocks = firstBlock == null ? '—' : firstBlock.toLocaleString(locale) + '–' + (lastBlock ?? firstBlock).toLocaleString(locale);
  text(tr('venueReport'), L.title.x, 34, 490, 14, MUTED, 700);
  text(title, L.title.x, 76, 490, 34, undefined, 750);
  text(net ? tr((net.key ?? net) === 'testnet' ? 'netTest' : 'netMain') : '—', 1160, 32, 592, 16, MUTED, 600, 'right');
  text(tr('venuePeriod') + ' · ' + periodText + timeZone, 1160, 61, 592, 15, MUTED, 400, 'right');
  text(tr('block') + ' ' + blocks, 1160, 89, 592, 14, MUTED, 400, 'right');
  ctx.fillStyle = '#29404c';
  ctx.fillRect(40, 111, 1120, 1);
  const box = L.hero;
  if (!paper) {
    ctx.fillStyle = '#0e1d29';
    ctx.fillRect(box.x, box.y, box.width, box.height);
  }
  if (paper) {
    ctx.save();
    try { paper(ctx, L); } finally { ctx.restore(); }
  } else if (empty) {
    text(tr('venueEmpty'), box.x + box.width / 2, box.y + box.height / 2, box.width - 32, 23, MUTED, 600, 'center');
  } else if (hero) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.width, box.height);
    ctx.clip();
    try { hero(ctx, box); } finally { ctx.restore(); }
  }
  metrics.forEach(({ label, value, emptyValue = 0 }, index) => {
    const cell = L.metrics[index];
    const size = Math.min(cell.height * .45, 30);
    text(label, cell.x + 8, cell.y + cell.height * .25, cell.width - 16, Math.min(size * .65, 16), MUTED);
    text(empty ? emptyValue : value, cell.x + 8, cell.y + cell.height * .7, cell.width - 16, size, undefined, 650);
  });
  ctx.fillStyle = '#29404c';
  ctx.fillRect(L.footer.x, L.footer.y, L.footer.width, 1);
  text(footer.url ?? globalThis.location?.href ?? '', L.footer.x, 636, L.footer.width, 14, MUTED);
  text(footer.disclaimer ?? tr('rpDisclaimer'), L.footer.x, 658, L.footer.width, 13, MUTED);
}

/** 将场所卡片交给全局战报弹窗，由报告选择是否提供图片操作。 */
export function openVenueReport(report, { id, url } = {}) {
  const page = url ?? globalThis.location?.href;
  const filename = 'arc-night-' + (id && /^[a-z0-9-]+$/.test(id) ? id : 'venue') + '-report.png';
  const read = typeof report === 'function' ? report : () => report;
  const title = model => typeof model.title === 'function' ? model.title() : model.title || t('venueReport');
  const card = {
    title: () => title(read()),
    filename, previewOnly: read().previewOnly,
    draw(canvas) {
      const model = read();
      drawVenueReport(canvas, { ...model, title: title(model), footer: { url: page, ...model.footer } });
    },
  };
  bus.emit('report:card', card);
  return () => bus.emit('report:close-card', card);
}

export function openCoveredVenueReport(report, id, coverage) {
  const read = typeof report === 'function' ? report : () => report;
  const since = coverage.get(read().period?.start);
  return openVenueReport(since == null ? read : () => ({ ...read(), coverageSince: since }), { id });
}
