import { TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG } from '../config.js';

const events = Object.freeze({
  [TRANSFER_TOPIC]: 'Transfer',
  '0xab8530f87dc9b59234c4623bf917212bb2536d647574c8e7e5da92c2ede0c9f8': 'Mint',
  '0xcc16f5dbb4873280815c1ee09dbd06736cffcc184412cf7a71a0fdb75d397ca5': 'Burn',
  '0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5': 'AuthorizationUsed',
  '0x2614fcea77560c7095ea181b7f810b48af39499760aeeed440be79db28c1ba75': 'TradeRecorded',
  '0x04a32bd17d403350ba1edad0aeac7d61f93257b8e3a8890f4308c7206efadbfe': 'TakerFunded',
  '0x27010dd935a76095c06a5c85372e3eeec074340c892e02dd771454c702cc7175': 'MakerFunded',
  '0xaf897ce251cd696d11380febc2db1305f35441cfcf2a88c673885c643f29280d': 'FeesProcessed',
  '0x509c70ba99799df13e09af7eec0632b96e1c0d779a87d040848eaa491f05443c': 'TradeStatusChanged',
});

const usdc = Object.freeze({ role: 'usdc', symbol: 'USDC', decimals: 6 });
const eurc = Object.freeze({ role: 'eurc', symbol: 'EURC', decimals: 6 });

export const REGISTRY = Object.freeze({
  mainnet: Object.freeze({
    contracts: Object.freeze({
      [USDC]: usdc,
      '0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1': eurc,
      '0xe2e5f173576b513d994073ccbdacbe027d43dfe6': Object.freeze({ role: 'fx' }),
    }),
    events,
  }),
  testnet: Object.freeze({
    contracts: Object.freeze({
      [USDC]: usdc,
      '0x89b50855aa3be2f677cd6303cec089b5f319d72a': eurc,
    }),
    events,
  }),
});

// 原因识别专用，角色合约不参与常驻日志查询。
export const ROLES = Object.freeze({
  mainnet: Object.freeze({
    '0x28b5a0e9c621a5badaa536219b3a228c8168cf5d': Object.freeze({ role: 'cctp', name: 'TokenMessengerV2' }),
    '0x81d40f21f12a8f0e3252bccb954d722d4c464b64': Object.freeze({ role: 'cctp', name: 'MessageTransmitterV2' }),
    '0x77777777dcc4d5a8b6e418fd04d8997ef11000ee': Object.freeze({ role: 'gateway', name: 'GatewayWallet' }),
    '0x2222222d7164433c4c09b0b0d809a9b52c04c205': Object.freeze({ role: 'gateway', name: 'GatewayMinter' }),
  }),
  testnet: Object.freeze({}),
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
