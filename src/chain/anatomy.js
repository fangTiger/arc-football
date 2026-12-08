import { BRIDGE, CCTP_DOMAINS, REGISTRY } from '../city/registry.js';
import { classify } from '../city/classify.js';
import { TRANSFER_TOPIC, USDC_NATIVE_LOG, ZERO } from '../config.js';
import { isAgentCompanion, isAgentRegistry, parseAgent } from '../venue/agents/filters.js';
import { knownMarket, LENDING_CONTRACT, parseLending } from '../venue/lending/filters.js';
import { TOKENS } from '../venue/venue-tokens.js';
import { address, topicAddress, words } from '../venue/log-fields.js';
import { parseApartment } from '../venue/apartments/rules.js';
import { matchesSwap } from '../venue/bazaar/filters.js';
import { receiptLiquidity, receiptPair } from '../venue/bazaar/pairs.js';
import { describeSwap, parseSwap } from '../venue/bazaar/swap.js';
import { parseInitialize } from '../venue/exchange/filters.js';
import { decodeLiquidity } from '../venue/dock/filters.js';
import { BURN, CIRBTC, GOLD_PAIR, GOLD_POOLS, MINT } from '../venue/gold/filters.js';
import { parseGold } from '../venue/gold/rules.js';
import { parseApproval } from '../venue/keys/approval.js';
import { APPROVAL, PERMIT2, PERMIT2_APPROVAL } from '../venue/keys/filters.js';
import { POST_CONTRACTS } from '../venue/post/filters.js';
import { parseIntent, parsePost } from '../venue/post/rules.js';
import { receiptFee } from './receipt.js';

const LIMIT = 40;
const clock = { now: 0 };

function tokenAt(registry, emitter) {
  const token = registry?.contracts[emitter];
  if (token?.symbol) return token;
  // 已登记的网络使用各自的 USDC、EURC 地址。
  const shared = TOKENS[emitter];
  return shared?.role ? undefined : shared;
}

function formatAmount(raw, decimals = 0) {
  if (!decimals) return raw.toString();
  const digits = raw.toString().padStart(decimals + 1, '0');
  const fraction = digits.slice(-decimals).replace(/0+$/, '');
  return digits.slice(0, -decimals) + (fraction ? '.' + fraction : '');
}

const issuanceVenue = token => token.symbol === 'cirBTC' ? 'gold' : token.role ? 'mint' : null;

function tokenStep(log, token, name) {
  const [signature, first, second] = log.topics;
  const raw = words(log.data, 1)?.[0];
  if (raw == null) return null;
  const from = topicAddress(first), to = topicAddress(second);
  if (signature === TRANSFER_TOPIC && log.topics.length === 3 && from && to) {
    if (!token) return { kind: 'unknownTransfer', amount: raw.toString(), from, to };
    const kind = from === ZERO ? 'mint' : to === ZERO ? 'burn' : 'transfer';
    return {
      kind, token: token.symbol, amount: formatAmount(raw, token.decimals), from, to,
      venue: kind === 'transfer' ? (token.role === 'usdc' ? 'stadium' : null) : issuanceVenue(token),
    };
  }
  if (!token) return null;
  if ((name === 'Mint' || signature === MINT) && log.topics.length === 3 && from && to) {
    return { kind: 'mint', token: token.symbol, amount: formatAmount(raw, token.decimals), from: ZERO, to,
      minter: from, venue: issuanceVenue(token) };
  }
  if ((name === 'Burn' || signature === BURN) && log.topics.length === 2 && from) {
    return { kind: 'burn', token: token.symbol, amount: formatAmount(raw, token.decimals), from, to: ZERO,
      venue: issuanceVenue(token) };
  }
  return null;
}

function bridgeStep(log, registry, name) {
  const event = classify(log, registry);
  if (!event) return null;
  const { payload: p } = event;
  const inbound = name === 'MessageReceived' || p.direction === 'in';
  const kind = inbound ? 'bridgeIn' : name === 'Deposited' || name === 'BatchProcessed' ? 'bridgeEvent' : 'bridgeOut';
  let domain = p.domain;
  if (name === 'MessageSent') {
    // CCTP V2 的动态消息头依次为版本、来源域和目的域，每项四字节。
    const header = log.data.slice(130, 154);
    if (header.startsWith('00000001')) domain = parseInt(header.slice(16), 16);
  }
  const amount = p.usdc ? p.amountRaw ?? p.value : null;
  return { kind, venue: 'bridge', event: name, domain: CCTP_DOMAINS[domain],
    from: name === 'MessageReceived' ? undefined : p.sender?.address ?? p.depositor,
    to: p.recipient?.address,
    ...(amount != null && { amount: formatAmount(amount, 6), token: 'USDC' }) };
}

