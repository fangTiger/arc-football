import { addressPlace } from '../../city/footprint.js';
import { lang, t } from '../../i18n.js';
import { formatSummaryAmount } from '../../venue/amount.js';
import { describeDetailCard } from '../../venue/hud/detail-card.js';
import { renderNode } from '../../venue/hud/nodes.js';
import { broadcastText } from '../broadcast-text.js';
import { name } from '../readouts.js';

const eventTypes = {
  'usdc.transfer': 'Transfer', 'eurc.transfer': 'Transfer', whale: 'Whale', mint: 'Mint',
  burn: 'Burn', bridge: 'Bridge', 'fx.settle': 'Trade', x402: 'Payment',
  vault: 'Vault', 'record.volume': 'Volume',
};

export const chaseAge = eventAt => t('chaseAge', { n: Math.max(0, Math.floor((Date.now() - eventAt) / 1000)) });

export function chaseStory(entry, net) {
  const { amount, payload, kind, place, sample } = entry;
  const language = lang();
  const line = broadcastText(entry, language, true, false);
  const value = !sample && Number.isFinite(amount)
    ? formatSummaryAmount(payload?.amount ?? amount, language) + ' ' + (payload?.symbol ?? 'USDC') : '';
  const description = kind === 'fx.settle' && value ? line + ' · ' + value : line;
  const from = payload?.from, to = payload?.to;
  const origin = from && addressPlace(from.toLowerCase(), net);
  const destination = to && addressPlace(to.toLowerCase(), net);
  // 体育场是未知钱包的地图归档位置，不代表资金真的经过体育场。
  const flow = origin && destination && origin !== 'stadium' && destination !== 'stadium' && origin !== destination
    ? t('chaseFlow', { from: name(origin), to: name(destination) }) : '';
  const type = eventTypes[kind] ? t('chaseType' + eventTypes[kind]) : line;
  return { label: name(place), line: description, type, value, flow, from, to };
}

export function renderChaseDetail(entry, net, close) {
  const { label, line, value, flow, from, to } = chaseStory(entry, net);
  return renderNode(document, describeDetailCard({
    detailTitle: t('chaseDetails'),
    ref: { tx: entry.hash },
    block: entry.block,
    note: flow || undefined,
    fields: [
      { label: t('chasePlace'), value: label },
      { label: t('chaseEvent'), value: line },
      ...(value ? [{ label: t('chaseAmount'), value }] : []),
      ...(from ? [{ label: t('chaseFrom'), value: from, address: from }] : []),
      ...(to ? [{ label: t('chaseTo'), value: to, address: to }] : []),
    ],
  }, { net, close, anatomy: false }));
}
