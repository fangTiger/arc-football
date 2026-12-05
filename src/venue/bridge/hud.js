import { t } from '../../world/i18n-city.js';
import { cameraFollow } from '../camera-follow.js';
import { describeFeedList } from '../hud/feed-list.js';
import { renderNode } from '../hud/nodes.js';
import { chainName, clock, compact, drawRoutes, money, percent, periodNumber, routeName } from './routes.js';

import { SAME_CHAIN } from './traffic.js';
import { formatAmountDetail } from '../amount.js';

const detailMoney = (value, raw) => value == null ? '—' : formatAmountDetail(value, raw) + ' USDC';
const directionLabel = action => t(action.direction === 'in' ? 'bridgeIn' : 'bridgeOut');
const vehicleLabel = action => t('bridge-' + action.vehicle);

export function describeBridgeAction(action) {
  const inbound = action.direction === 'in';
  const arrow = inbound ? '↙' : '↗';
  const address = (label, actor, arcSide) => ({
    label: t(label),
    value: actor?.nonEvm ? actor.address.slice(0, 12) + '…' + actor.address.slice(-8) : actor?.address,
    address: !!actor && !actor.nonEvm && arcSide ? actor.address : false,
  });
  const fields = [
    ['bridgeDirection', directionLabel(action)],
    ['bridgeProtocol', t('bridge-' + action.protocol) + ' · ' + vehicleLabel(action) +
      (action.undefinedFinality ? ' · ' + t('bridgeNoFinality') : '')],
    [inbound ? 'bridgeFrom' : 'bridgeTo', chainName(action.domain)],
    ['bridgeAmount', detailMoney(action.amount, action.amountRaw)],
    ['bridgeFee', detailMoney(action.fee, action.feeRaw)],
  ].map(([key, value]) => ({ label: t(key), value }));
  fields.push(address('bridgeSender', action.sender, !inbound || action.domain === SAME_CHAIN), address('bridgeRecipient', action.recipient, inbound || action.domain === SAME_CHAIN), {
    label: t('bridgeSupply'),
    value: action.supplyRef ? t(inbound ? 'bridgeMint' : 'bridgeBurn') + ' · #' + action.supplyRef.logIndex : '—',
  });
  return {
    ...action, reason: undefined,
    detailTitle: t('bridgeDetail'), note: t('bridgeNote'), transactionLabel: action.ref.tx,
    label: [clock(action.at), arrow + ' ' + chainName(action.domain), vehicleLabel(action), money(action.amount)].join(' · '),
    columns: [
      { tag: 'time', value: clock(action.at) },
      { tag: 'span', value: arrow, className: inbound ? 'bridge-in' : 'bridge-out' },
      { tag: 'span', value: chainName(action.domain) },
      { tag: 'small', value: vehicleLabel(action) },
      { tag: 'strong', value: compact(action.amount) },
    ],
    fields,
  };
}

function routeChart(document, state, runtime, select) {
  const root = document.createElement('section');
  root.className = 'bridge-routes';
  const graph = document.createElement('canvas');
  graph.width = 960; graph.height = 540;
  graph.setAttribute('role', 'img');
  graph.setAttribute('aria-label', t('bridgeRoutes'));
  const filters = document.createElement('div');
  filters.className = 'bridge-route-filters';
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', t('bridgePickRoute'));
  const list = document.createElement('div');
  const bounds = { width: graph.width, height: graph.height };
  const rows = [{ domain: undefined }, ...state.routes];
  const buttons = rows.map(({ domain, trips }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = domain === undefined ? t('bridgeWholePage') : chainName(domain) + ' · ' + trips;
    button.onclick = () => { runtime.selected = domain; paint(); };
    filters.append(button);
    return button;
  });
  let nodes;
  function paint() {
    const domain = runtime.selected;
    nodes = drawRoutes(graph.getContext('2d'), bounds, state.routes, domain);
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(rows[index].domain === domain)));
    const source = domain === undefined ? [...state.byChain.values()].flat() : state.byChain.get(domain) ?? [];
    const actions = source.slice().sort((a, b) => b.at - a.at || b.block - a.block || b.ref.logIndex - a.ref.logIndex);
    list.replaceChildren(renderNode(document, describeFeedList(actions.map(describeBridgeAction), select)));
  }
  graph.onclick = event => {
    const rect = graph.getBoundingClientRect();
    const x = (event.clientX - rect.left) * 640 / rect.width;
    const y = (event.clientY - rect.top) * 360 / rect.height;
    const hit = nodes.find(node => {
      const label = node.label;
      return (x >= label.x && x <= label.x + label.width && y >= label.y && y <= label.y + label.height) ||
        Math.hypot(x - node.x, y - node.y) < 11;
    });
    if (hit) { runtime.selected = hit.row.domain; paint(); }
  };
  paint();
  root.append(graph, filters, list);
  return root;
}

export function bridgeHud({ state, period }, runtime) {
  const actions = state.recentActions.slice().reverse().map(describeBridgeAction);
  const { totals } = state;
  const metrics = [
    ['bridgeInTotal', money(totals.in)],
    ['bridgeOutTotal', money(totals.out)],
    ['bridgeNet', (totals.net > 0 ? '+' : '') + money(totals.net)],
    ['bridgeTrips', totals.trips],
    ['bridgeFast', percent(totals.fastShare)],
    ['bridgeBusy', totals.busiestLane ? routeName(totals.busiestLane) + ' · ' + totals.busiestLane.trips : '—'],
  ].map(([key, value]) => ({ label: t(key), value }));
  return {
    title: t('cityPlace_bridge') + ' · ' + t('bridgePeriod', { n: periodNumber(period.start) }),
    actions, describeAction: describeBridgeAction, metrics,
    countdown: { label: t('bridgeRemaining'), read() {
      const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    } },
    ticker: actions.filter(action => action.amount >= 1e6).slice(0, 5).map(action => action.label),
    chartTitle: t('bridgeRoutes'),
    drawChart: (document, select) => routeChart(document, state, runtime, select),
    follow: { ...cameraFollow, label: t('bridgeFollow') },
    shiftReport: runtime.report && { ...runtime.report, label: t('bridgeReportLink', { n: periodNumber(runtime.report.start) }) },
  };
}
