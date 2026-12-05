import { USDC } from '../config.js';

const WORD = 64;
const MAX_U32 = 0xffffffffn;

export function decodeBridgeAddress(word) {
  const value = word.toLowerCase();
  const nonEvm = !/^0x0{24}/.test(value);
  return { address: nonEvm ? value : '0x' + value.slice(26), nonEvm };
}

// 主题数包含 topic0。第三项是动态 bytes 的偏移字所在位置。
const abi = {
  DepositForBurn: [4, 7, 6],
  MintAndWithdraw: [3, 2],
  MessageReceived: [4, 3, 2],
  GatewayBurned: [4, 7],
  AttestationUsed: [4, 4],
  Deposited: [4, 1],
  BatchProcessed: [4, 0],
  MessageSent: [1, 1, 0],
};

export function decodeBridgeLog(name, topics, data) {
  const [topicCount, headWords, offsetIndex] = abi[name];
  const hex = data.slice(2);
  if (topics.length !== topicCount || hex.length % WORD !== 0 || hex.length < headWords * WORD) return null;
  const word = i => '0x' + hex.slice(i * WORD, (i + 1) * WORD);
  const number = i => BigInt(word(i));

  if (offsetIndex == null) {
    if (hex.length !== headWords * WORD) return null;
  } else {
    // 每个事件只有一个动态字段，尾部依次是长度与填充到整字的内容。
    if (number(offsetIndex) !== BigInt(headWords * 32) || hex.length < (headWords + 1) * WORD) return null;
    const length = number(headWords);
    if (BigInt(hex.length / WORD) !== BigInt(headWords + 1) + (length + 31n) / 32n) return null;
  }

  const addr = decodeBridgeAddress;
  if (name === 'MintAndWithdraw') {
    return { direction: 'in', amountRaw: number(0), feeRaw: number(1),
      recipient: addr(topics[1]), usdc: addr(topics[2]).address === USDC };
  }

  if (name === 'MessageReceived') {
    const domain = number(0), finality = BigInt(topics[3]);
    if (domain > MAX_U32 || finality > MAX_U32) return null;
    return { domain: Number(domain), finality: Number(finality), sender: addr(word(1)) };
  }

  if (name === 'DepositForBurn') {
    const domain = number(2), finality = BigInt(topics[3]);
    if (domain > MAX_U32 || finality > MAX_U32) return null;
    return { direction: 'out', amountRaw: number(0), domain: Number(domain), finality: Number(finality),
      sender: addr(topics[2]), recipient: addr(word(1)), usdc: addr(topics[1]).address === USDC };
  }

  if (name === 'Deposited') {
    const token = addr(topics[1]).address;
    return { token, usdc: token === USDC, depositor: addr(topics[2]).address,
      sender: addr(topics[3]).address, value: number(0) };
  }

  if (name === 'BatchProcessed') {
    return { batchHash: topics[1].toLowerCase(), topic2: addr(topics[2]).address, token: addr(topics[3]).address };
  }

  if (name === 'GatewayBurned' || name === 'AttestationUsed') {
    const domain = number(0);
    if (domain > MAX_U32) return null;
    const out = name === 'GatewayBurned';
    return { token: addr(topics[1]).address, direction: out ? 'out' : 'in', amountRaw: number(3), domain: Number(domain),
      feeRaw: out ? number(4) : null, sender: addr(out ? topics[2] : word(1)),
      recipient: addr(out ? word(1) : topics[2]), usdc: addr(topics[1]).address === USDC };
  }

  return {};
}
