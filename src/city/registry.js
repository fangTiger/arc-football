import { TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG } from '../config.js';
import { POST_CONTRACTS } from '../venue/post/filters.js';

const events = Object.freeze({
  [TRANSFER_TOPIC]: 'Transfer',
  '0xab8530f87dc9b59234c4623bf917212bb2536d647574c8e7e5da92c2ede0c9f8': 'Mint',
  '0xcc16f5dbb4873280815c1ee09dbd06736cffcc184412cf7a71a0fdb75d397ca5': 'Burn',
  '0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5': 'AuthorizationUsed',
  '0x2614fcea77560c7095ea181b7f810b48af39499760aeeed440be79db28c1ba75': 'TradeRecorded',
  '0x04a32bd17d403350ba1edad0aeac7d61f93257b8e3a8890f4308c7206efadbfe': 'TakerFunded',
  '0x27010dd935a76095c06a5c85372e3eeec074340c892e02dd771454c702cc7175': 'MakerFunded',
  '0x48a9b2d5c97b340bbf96adb9e926980c18e769b5527ee92500c3fec571bb5aed': 'MakerDelegateFunded',
  '0xaf897ce251cd696d11380febc2db1305f35441cfcf2a88c673885c643f29280d': 'FeesProcessed',
  '0x509c70ba99799df13e09af7eec0632b96e1c0d779a87d040848eaa491f05443c': 'TradeStatusChanged',
});

const usdc = Object.freeze({ role: 'usdc', symbol: 'USDC', decimals: 6 });
const eurc = Object.freeze({ role: 'eurc', symbol: 'EURC', decimals: 6 });

// 角色表保留给造币厂标签。跨链查询和分类复用同一份合约地址。
export const ROLES = Object.freeze({
  mainnet: Object.freeze({
    '0x28b5a0e9c621a5badaa536219b3a228c8168cf5d': Object.freeze({ role: 'cctp', name: 'TokenMessengerV2' }),
    '0x81d40f21f12a8f0e3252bccb954d722d4c464b64': Object.freeze({ role: 'cctp', name: 'MessageTransmitterV2' }),
    '0x77777777dcc4d5a8b6e418fd04d8997ef11000ee': Object.freeze({ role: 'gateway', name: 'GatewayWallet' }),
    '0x2222222d7164433c4c09b0b0d809a9b52c04c205': Object.freeze({ role: 'gateway', name: 'GatewayMinter' }),
  }),
  testnet: Object.freeze({}),
});

const bridgeEvents = Object.freeze(Object.fromEntries([
  ['0x0c8c1cbdc5190613ebd485511d4e2812cfa45eecb79d845893331fedad5130a5', 'DepositForBurn', 'TokenMessengerV2'],
  ['0x50c55e915134d457debfa58eb6f4342956f8b0616d51a89a3659360178e1ab63', 'MintAndWithdraw', 'TokenMessengerV2'],
  ['0xff48c13eda96b1cceacc6b9edeedc9e9db9d6226afbc30146b720c19d3addb1c', 'MessageReceived', 'MessageTransmitterV2'],
  ['0x8c5261668696ce22758910d05bab8f186d6eb247ceac2af2e82c7dc17669b036', 'MessageSent', 'MessageTransmitterV2'],
  ['0x12ee2719e7e2dec9f2a0041286b66669153dff0d36719f692b8bbaa4dfe0aa87', 'GatewayBurned', 'GatewayWallet'],
  ['0x4174a9435a04d04d274c76779cad136a41fde6937c56241c09ab9d3c7064a1a9', 'Deposited', 'GatewayWallet'],
  ['0x8e9878875610f80a970e0cea1889a4c7de3012c1a52ae169d9d5d3ab2c08b670', 'BatchProcessed', 'GatewayWallet'],
  ['0xbb312ce0cc311b2cb0746e09ccd2f91fdb9e2ac755d2f11c65300eb0d0fffd63', 'AttestationUsed', 'GatewayMinter'],
].map(([topic, name, contract]) => [topic, Object.freeze({ name, contract })])));

export const BRIDGE = Object.freeze({ contracts: ROLES.mainnet, events: bridgeEvents });

// 回填专用：去掉体积最大、只计数不解析的 MessageSent，常驻跨链查询仍只按地址过滤。
export const BRIDGE_BACKFILL_TOPICS = Object.freeze(Object.keys(bridgeEvents).filter(topic => bridgeEvents[topic].name !== 'MessageSent'));
// 造币厂原因识别只需要这 5 个事件。
export const BRIDGE_REASON_TOPICS = Object.freeze(Object.keys(bridgeEvents)
  .filter(topic => ['DepositForBurn', 'MintAndWithdraw', 'MessageReceived', 'GatewayBurned', 'AttestationUsed'].includes(bridgeEvents[topic].name)));

// Noble 域仅用于 CCTP V1，其余来自 D2 所用的域表。
export const CCTP_DOMAINS = Object.freeze({
  0: 'Ethereum', 1: 'Avalanche', 2: 'OP Mainnet', 3: 'Arbitrum', 4: 'Noble', 5: 'Solana',
  6: 'Base', 7: 'Polygon PoS', 8: 'Sui', 9: 'Aptos', 10: 'Unichain', 11: 'Linea', 12: 'Codex',
  13: 'Sonic', 14: 'World Chain', 15: 'Monad', 16: 'Sei', 17: 'BNB Smart Chain', 18: 'XDC',
  19: 'HyperEVM', 21: 'Ink', 22: 'Plume', 25: 'Starknet', 26: 'Arc', 27: 'Stellar', 28: 'EDGE',
  29: 'Injective', 30: 'Morph', 31: 'Pharos', 32: 'Cronos', 33: 'Plasma', 37: 'X Layer',
});

export function buildBridgeFilter(net, registry = REGISTRY[net.key]) {
  const address = Object.keys(registry?.bridge?.contracts ?? {});
  return address.length ? { address } : null;
}

export const REGISTRY = Object.freeze({
  mainnet: Object.freeze({
    contracts: Object.freeze({
      [USDC]: usdc,
      '0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1': eurc,
      '0xe2e5f173576b513d994073ccbdacbe027d43dfe6': Object.freeze({ role: 'fx' }),
    }),
    events,
    bridge: BRIDGE,
    post: POST_CONTRACTS,
  }),
  testnet: Object.freeze({
    contracts: Object.freeze({
      [USDC]: usdc,
      '0x89b50855aa3be2f677cd6303cec089b5f319d72a': eurc,
    }),
    events,
  }),
});

const MAX_ADDRESSES = 20;
const MAX_TOPICS = 10;

/** 返回可分别提交的查询过滤条件，区块范围由调用方补齐。 */
export function buildL0Filter(net, registry = REGISTRY[net.key]) {
  if (!registry) return [];
  const addresses = Object.keys(registry.contracts).filter(address => address.toLowerCase() !== USDC_NATIVE_LOG);
  const topics = Object.keys(registry.events);
  const filters = [];
  for (let i = 0; i < addresses.length; i += MAX_ADDRESSES) {
    for (let j = 0; j < topics.length; j += MAX_TOPICS) {
      filters.push({ address: addresses.slice(i, i + MAX_ADDRESSES), topics: [topics.slice(j, j + MAX_TOPICS)] });
    }
  }
  if (filters.length > 1) console.warn(`城市日志过滤条件超出节点上限，已拆分为 ${filters.length} 次查询`);
  return filters;
}
