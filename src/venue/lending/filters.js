import { address, logFields, topicAddress, words } from '../log-fields.js';
import { USDC } from '../../config.js';

export const LENDING_CONTRACT = '0x34cd04070dd72b14e241112f6d83812df5af7fcd';
export const LENDING_FILTERS = [{ address: LENDING_CONTRACT }];
export const MARKET_PARAMS = '0x2c3c9157';
export const MARKET_STATE = '0x5c60e39a';
export const ORACLE_PRICE = '0xa035b1fe';

const events = {
  '0xedf8870433c83823eb071d3df1caa8d008f12f6440918c20d75a3602cda30fe0': ['Supply', 2],
  '0xa56fc0ad5702ec05ce63666221f796fb62437c32db1aa1aa075fc6484cf58fbf': ['Withdraw', 3, 1],
  '0x570954540bed6b1304a87dfe815a5eda4a648f7097a16240dcd85c9b5fd42a43': ['Borrow', 3, 1],
  '0x52acb05cebbd3cd39715469f22afbf5a17496295ef3bc9bb5944056c63ccaa09': ['Repay', 2],
  '0xa3b9472a1399e17e123f3c2e6586c23e504184d504de59cdaa2b375e880c6184': ['SupplyCollateral', 1, 0, true],
  '0xe80ebd7cc9223d7382aab2e0d1d6155c65651f83d53c8b9b06901d167e321142': ['WithdrawCollateral', 2, 1, true],
  '0xa4946ede45d0c6f06a0f5ce92c9ad3b4751452d2fe0e25010783bcab57a67e41': ['Liquidate', 5, 2, true],
  '0x9d9bd501d0657d7dfe415f779a620a62b78bc508ddc0891fbbd8b7ac0f8fce87': ['AccrueInterest', 3, 1],
};

// 已核对的市场参数也用于尚未进入过借贷行时的交易解剖。
const knownCollateral = {
  '0xc2db905f174e5defcce01d321b09f15f78856a36a21b90cc7e1abbc29225815d': '0x171a4217b86a807a64eb94757db6849fb4bdbaa0',
  '0x28b684e2283b59170abacad24b15484c2606339183fe37d8fd7cf96478c9b684': '0x0dc6b79f3c3854e4d74514fd4d29be6c96beee39',
  '0x2f192dcd77943c7771aea0aedacb957844cf53a4a5218da4b04037bd2c759b75': '0x128cc466b61f542da60c70e3aa11c10e19b84edb',
};

export function knownMarket(id) {
  const collateralToken = knownCollateral[id];
  return collateralToken ? { loanToken: USDC, collateralToken } : undefined;
}

export function parseLending(log, { now, animate = true } = {}) {
  if (address(log?.address) !== LENDING_CONTRACT || !Array.isArray(log.topics)) return null;
  const [signature, market, first, second] = log.topics;
  const topic = typeof signature === 'string' && /^0x[0-9a-f]{64}$/i.test(signature) && signature.toLowerCase();
  const schema = events[topic];
  if (!schema || typeof market !== 'string' || !/^0x[0-9a-f]{64}$/i.test(market)) return null;
  const [name, length, amountIndex = 0, collateral = false] = schema;
  const accrual = name === 'AccrueInterest';
  const data = words(log.data, length), base = logFields(log, now);
  if (!data || !base || log.topics.length !== (accrual ? 2 : 4)) return null;
  const actor = accrual ? undefined : ['Withdraw', 'Borrow', 'WithdrawCollateral'].includes(name)
    ? topicAddress('0x' + log.data.slice(2, 66)) : topicAddress(first);
  if (!accrual && (!actor || !topicAddress(first) || !topicAddress(second))) return null;
  return {
    ...base, kind: 'lending' + name, market: market.toLowerCase(), actor, collateral, raw: data[amountIndex], animate,
    ...(accrual && { rate: data[0] }),
  };
}

export function decodeMarketParams(data) {
  const values = words(data, 5);
  if (!values) return null;
  const [loanToken, collateralToken, oracle, irm] = Array.from({ length: 4 }, (_, i) =>
    topicAddress('0x' + data.slice(2 + i * 64, 66 + i * 64)));
  if (!loanToken || !(values[0] > 0n) || !collateralToken || !oracle || !irm || values[4] > 10n ** 18n) return null;
  return { loanToken, collateralToken, oracle, irm, lltv: values[4] };
}

export function decodeMarketState(data) {
  const values = words(data, 6);
  if (!values || values.some(word => word >= 2n ** 128n)) return null;
  const [totalSupplyAssets, totalSupplyShares, totalBorrowAssets, totalBorrowShares, lastUpdate, fee] = values;
  return { totalSupplyAssets, totalSupplyShares, totalBorrowAssets, totalBorrowShares, lastUpdate, fee };
}

export const decodeOraclePrice = data => words(data, 1)?.[0] ?? null;
