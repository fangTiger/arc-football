import { fmtInt } from '../../ui/format.js';
import { t } from '../../world/i18n-city.js';
import { formatSummaryAmount as formatAmount, formatAmountDetail, formatFxRate } from '../amount.js';
import { cameraFollow } from '../camera-follow.js';
import { node } from '../hud/nodes.js';
import { clockText, drawTrend, seatText, timeText } from './report.js';
import { PERIOD_MS, summarize } from './rules.js';

export const counterLabels = ['fxRecorded', 'fxTakerFunded', 'fxMakerFunded', 'fxSettled'];
const stepFields = ['recorded', 'takerFunded', 'makerFunded', 'settled'];
const quote = id => t('fxTrade', { id });
const missing = () => t('fxMissing');
const shortHash = hash => hash.slice(0, 6) + '…' + hash.slice(-4);
const field = (key, value) => ({ label: t(key), value });

function stepField(label, step) {
  return { label, value: missing(), content: step ? net => [
    node('span', '#' + fmtInt(step.block) + ' · '),
    { ...node(net?.tx ? 'a' : 'span', shortHash(step.tx)), ...(net?.tx && { href: net.tx + step.tx, external: true }) },
  ] : undefined };
}

function quoteField(hash) {
  return { ...field('fxQuote', missing()), content: hash ? () => [
    node('span', shortHash(hash)),
    { ...node('button', t('copy')), className: 'fx-copy', async onClick({ currentTarget: button }) {
      try {
        await navigator.clipboard.writeText(hash);
        button.textContent = t('copied');
      } catch {
        button.textContent = t('copyFail');
      }
    } },
  ] : undefined };
}

function paymentField(key, leg) {
  if (!leg) return field(key, missing());
  return field(key, formatAmountDetail(leg.amount, leg.raw) + ' ' + leg.symbol + '\n' +
    (leg.from ?? missing()) + ' → ' + (leg.to ?? missing()));
}

function tradeAction(state, action) {
  const trade = state.trades.get(action.tradeId);
  const detailTitle = quote(action.tradeId);
  const rate = trade?.rate ?? action.rate;
  const title = rate != null ? formatFxRate(rate) : t(counterLabels[(trade?.counter ?? 4) - 1]);
  const settled = trade?.status === 2 ? trade.steps.status :
    (trade?.settle && { block: trade.settle.block, tx: trade.settle.ref.tx });
  const takerLeg = trade?.paymentLegs?.taker ?? trade?.takerLeg;
  const makerLeg = trade?.paymentLegs?.maker;
  return {
    ...action, reason: undefined, detailTitle,
    label: [detailTitle, title, action.at && clockText(action.at)].filter(Boolean).join(' · '),
    fields: [
      quoteField(trade?.quoteId),
      ...(trade?.taker ? [field('fxTaker', trade.taker)] : []),
      ...(trade?.maker ? [{ ...field('fxMaker', seatText(trade.seat) + '\n' + trade.maker), address: trade.maker }] : []),
    ],
    sections: [
      { title: t('fxSteps'), fields: stepFields.map((step, index) =>
        stepField(t(counterLabels[index]), step === 'settled' ? settled : trade?.steps[step])) },
      { title: t('fxLegs'), fields: [
        paymentField('fxTakerPays', takerLeg), paymentField('fxMakerPays', makerLeg),
        field('fxRate', rate == null ? missing() : formatFxRate(rate)),
      ] },
      { title: t('fxResult'), fields: [
        { label: t('fxFees'), value: trade?.fees?.map((raw, i) => formatAmountDetail(null, raw) + ' ' + ([takerLeg, makerLeg][i]?.symbol ?? '—')).join(' / ') ?? missing() },
        field('fxStatus', trade?.status === 2 ? t('fxComplete') :
          trade?.status == null ? missing() : t('fxStatusValue', { n: trade.status })),
        field('fxDuration', trade?.seconds == null && action.seconds == null ? missing() : timeText(trade?.seconds ?? action.seconds)),
      ] },
    ],
    note: t('fxDisclaimer'),
  };
}

