import { CITY_WHALE_THRESHOLDS } from '../../config.js';
import { REGISTRY, ROLES } from '../../city/registry.js';
import { lang, t } from '../../world/i18n-city.js';
import { formatSummaryAmount as formatAmount, formatAmountDetail } from '../amount.js';
import { lighthouseFollow } from '../camera-follow.js';
import { summarizeWatch } from './report.js';
import { lookupAddress, renderHexChip, shortHex } from '../../ui/hex-chip.js';

const tierKeys = { blue: 'lhBlue', white: 'lhWhite', gold: 'lhGold' };
export const destination = place => t(place === 'sea' ? 'lhSea' : 'cityPlace_' + place);
export const watchNumber = start => new Date(start).getHours() + 1;
export const dollars = value => formatAmount(value) + ' USD';
const clock = at => new Date(at).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : 'en-GB', { hourCycle: 'h23' });

function pattern(document, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 54;
  const ctx = canvas.getContext('2d');
  const hue = seed % 360;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  ctx.fillStyle = `hsl(${hue} 38% 20%)`;
  ctx.fillRect(0, 0, 144, 54);
  for (let i = 0; i < 42; i++) {
    const x = random() * 144, y = random() * 54;
    ctx.fillStyle = `hsl(${(hue + i * 13) % 360} 49% 68% / ${.17 + random() * .6})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + random() * 12, 1 + random() * 4, -.45, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function atlas(document, whales, actions, select) {
  const root = document.createElement('section');
  root.className = 'lh-atlas';
  const grid = document.createElement('div');
  grid.className = 'lh-atlas-grid';
  const history = document.createElement('div');
  history.className = 'lh-atlas-history';
  if (!whales.size) root.textContent = t('venueEmpty');
  root.append(grid, history);
  for (const whale of whales.values()) {
    const button = document.createElement('button');
    const name = document.createElement('strong');
    const total = document.createElement('small');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    name.textContent = t('lhWhale', { n: whale.number });
    total.textContent = t('lhSeen', { n: whale.count }) + ' · ' + dollars(whale.amountUsd);
    button.append(pattern(document, whale.seed), name, total);
    button.onclick = () => {
      grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      const title = document.createElement('h3');
      title.textContent = name.textContent + ' · ';
      title.append(renderHexChip(document, whale.address, { lookup: true, openLookup: lookupAddress }));
      history.replaceChildren(title);
      for (const action of actions.filter(action => action.from === whale.address || action.to === whale.address)) {
        const row = document.createElement('button');
        row.type = 'button';
        row.textContent = action.label;
        row.onclick = () => select(action);
        history.append(row);
      }
    };
    grid.append(button);
  }
  return root;
}

function flows(document, actions, role, select) {
  const root = document.createElement('section');
  root.className = 'lh-flows';
  root.textContent = t(actions.length ? 'lhLoading' : 'venueEmpty');
  let chart, closed = false;
  if (actions.length) import('./flows.js').then(({ drawFlows }) => {
    if (!closed) chart = drawFlows(root, actions, { role, select, destination, dollars });
  }).catch(() => { if (!closed) root.textContent = t('lhGraphError'); });
  return { root, dispose() { closed = true; chart?.dispose(); } };
}

export function lighthouseHud({ state, period }, { net, report }) {
  const contracts = REGISTRY[net.key]?.contracts;
  const role = address => {
    const item = ROLES[net.key]?.[address] ?? contracts?.[address];
    return item?.name ?? (item?.role === 'fx' ? 'FxEscrow' : item?.symbol);
  };
  const addressLabel = address => role(address) ?? shortHex(address);
  const { watch, totals, whales } = state;

  function describeAction(action) {
    const { from, to, landing, tier, symbol, amount, amountUsd, estimated, members } = action;
    const where = destination(landing.place), tierName = t(tierKeys[tier]);
    const amountText = formatAmount(amount) + ' ' + symbol;
    const title = t(members ? 'lhPod' : 'lhDetail', { n: members?.length });
    const pair = addressLabel(from) + ' → ' + addressLabel(to);
    const actors = [{ label: t('lhFrom'), address: from }, { label: t('lhTo'), address: to }]
      .map(field => ({ ...field, value: [field.address, role(field.address),
        whales.has(field.address) ? t('lhWhale', { n: whales.get(field.address).number }) : null].filter(Boolean).join('\n') }));
    const reason = landing.place === 'sea' ? t('lhSeaReason')
      : landing.place === 'mint' ? t('lhMintReason')
        : t(landing.reason.startsWith('收款方') ? 'lhReceiver' : 'lhSender', { name: landing.reason.split(' ').at(-1).replace(/^.*为/, '') });
    return {
      ...action, detailTitle: title, label: [clock(action.at), tierName, amountText, pair, where].join(' · '),
      columns: [
        { tag: 'time', value: clock(action.at) },
        { tag: 'span', value: tierName, className: 'lh-tier lh-' + tier },
        { tag: 'strong', value: members ? title : amountText },
        { tag: 'small', value: where },
        { tag: 'small', value: pair, className: 'lh-pair' },
      ],
      fields: [
        { label: t('lhTier'), value: tierName + ' · ≥ ' + dollars(CITY_WHALE_THRESHOLDS[tier]) },
        { label: t('lhAmount'), value: formatAmountDetail(amount, action.amountRaw) + ' ' + symbol },
        ...(symbol === 'EURC' ? [{ label: t('lhEquivalent'), value: dollars(amountUsd) + ' · ' + t(estimated ? 'lhEstimated' : 'lhQuoted') }] : []),
        ...actors,
        { label: t('lhDestination'), value: where },
      ],
      reason: members ? reason + ' · ' + t('lhPodReason') : reason,
      transactionLabel: action.ref.tx,
      related: members && (() => ({ label: title, entries: members.map(member => {
        const detail = describeAction({ ...member, member: true });
        return { action: detail, label: detail.label };
      }) })),
    };
  }

  const actions = state.recentActions.slice().reverse().map(describeAction);
  const { topThree, destinations } = summarizeWatch(watch);
  const most = Object.entries(destinations).sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    title: t('venuePeriodTitle', { place: t('cityPlace_lighthouse'), n: watchNumber(period.start) }),
    feedTitle: t('lhFeed'), quietEmpty: true, feedNotice: t('lhLogThreshold'), actions, describeAction,
    metrics: [
      ...Object.entries(tierKeys).map(([tier, key]) => ({ label: t(key), value: totals[tier] })),
      { label: t('lhTotal'), value: dollars(totals.amountUsd) },
      { label: t('lhMax'), value: topThree.length ? dollars(topThree[0].amountUsd) : '—' },
      { label: t('lhMost'), value: most ? destination(most) : '—' },
    ],
    countdown: { label: t('lhRemaining'), read() {
      const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    } },
    follow: { ...lighthouseFollow, label: t('lhFollow') },
    tabs: [
      { label: t('lhAtlas'), draw: (doc, select) => atlas(doc, whales, actions, select) },
      { label: t('lhFlow'), draw: (doc, select) => flows(doc, actions, role, select) },
    ],
    shiftReport: report && { ...report, label: t('lhReport', { n: watchNumber(report.start) }) },
  };
}
