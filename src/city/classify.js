import { decodeBridgeLog } from './bridge-decode.js';
import { HASH_RE, TOPIC_RE, HEX_RE, toRaw6 } from '../chain/parse.js';

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const TOKEN_KINDS = { Transfer: 'transfer', Mint: 'mint', Burn: 'burn', AuthorizationUsed: 'auth' };
const FX_KINDS = {
  TradeRecorded: 'fx.step1',
  TakerFunded: 'fx.step2',
  MakerFunded: 'fx.step3',
  MakerDelegateFunded: 'fx.makerDelegate',
  FeesProcessed: 'fx.step4',
  TradeStatusChanged: 'fx.step5',
};

const isHex = value => typeof value === 'string' && HEX_RE.test(value);
const isQuantity = value => isHex(value) && value.length > 2;
const isTopic = value => typeof value === 'string' && TOPIC_RE.test(value);
const topicAddress = topic => '0x' + topic.slice(26).toLowerCase();

/** 分类单条日志，丢弃时更新调用方可选的计数器。 */
export function classify(log, registry, dropped) {
  function drop(reason) {
    if (dropped) dropped[reason] = (dropped[reason] ?? 0) + 1;
    return null;
  }

  if (typeof log?.address !== 'string' || !ADDRESS_RE.test(log.address)) return drop('invalid');
  const address = log.address.toLowerCase();
  const contract = registry.contracts[address];
  const bridgeContract = registry.bridge?.contracts[address];
  if (!contract && !bridgeContract) return drop('unknown');

  const { topics, data, transactionHash, blockNumber, logIndex } = log;
  if (!Array.isArray(topics) || !isTopic(topics[0])) return drop('invalid');
  const topic = topics[0].toLowerCase();
  const bridgeEvent = bridgeContract && registry.bridge.events[topic];
  if (bridgeContract && bridgeEvent?.contract !== bridgeContract.name) return drop('unknown');
  const name = registry.events[topic];
  const isFx = contract?.role === 'fx';
  const isToken = contract?.role === 'usdc' || contract?.role === 'eurc';
  const kind = isFx ? FX_KINDS[name] : TOKEN_KINDS[name];
  if (!bridgeEvent && (!kind || (!isFx && !isToken) || (kind === 'auth' && contract.role !== 'usdc'))) return drop('unknown');

  const minTopics = bridgeEvent ? 1 : isFx || kind === 'burn' ? 2 : 3;
  if (typeof transactionHash !== 'string' || !HASH_RE.test(transactionHash) ||
      topics.length < minTopics || !Array.from(topics).every(isTopic) || !isHex(data) ||
      !isQuantity(blockNumber) || !isQuantity(logIndex)) {
    return drop('invalid');
  }
  const block = Number.parseInt(blockNumber, 16), idx = Number.parseInt(logIndex, 16);
  if (!Number.isSafeInteger(block) || !Number.isSafeInteger(idx)) return drop('invalid');
  const hash = transactionHash.toLowerCase();
  const base = { id: `${hash}:${idx}`, hash, block, idx, address };

  if (bridgeEvent) {
    if (log.removed) return null;
    const payload = decodeBridgeLog(bridgeEvent.name, topics, data);
    return payload ? withBlockTime({ kind: 'bridge.' + bridgeEvent.name, ...base, payload,
      protocol: bridgeContract.role }, log) : drop('invalid');
  }

  if (isFx) {
    if (log.removed) return null;
    if (topics.length < 3) return drop('invalid');
    const payload = { tradeId: BigInt(topics[1]) };
    if (name === 'TradeRecorded') payload.quoteId = topics[2].toLowerCase();
    if (name === 'TakerFunded') payload.taker = topicAddress(topics[2]);
    if (name === 'MakerFunded' || name === 'MakerDelegateFunded') payload.maker = topicAddress(topics[2]);
    if (name === 'MakerDelegateFunded') {
      const delegate = topics[3] ?? data;
      if (!isTopic(delegate)) return drop('invalid');
      payload.delegate = topicAddress(delegate);
    }
    if (name === 'FeesProcessed') {
      if (data.length !== 130) return drop('invalid');
      payload.fees = [BigInt(data.slice(0, 66)), BigInt('0x' + data.slice(66))];
    }
    if (name === 'TradeStatusChanged') {
      if (!isQuantity(data) || BigInt(data) > 255n) return drop('invalid');
      payload.newStatus = Number(data);
    }
    return withBlockTime({ kind, ...base, payload }, log);
  }
  const tokenKind = `${contract.role}.${kind}`;
  if (kind === 'auth') {
    return withBlockTime({ kind: tokenKind, ...base, payload: { authorizer: topicAddress(topics[1]), nonce: topics[2].toLowerCase() } }, log);
  }
  if (!isQuantity(data)) return drop('invalid');
  const amountRaw = toRaw6(BigInt(data), contract.decimals);
  if (amountRaw === 0n) return drop('zero');

  const payload = { symbol: contract.symbol, amountRaw, amount: Number(amountRaw) / 1e6 };
  if (kind === 'transfer') Object.assign(payload, { from: topicAddress(topics[1]), to: topicAddress(topics[2]) });
  if (kind === 'mint') Object.assign(payload, { minter: topicAddress(topics[1]), to: topicAddress(topics[2]) });
  if (kind === 'burn') payload.from = topicAddress(topics[1]);
  const event = { kind: tokenKind, ...base, payload };
  return withBlockTime(event, log);
}

function withBlockTime(event, log) {
  if (isQuantity(log.blockTimestamp)) {
    const blockTime = Number(log.blockTimestamp) * 1000;
    if (Number.isSafeInteger(blockTime)) event.blockTime = blockTime;
  }
  return event;
}