function trend(document, state, display) {
  const root = document.createElement('section');
  const canvas = document.createElement('canvas');
  canvas.className = 'fx-trend';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('fxTrend') + ' USDC/EURC');
  const choices = document.createElement('div');
  choices.className = 'fx-range';
  const buttons = ['fxHour', 'fxAll'].map((key, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t(key);
    button.onclick = () => { display.all = Boolean(index); draw(); };
    return button;
  });
  const draw = () => {
    const now = Date.now();
    const start = display.all ? Math.min(now - 60_000, state.settlements[0]?.at ?? now) - 60_000 : now - PERIOD_MS;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(Boolean(i) === Boolean(display.all))));
    drawTrend(canvas, state.settlements.filter(trade => trade.at >= start && trade.at <= now), start, now + 5000);
  };
  choices.append(...buttons);
  root.append(choices, canvas);
  draw();
  return root;
}

function seats(document, state, select, selectedSeats) {
  const root = document.createElement('section');
  root.className = 'fx-seats';
  const totals = summarize(state, { start: -Infinity, end: Infinity });
  const ranking = [...state.seats].map(([maker, seat]) => [
    { maker, seat }, totals.seats.find(row => row.maker === maker),
  ]);
  for (const [{ seat, maker }, data] of ranking) {
    const details = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = seatText(seat) + ' · ' + ((data?.share ?? 0) * 100).toFixed(1) + '%';
    const address = document.createElement('code');
    address.textContent = maker;
    details.open = selectedSeats.has(seat);
    details.ontoggle = () => details.open ? selectedSeats.add(seat) : selectedSeats.delete(seat);
    details.append(title, address);
    for (const action of (data?.trades ?? []).slice().reverse()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = quote(action.tradeId) + ' · ' + formatFxRate(action.rate);
      button.onclick = () => select(tradeAction(state, action));
      details.append(button);
    }
    root.append(details);
  }
  if (!ranking.length) root.textContent = t('venueEmpty');
  return root;
}

export function fxHud({ state, period, backfill }, runtime) {
  const summary = summarize(state, period);
  const metric = (label, value) => ({ label, value });
  const latest = state.settlements.slice(-5).reverse();
  const unsettled = [...state.trades.values()].filter(trade => !trade.settle)
    .slice(0, 8).flatMap(trade => {
      const step = Object.values(trade.steps).sort((a, b) => b.block - a.block || b.idx - a.idx)[0];
      return step ? [{ tradeId: trade.id, ref: { tx: step.tx, logIndex: step.idx }, block: step.block }] : [];
    });
  const backfillReason = backfill.incompleteReason ?? backfill.emptyReason;
  const reason = backfillReason && t('fxBackfill_' + backfillReason);
  const transfers = state.transfers.filter(action => !action.exchange).slice(-20).map(action => ({
    ...action, detailTitle: t('fxEurcTransfer'), reason: undefined,
    label: [clockText(action.at), t('fxEurcTransfer'), formatAmount(action.amount) + ' EURC'].join(' · '),
    fields: [field('fxEurcTransfer', formatAmountDetail(action.amount, action.amountRaw) + ' EURC')],
  }));
  return {
    title: t('venuePeriodTitle', { place: t('cityPlace_fx'), n: new Date(period.start).getHours() + 1 }),
    metrics: [
      metric(t('fxCount'), String(summary.count)), metric(t('fxVolume'), formatAmount(summary.usdc) + ' USDC'),
      metric('VWAP', formatFxRate(summary.vwap)), metric(t('fxHigh'), formatFxRate(summary.high)),
      metric(t('fxLow'), formatFxRate(summary.low)), metric(t('fxAverage'), timeText(summary.average)),
    ],
    countdown: { label: t('fxRemaining'), read: () => {
      const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    } },
    ticker: [...latest.map(action => quote(action.tradeId) + ' · ' + formatFxRate(action.rate)), ...transfers.slice(-3).reverse().map(action => action.label)],
    actions: [...[...state.settlements.slice(-60), ...unsettled].map(action => tradeAction(state, action)), ...transfers]
      .sort((a, b) => (b.at ?? 0) - (a.at ?? 0)),
    feedTitle: t('fxFeed'),
    feedNotice: backfill.incomplete || backfill.status === 'error' ? [t('fxIncomplete'), reason].filter(Boolean).join(' · ') :
      backfill.status === 'loading' ? t('fxLoading') : !state.trades.size ? reason : undefined,
    describeAction: action => action.kind === 'lantern' ? transfers.find(row => row.ref === action.ref) : tradeAction(state, action),
    follow: cameraFollow,
    tabs: [
      { label: t('fxTrend'), draw: document => trend(document, state, runtime) },
      { label: t('fxSeats'), draw: (document, select) => seats(document, state, select, runtime.selectedSeats ??= new Set()) },
    ],
    shiftReport: runtime.report && { label: t('fxRoll'), open: runtime.report },
  };
}
