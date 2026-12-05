import { createPassMap } from '../../graph/pass-map.js';
import { t } from '../../world/i18n-city.js';

export function drawFlows(root, actions, { role, select, destination, dollars }) {
  const nodes = new Map(), edges = new Map();
  const node = (id, action, place) => {
    if (!nodes.has(id)) nodes.set(id, {
      id, action, address: place ? null : id, name: place ? destination(place) : role(id),
      sent: { count: 0, amount: 0 }, received: { count: 0, amount: 0 },
    });
    return nodes.get(id);
  };
  function connect(source, target, action) {
    if (source.id === target.id) return;
    const id = source.id + ':' + target.id;
    if (!edges.has(id)) edges.set(id, { source: source.id, target: target.id, amount: 0, count: 0, action });
    const edge = edges.get(id);
    edge.count++;
    edge.amount += action.amountUsd;
    source.sent.count++;
    source.sent.amount += action.amountUsd;
    target.received.count++;
    target.received.amount += action.amountUsd;
  }

  for (const action of actions) {
    const { from, to, landing } = action;
    const source = node(from, action), target = node(to, action), place = node('place:' + landing.place, action, landing.place);
    connect(source, target, action);
    connect(target, place, action);
  }
  const hint = root.ownerDocument.createElement('p');
  hint.textContent = t('lhFlowHelp');
  root.replaceChildren(hint);
  const chart = createPassMap(root, {
    onNode: item => select(item.action),
    onEdge: edge => select(edge.action),
    presentation: {
      title: t('lhFlow'), maxZoom: 2.1,
      edgeWidth: edge => 1 + Math.min(4, Math.log10(1 + edge.amount) * .45),
      label: item => item.name ?? '',
      node: item => [item.address, item.name].filter(Boolean).join(' · '),
      edge: edge => t('lhSeen', { n: edge.count }) + ' · ' + dollars(edge.amount),
    },
  });
  chart.setGraph({ nodes: [...nodes.values()], edges: [...edges.values()] });
  return chart;
}