function decodeStep(log, receipt, registry, rawLogs) {
  const [topic] = log.topics;
  const emitter = log.address;
  if (isAgentRegistry(emitter)) {
    if (isAgentCompanion(topic)) return { kind: 'skip' };
    const agent = parseAgent(log, clock);
    return agent ? { kind: agent.kind, agentId: agent.agentId, venue: 'agents' } : null;
  }
  if (emitter === LENDING_CONTRACT) {
    const event = parseLending(log, clock);
    if (!event) return null;
    const params = knownMarket(event.market);
    // 未登记的市场仅在同笔转账能唯一对应这笔操作时推断代币。
    const inflow = ['lendingSupply', 'lendingRepay', 'lendingSupplyCollateral'].includes(event.kind);
    const outgoing = ['lendingWithdraw', 'lendingBorrow', 'lendingWithdrawCollateral', 'lendingLiquidate'].includes(event.kind);
    const candidates = new Set((inflow || outgoing ? receipt.logs : []).filter(entry => entry.topics[0] === TRANSFER_TOPIC &&
      entry.topics.length === 3 && topicAddress(entry.topics[inflow ? 2 : 1]) === emitter &&
      words(entry.data, 1)?.[0] === event.raw).map(entry => entry.address));
    const tokenAddress = (event.collateral ? params?.collateralToken : params?.loanToken) ??
      (candidates.size === 1 ? [...candidates][0] : undefined);
    const token = TOKENS[tokenAddress];
    return { kind: event.kind, venue: 'lending', market: event.market, tokenAddress,
      token: token?.symbol, amount: formatAmount(event.raw, token?.decimals), from: event.actor };
  }
  const name = registry?.events[topic];
  const token = tokenAt(registry, emitter);
  if (emitter === CIRBTC && (topic === MINT || topic === BURN)) {
    const gold = parseGold(log, clock);
    if (gold) return { kind: gold.kind, venue: 'gold', token: token.symbol,
      amount: formatAmount(gold.amount, token.decimals), from: gold.from, to: gold.to };
  }
  const transfer = tokenStep(log, token, name);
  if (transfer) return transfer;

  if (name === 'AuthorizationUsed' && token?.role === 'usdc') {
    const from = topicAddress(log.topics[1]);
    if (from && log.topics.length === 3) return { kind: 'authorization', venue: 'vending', from };
  }
  const bridgeEvent = BRIDGE.events[topic];
  if (bridgeEvent && registry?.bridge?.contracts[emitter]?.name === bridgeEvent.contract) {
    return bridgeStep(log, registry, bridgeEvent.name);
  }
  if (registry?.contracts[emitter]?.role === 'fx') {
    const event = classify(log, registry);
    if (event) return { kind: 'fx', venue: 'fx', event: name, tradeId: event.payload.tradeId.toString(),
      from: event.payload.taker ?? event.payload.maker, to: event.payload.delegate };
  }

  const listing = parseInitialize(log, clock);
  if (listing) return { kind: 'poolListing', venue: 'exchange', version: listing.version, pool: listing.pool,
    pair: [listing.pair.token0, listing.pair.token1].map(id => ({ address: id, symbol: TOKENS[id]?.symbol })) };

  const liquidity = decodeLiquidity(log, clock.now);
  if (liquidity) {
    if (liquidity.liquidityDelta === 0n) return { kind: 'skip' };
    const { pool, version, owner, sender } = liquidity;
    const details = version === 'v4' ? receiptLiquidity({ ...receipt, logs: rawLogs }, liquidity) : liquidity;
    return { kind: liquidity.type === 'add' ? 'liquidityAdd' : 'liquidityRemove', venue: 'dock',
      pool, version, from: owner ?? sender,
      ...(details?.amount0 != null && { amountsRaw: [String(details.amount0), String(details.amount1)] }) };
  }

  if (matchesSwap(log)) {
    const swap = parseSwap(log, clock);
    if (!swap) return null;
    const pair = GOLD_POOLS.includes(swap.pool) ? GOLD_PAIR : swap.version === 'v4' ? receiptPair(receipt, swap) : null;
    const gold = pair?.token0 === CIRBTC || pair?.token1 === CIRBTC;
    const rawAmounts = [swap.amount0, swap.amount1];
    const step = { kind: 'swap', venue: gold ? 'gold' : 'bazaar', pool: swap.pool, from: swap.sender, to: swap.recipient,
      amountsRaw: rawAmounts.map(String) };
    const quote = pair ? describeSwap({ ...swap, pair }) : null;
    if (quote?.price == null) return step;
    const { label, direction, price, unit } = quote;
    for (const [index, id] of [pair.token0, pair.token1].entries()) {
      const flow = rawAmounts[index] * (swap.version === 'v3' ? -1n : 1n);
      if (flow === 0n) continue;
      const asset = TOKENS[id];
      step[flow < 0n ? 'sent' : 'received'] = {
        token: asset.symbol, amount: formatAmount(flow < 0n ? -flow : flow, asset.decimals),
      };
    }
    return { ...step, label, direction, price, unit };
  }

  const approval = parseApproval(log, { ...clock, matches: () => topic === APPROVAL || topic === PERMIT2_APPROVAL && emitter === PERMIT2 });
  if (approval) {
    const asset = tokenAt(registry, approval.token);
    return { kind: 'approval', venue: 'keys', from: approval.owner, to: approval.spender,
      token: asset?.symbol, tokenAddress: approval.token, amount: formatAmount(approval.amount, asset?.decimals) };
  }
  const account = parseApartment(log, clock);
  if (account?.kind === 'operation') return { kind: 'userOp', venue: 'apartments', from: account.sender,
    success: account.success, sponsored: account.paymaster !== ZERO, paymaster: account.paymaster };
  // BeforeExecution 只是 EntryPoint 开始批量执行的标记，并入后面的智能账户操作，不单列。
  if (account?.kind === 'before') return { kind: 'skip' };
  if (account?.kind === 'deploy') return { kind: 'account', venue: 'apartments', from: account.sender, factory: account.factory };

  if (registry?.post && Object.values(POST_CONTRACTS).includes(emitter)) {
    const post = parsePost(log, 0);
    const event = post?.kind ?? (parseIntent(log) != null ? 'intent' : 'event');
    return { kind: 'post', venue: 'post', event,
      ...(post?.amount != null && { amount: formatAmount(post.amount, 18), token: post.currency }) };
  }
  return null;
}

