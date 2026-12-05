import { CCTP_DOMAINS } from './registry.js';

const MINT = 'bridge.MintAndWithdraw';
const RECEIVED = 'bridge.MessageReceived';
const refFor = ({ hash, idx }) => ({ tx: hash, logIndex: idx });
const amount = raw => Number(raw) / 1e6;

function pairMessages(incoming, messages) {
  const pairs = new Map();
  const remaining = new Set(messages);
  // 接收合约在铸造处理完成后才发出 MessageReceived。
  for (let i = 0; i < incoming.length; i++) {
    const mint = incoming[i];
    const message = messages.find(({ idx }) => idx > mint.idx && idx < (incoming[i + 1]?.idx ?? Infinity));
    if (message) {
      pairs.set(mint, message);
      remaining.delete(message);
    }
  }
  // 同交易唯一的一对也允许不同日志顺序。
  if (incoming.length === 1 && messages.length === 1 && !pairs.size) {
    pairs.set(incoming[0], messages[0]);
    remaining.clear();
  }
  return { pairs, messagesOnly: remaining.size };
}

export function assembleBridge(transaction, supply) {
  const bridgeLogs = transaction.filter(event => event.kind.startsWith('bridge.'));
  const incoming = bridgeLogs.filter(event => event.kind === MINT);
  const messages = bridgeLogs.filter(event => event.kind === RECEIVED);
  const { pairs, messagesOnly } = pairMessages(incoming, messages);
  const bridges = [], reasons = new Map(), claimed = new Set();
  let nonUsdc = 0;

  for (const event of bridgeLogs) {
    const { direction, usdc, amountRaw, feeRaw = null, recipient } = event.payload;
    if (!direction) continue;
    if (!usdc) { nonUsdc++; continue; }
    const { protocol } = event;
    const message = pairs.get(event);
    const partial = event.kind === MINT && !message;
    const { domain = null, finality = null, sender = null } = message?.payload ?? event.payload;
    const vehicle = protocol === 'gateway' ? 'van' : finality != null && finality <= 1000 ? 'sports' : 'truck';
    const chain = domain == null ? '未知' : CCTP_DOMAINS[domain] ?? '域 ' + domain;
    const related = supply.filter(({ kind }) => kind === (direction === 'in' ? 'mint' : 'burn'));
    const candidates = related.filter(s => s.payload.symbol === 'USDC' &&
      s.payload.amountRaw === amountRaw && !claimed.has(s.id));
    const primary = direction === 'in' ? candidates.find(s => s.payload.to === recipient.address) : undefined;
    const match = primary ?? candidates.sort((a, b) => Math.abs(a.idx - event.idx) - Math.abs(b.idx - event.idx))[0];
    if (match) claimed.add(match.id);
    const reason = protocol + '-' + direction;
    const evidence = [event, message].filter(Boolean).map(({ address, idx }) => ({ role: protocol, address, logIndex: idx }));
    for (const s of related) {
      if (s === match || !reasons.has(s.id)) reasons.set(s.id, { reason, evidence });
    }
    // MintAndWithdraw 的 amount 已是实铸给接收方的数量，手续费另行铸造。
    const vaultSupplyRef = match && protocol === 'gateway' &&
      (direction === 'in' ? match.payload.to === recipient.address : match.payload.from === event.address)
      ? refFor(match) : null;
    bridges.push({ event, vaultSupplyRef, payload: {
      direction, protocol, vehicle, domain, chain, amountRaw, amount: amount(amountRaw),
      feeRaw, fee: feeRaw == null ? null : amount(feeRaw), sender, recipient,
      supplyRef: match ? refFor(match) : null, finality, undefinedFinality: finality > 1000 && finality < 2000, partial,
    } });
  }
  return { bridges, reasons, messagesOnly, nonUsdc };
}

// 金库与桥共用方向日志的解码结果和已核对的铸销引用。
export function assembleVault(event, supplyRef = null) {
  const p = event.payload;
  switch (event.kind) {
    case 'bridge.Deposited': return { type: 'deposit', ...p };
    case 'bridge.BatchProcessed': return { type: 'batch', ...p };
    case 'bridge.GatewayBurned': return {
      type: 'withdraw', token: p.token, usdc: p.usdc, depositor: p.sender.address,
      destinationDomain: p.domain, destinationRecipient: p.recipient, value: p.amountRaw, fee: p.feeRaw, supplyRef,
    };
    case 'bridge.AttestationUsed': return {
      type: 'credit', token: p.token, usdc: p.usdc, recipient: p.recipient.address,
      sourceDomain: p.domain, value: p.amountRaw, supplyRef,
    };
    default: return null;
  }
}
