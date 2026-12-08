import { REGISTRY } from '../city/registry.js';

// cirBTC 和 WETH 地址、小数位数见 prototype/city-concept/probe/city.mjs；币对见第八期样本。
export const USYC = '0x8a5d989bbb96929f689b0200f435f53da42bf490';

export const TOKENS = Object.freeze({
  ...Object.fromEntries(Object.entries(REGISTRY.mainnet.contracts)
    .filter(([, token]) => token.symbol)
    .map(([address, token]) => [address, { ...token, rank: token.symbol === 'EURC' ? 2 : 0 }])),
  '0x0dc6b79f3c3854e4d74514fd4d29be6c96beee39': { symbol: 'syrupUSDC', decimals: 6, rank: 1 },
  [USYC]: { symbol: 'USYC', decimals: 6, rank: 1 },
  '0x171a4217b86a807a64eb94757db6849fb4bdbaa0': { symbol: 'cirBTC', decimals: 8, rank: 4 },
  '0x128cc466b61f542da60c70e3aa11c10e19b84edb': { symbol: 'WETH', decimals: 18, rank: 3 },
});
