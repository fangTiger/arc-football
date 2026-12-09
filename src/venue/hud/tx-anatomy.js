import { decodeReceipt, summarize } from '../../chain/anatomy.js';
import { getReceipt } from '../../chain/receipt.js';
import { RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { ZERO } from '../../config.js';
import { shortAddress } from '../log-fields.js';
import { copyValue, node, renderNode, txLink } from './nodes.js';
// 场所名（cityPlace_*）随交易解剖一起按需加载，不进首包。
import '../../world/i18n-city-common.js';
import './tx-anatomy-copy.js';

const amount = text => ({ ...node('span', text), className: 'tx-anatomy-number' });
const address = value => ({ ...node('code', shortAddress(value)), title: value });
const text = value => node('span', value);

function template(t, key, values) {
  return t(key).split(/(\{\w+\})/g).filter(Boolean).map(part => values[part.slice(1, -1)] ?? text(part));
}

function renderStep(step, t) {
  const { kind, token, domain, count } = step;
  const money = amount([step.amount, token].filter(Boolean).join(' '));
  const args = { amount: money, count: amount(count), address: address(step.address) };
  const name = key => text(t(key));
  const parts = [];
  switch (kind) {
    case 'unknown':
    case 'unknownTransfer':
    case 'transfer':
    case 'mint':
    case 'burn':
      parts.push(...template(t, 'txAnatomy_' + kind, args));
      break;
    case 'bridgeIn':
    case 'bridgeOut':
    case 'bridgeEvent':
      parts.push(name('txAnatomy_' + kind));
      if (domain) parts.push(...template(t, 'txAnatomy_' + kind + 'Domain', { domain: text(domain) }));
      if (step.amount != null) parts.push(text(' · '), money);
      if (kind === 'bridgeEvent') parts.push(text(' · ' + step.event));
      break;
    case 'fx':
      parts.push(...template(t, 'txAnatomy_fx_' + step.event, { id: amount(step.tradeId) }));
      break;
    case 'swap':
      parts.push(name('txAnatomy_swap'), text(' '), step.label ? text(step.label) : address(step.pool));
      if (step.sent && step.received) {
        parts.push(text(' · '), amount(step.sent.amount + ' ' + step.sent.token), text(' → '),
          amount(step.received.amount + ' ' + step.received.token));
      }
      if (step.price != null) {
        const price = step.price.toLocaleString('en-US', { maximumSignificantDigits: 6 });
        parts.push(text(' · '), name('txAnatomy_swap_' + step.direction), text(' · '), amount(price + ' ' + step.unit));
      }
      break;
    case 'agentRegistration':
    case 'agentMetadata':
    case 'agentFeedback':
    case 'agentValidation':
      parts.push(name('txAnatomy_' + kind));
      if (step.agentId != null) parts.push(text(' '), amount('#' + step.agentId));
      break;
    case 'lendingSupply':
    case 'lendingWithdraw':
    case 'lendingBorrow':
    case 'lendingRepay':
    case 'lendingSupplyCollateral':
    case 'lendingWithdrawCollateral':
    case 'lendingLiquidate':
    case 'lendingAccrueInterest':
      parts.push(name('txAnatomy_' + kind), text(' · '), money);
      if (!token) parts.push(text(' · '), address(step.tokenAddress ?? step.market));
      break;
    case 'poolListing':
      parts.push(name('txAnatomy_' + kind), text(' · '),
        ...step.pair.flatMap(({ symbol, address: id }, i) => [
          ...(i ? [text(' / ')] : []), symbol ? text(symbol) : address(id),
        ]));
      break;
    case 'liquidityAdd':
    case 'liquidityRemove':
      parts.push(name('txAnatomy_' + kind), text(' · ' + step.version.toUpperCase() + ' · '), address(step.pool));
      break;
    case 'approval':
      parts.push(name('txAnatomy_approval'), text(' '), money);
      if (!token) parts.push(text(' · '), address(step.tokenAddress));
      break;
    case 'userOp':
      parts.push(name('txAnatomy_userOp'), text(' · '), name(step.success ? 'txAnatomySuccess' : 'txAnatomyFailed'),
        text(' · '), name(step.sponsored ? 'txAnatomySponsored' : 'txAnatomySelfPaid'));
      if (step.sponsored) parts.push(text(' '), address(step.paymaster));
      break;
    case 'post':
      parts.push(name('txAnatomy_post_' + step.event));
      if (step.amount != null) parts.push(text(' · '), money);
      break;
    default:
      parts.push(name('txAnatomy_' + kind));
  }
  const parties = [step.from, step.to].filter(value => value && value !== ZERO);
  if (parties.length) parts.push(text(' · '), address(parties[0]));
  if (parties.length > 1) parts.push(text(' → '), address(parties[1]));
  return node('li', null, parts);
}

function renderSummary(decoded, t, goToPlace) {
  const { logCount, venues, fee, status } = summarize(decoded);
  const route = venues.flatMap((id, index) => {
    const label = t('cityPlace_' + id);
    const place = goToPlace ? { ...node('button', label), onClick: () => goToPlace(id) } : text(label);
    return index ? [text(' → '), place] : [place];
  });
  return node('p', null, [
    ...template(t, 'txAnatomyCount', { count: amount(logCount) }),
    ...(route.length ? [text(' · ' + t('txAnatomyVia') + ' '), ...route] : []),
    text(' · '), ...template(t, 'txAnatomyFee', { fee: amount(fee) }), text(' · '),
    text(t(status ? 'txAnatomySuccess' : 'txAnatomyFailed')),
  ]);
}

export function createTxAnatomy({ net, hash, t, goToPlace, read = getReceipt, venue = false }) {
  let pending, decoded, error;
  const waiting = new WeakSet();
  const rendered = new WeakMap();
  const message = key => t((venue ? 'venueTx' : 'txAnatomy') + key);

  const transaction = txLink(net, hash);
  const reference = transaction ? [node('p', null, [transaction, text(' '), copyValue(hash, t)])] : [];

  function content() {
    if (decoded) return [
      ...reference,
      renderSummary(decoded, t, goToPlace),
      ...(decoded.steps.length ? [node('ol', null, decoded.steps.map(step => renderStep(step, t)))] : []),
      ...(decoded.hidden ? [node('p', null, template(t, 'txAnatomyHidden', { count: amount(decoded.hidden) }))] : []),
    ];
    if (!error) return [...reference, node('p', message('Loading'))];
    return [...reference, node('p', message(error.code === RPC_RESPONSE_LIMIT ? 'TooLarge' : 'Error')),
      ...(venue ? [{ ...node('button', message('Retry')), onClick: retry }] : [])];
  }

  function retry({ currentTarget }) {
    error = null;
    show(currentTarget.parentNode.parentNode);
  }

  function show(element, initial) {
    if (!rendered.has(element)) rendered.set(element, initial);
    const settled = decoded ?? error;
    if (waiting.has(element) || (settled && rendered.get(element) === settled)) return;
    const body = element.children[1];
    const paint = () => {
      body.replaceChildren(...content().map(child => renderNode(element.ownerDocument ?? globalThis.document, child)));
      rendered.set(element, decoded ?? error);
    };
    if (settled) {
      paint();
      return;
    }
    if (!pending) {
      pending = read(net, hash)
        .then(receipt => { decoded = decodeReceipt(receipt, net); })
        .catch(reason => { error = reason; })
        .finally(() => { pending = null; });
    }
    waiting.add(element);
    paint();
    void pending.then(() => {
      waiting.delete(element);
      paint();
    });
  }

  function describe() {
    // 记录生成节点时的数据，避免重绘后的 toggle 重建按钮或漏掉刚返回的收据。
    const initial = decoded ?? error;
    return { ...node('details', null, [
      node('summary', message('Title')),
      { ...node('div', null, decoded || error || pending ? content() : []), live: 'polite' },
    ]), className: 'tx-anatomy', onToggle: element => { if (element.open) show(element, initial); } };
  }

  return { describe, show };
}
