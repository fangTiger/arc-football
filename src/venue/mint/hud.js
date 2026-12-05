import '../../world/i18n-city-mint.js';
import { lang, t } from '../../world/i18n-city.js';
import { MINT_SYMBOLS, MINT_SHIFT_MS } from './config.js';

const pref = 'arc-mint-camera-follow';
let follow;
export const cameraFollow = {
  get() {
    if (follow !== undefined) return follow;
    try { return follow = localStorage.getItem(pref) !== '0'; } catch { return follow = true; }
  },
  set(on) {
    follow = on;
    try { localStorage.setItem(pref, on ? '1' : '0'); } catch { /* 浏览器禁用存储时沿用本页偏好 */ }
  },
};
export const shiftNumber = start => Math.floor((start - new Date(start).setHours(0, 0, 0, 0)) / MINT_SHIFT_MS) + 1;
const locale = () => lang() === 'zh' ? 'zh-CN' : 'en-GB';
const amount = value => value.toLocaleString(locale(), { maximumFractionDigits: 6 });
const signed = value => (value > 0 ? '+' : '') + amount(value);
const clock = value => new Date(value).toLocaleTimeString(locale(), { hourCycle: 'h23' });
const type = action => t(action.type === 'press' ? 'mintPress' : 'mintFurnace');
const change = action => (action.type === 'press' ? '+' : '−') + amount(action.amount) + ' ' + action.symbol;

function curveCanvas(document, curve, title) {
  const canvas = document.createElement('canvas');
  canvas.className = 'mint-curve';
  canvas.width = 640;
  canvas.height = 430;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', title);
  const ctx = canvas.getContext('2d');
  const lo = Math.min(0, ...curve.flatMap(point => [point.USDC, point.EURC]));
  const hi = Math.max(1, ...curve.flatMap(point => [point.USDC, point.EURC]));
  const start = curve[0]?.at ?? 0, end = curve.at(-1)?.at ?? start;
  const y = value => 310 - (value - lo) / (hi - lo) * 260;
  ctx.font = '21px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  for (const value of [...new Set([hi, 0, lo])]) {
    ctx.fillStyle = '#415158';
    ctx.fillRect(152, y(value), 472, 1);
    ctx.fillStyle = '#c2c9c8';
    ctx.fillText(new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(value), 12, y(value), 130);
  }
  MINT_SYMBOLS.forEach((symbol, index) => {
    const color = index ? '#eabc74' : '#8ad9e7';
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.fillText(symbol, 152 + index * 142, 405);
    ctx.lineWidth = 4;
    ctx.beginPath();
    let previous;
    curve.forEach(point => {
      const x = 152 + (end === start ? 1 : (point.at - start) / (end - start)) * 470;
      if (previous !== undefined) ctx.lineTo(x, previous);
      else ctx.moveTo(152, y(0));
      ctx.lineTo(x, y(point[symbol]));
      previous = y(point[symbol]);
    });
    ctx.stroke();
  });
  ctx.fillStyle = '#c2c9c8';
  if (curve.length) {
    ctx.fillText(clock(start), 152, 354);
    if (end !== start) { ctx.textAlign = 'right'; ctx.fillText(clock(end), 623, 354); }
  } else ctx.fillText(t('venueEmpty'), 152, 165, 470);
  return canvas;
}

export function mintHud({ state, period }, { reasonFor, roles, request, report, merged }) {
  function describeAction(action) {
    const { reason, evidence } = reasonFor(action);
    const pressing = action.type === 'press';
    const who = pressing ? action.to : action.from;
    const cause = t('mintReason-' + reason);
    const delta = change(action);
    const combined = action.mergeGroup ?? merged(action);
    const formula = lang() === 'en' ? action.reason.replace(' 米', ' m') : action.reason;
    return {
      ...action,
      detailTitle: t(pressing ? 'mintPressDetail' : 'mintBurnDetail'),
      label: [clock(action.at), type(action), delta, cause].join(' · '),
      columns: [
        { tag: 'time', value: clock(action.at) },
        { tag: 'span', value: type(action), className: pressing ? 'mint-in' : 'mint-out' },
        { tag: 'strong', value: delta },
        { tag: 'small', value: cause, className: 'mint-reason mint-reason-' + reason },
      ],
      fields: [
        { label: t('mintKind'), value: type(action) },
        { label: t('mintAmount'), value: amount(action.amount) },
        { label: t('mintToken'), value: action.symbol },
        { label: t(pressing ? 'mintRecipient' : 'mintSender'), value: who },
        ...(pressing ? [{ label: t('mintMinter'), address: action.minter,
          value: action.minterNumber ? t('mintUnknown', { n: action.minterNumber }) : action.minterLabel }] : []),
        { label: t('mintCause'), value: cause },
        { label: t('mintCheck'), value: t(action.crossChecked ? 'mintChecked' : 'mintUnchecked') },
      ],
      reason: formula,
      related: combined && (() => ({
        label: t('mintMerged', { n: combined.length }),
        entries: combined.map((entry, index) => ({
          action: { ...entry, mergeGroup: combined },
          label: [index + 1, clock(entry.at), type(entry), change(entry)].join(' · '),
        })),
      })),
      evidence: evidence.map(({ address, logIndex, role }) => (roles[address]?.name ?? role) + ' · ' + t('mintLog', { n: logIndex })),
      transactionLabel: action.ref.tx,
    };
  }

  const actions = state.recentActions.slice().reverse().map(describeAction);
  const totals = (source, key, format) => MINT_SYMBOLS.map(symbol => `${format(source[symbol][key])} ${symbol}`).join(' / ');
  const shift = state.shift.totals;
  const chartTitle = t('mintChart');
  return {
    title: t('cityPlace_mint') + ' · ' + t('mintShift', { n: shiftNumber(period.start) }),
    actions, describeAction, onSelect: action => request(action, { urgent: true }),
    metrics: [
      { label: t('mintMinted'), value: totals(shift, 'minted', amount) },
      { label: t('mintBurned'), value: totals(shift, 'burned', amount) },
      { label: t('mintNet'), value: totals(shift, 'net', signed) },
      { label: t('mintPageNet'), value: totals(state.totals, 'net', signed) },
    ],
    countdown: { label: t('mintRemaining'), read() {
      const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    } },
    ticker: actions.filter(action => action.amount >= 50_000).slice(0, 5).map(action => action.label),
    chartTitle, drawChart: document => curveCanvas(document, state.curve, chartTitle),
    follow: { ...cameraFollow, label: t('mintFollow') },
    shiftReport: report && { ...report, label: t('mintReportLink', { n: shiftNumber(report.start) }) },
  };
}
