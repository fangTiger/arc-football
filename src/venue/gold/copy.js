import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    goldReport: 'cirBTC 成交价简报', goldPrice: 'cirBTC 成交价', goldChange: '本日涨跌', goldMint: '铸造', goldBurn: '销毁', goldTransfer: '过户',
    goldOpen: '开盘', goldHigh: '最高', goldLow: '最低', goldClose: '收盘', goldFrom: '发出方', goldTo: '接收方',
    goldTrade: '成交', goldBuy: '买入', goldSell: '卖出', goldDirection: '方向', goldQuantity: '数量',
    goldType: '类型', goldPool: '池子', goldTop: '过户前 5', goldOHLC: '本交易日开高低收',
    goldNotice: '来自链上池子成交，不构成投资建议', goldAdvice: '不构成交易建议',
  },
  en: {
    goldReport: 'cirBTC price bulletin', goldPrice: 'cirBTC price', goldChange: 'Day change', goldMint: 'Mint', goldBurn: 'Burn', goldTransfer: 'Transfer',
    goldOpen: 'Open', goldHigh: 'High', goldLow: 'Low', goldClose: 'Close', goldFrom: 'From', goldTo: 'To',
    goldTrade: 'Trades', goldBuy: 'Buy', goldSell: 'Sell', goldDirection: 'Direction', goldQuantity: 'Quantity',
    goldType: 'Type', goldPool: 'Pool', goldTop: 'Top 5 transfers', goldOHLC: 'Trading day prices',
    goldNotice: 'Based on on-chain pool trades. This is not investment advice.', goldAdvice: 'This is not trading advice.',
  },
});