export function decodeReceipt(receipt, net) {
  const registry = REGISTRY[net.key];
  const rawLogs = Array.isArray(receipt.logs) ? receipt.logs : [];
  const logs = rawLogs.flatMap(log => {
    const emitter = address(log?.address);
    if (!emitter || log.removed || emitter === USDC_NATIVE_LOG) return [];
    const topics = Array.isArray(log.topics)
      ? log.topics.map(topic => typeof topic === 'string' ? topic.toLowerCase() : null) : [];
    return [{ ...log, address: emitter, topics,
      transactionHash: log.transactionHash ?? receipt.transactionHash, blockNumber: log.blockNumber ?? receipt.blockNumber }];
  }).sort((a, b) => Number(a.logIndex) - Number(b.logIndex));
  const filteredReceipt = { ...receipt, logs };
  const inbound = logs.filter(log => {
    const event = BRIDGE.events[log.topics[0]];
    return ['MintAndWithdraw', 'MessageReceived'].includes(event?.name)
      && registry?.bridge?.contracts[log.address]?.name === event.contract;
  });
  // 只有单条入城消息和单条铸币交割时，才尝试把两者归成一步。
  const inboundPair = inbound.length === 2 && inbound[0].topics[0] !== inbound[1].topics[0];
  const all = [], unknownByAddress = new Map(), issuance = new Map();
  let unknown = 0;

  for (const log of logs) {
    const step = decodeStep(log, filteredReceipt, registry, rawLogs);
    if (step?.kind === 'skip') continue;
    const entry = { ...step, address: log.address, logIndex: Number(log.logIndex) };
    if (!step) {
      unknown++;
      const existing = unknownByAddress.get(log.address);
      if (existing) existing.count++;
      else {
        Object.assign(entry, { kind: 'unknown', count: 1 });
        unknownByAddress.set(log.address, entry);
        all.push(entry);
      }
      continue;
    }

    if (step.kind === 'mint' || step.kind === 'burn') {
      // 两种事件分别排队，一对一匹配相同代币、金额和收款方或销毁方。
      const key = [log.address, step.kind, step.amount, step.from, step.to].join(':');
      if (!issuance.has(key)) issuance.set(key, { transfer: [], custom: [] });
      const queue = issuance.get(key);
      const isTransfer = log.topics[0] === TRANSFER_TOPIC;
      const match = (isTransfer ? queue.custom : queue.transfer).shift();
      if (match) {
        if (step.minter) match.minter = step.minter;
        continue;
      }
      (isTransfer ? queue.transfer : queue.custom).push(entry);
    }

    const previous = all.at(-1);
    if (step.kind === 'bridgeIn' && inboundPair && previous?.kind === 'bridgeIn' &&
        [step.event, previous.event].includes('MessageReceived') &&
        [step.event, previous.event].includes('MintAndWithdraw')) {
      if (step.domain) previous.domain = step.domain;
      if (step.amount != null) Object.assign(previous, { amount: step.amount, token: step.token, to: step.to });
      continue;
    }
    all.push(entry);
  }

  // 跨链入城在收据里排在铸造之后，摘要按资金先后把跨链桥放前面。
  // 普通 USDC 转账只在没有其他场所时才算体育场，避免跨链、兑换的附带转账都显示成“体育场”。
  let venues = [...new Set(all.map(step => step.venue).filter(Boolean))];
  if (all.some(step => step.kind === 'bridgeIn')) venues = ['bridge', ...venues.filter(id => id !== 'bridge')];
  if (venues.length > 1) venues = venues.filter(id => id !== 'stadium');
  const { fee, status } = receiptFee(receipt);
  const hidden = all.slice(LIMIT).reduce((count, step) => count + (step.count ?? 1), 0);
  return { steps: all.slice(0, LIMIT), hidden, unknown, venues, fee, status, logCount: rawLogs.length };
}

export function summarize({ logCount, venues, fee, status }) {
  return { logCount, venues, fee: fee.toFixed(6), status };
}
