import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    exchangeHall: '交易大厅', exchangeBalcony: '开市钟台', exchangeSupply: '代币化资产 · 链上流通量',
    exchangeNoSupply: '已上线 · 暂无流通', exchangeListings: '新上市', exchangeQuotes: '行情',
    exchangeCount: '成交笔数', exchangeVolume: '本时段成交额', exchangeActive: '活跃交易对',
    exchangePair: '交易对', exchangePrice: '最新价', exchangeChange: '涨跌幅', exchangeAmount: '金额',
    exchangeVersion: '版本', exchangePool: '交易池', exchangeTrader: '交易地址', exchangeRecipient: '接收地址',
    exchangeDirection: '方向', exchangeBuy: '买入', exchangeSell: '卖出', exchangeFlat: '方向未定',
    exchangeUnknown: '代币', exchangeOther: '其他', exchangeIdentifying: '识别中', exchangePricing: '价格识别中', exchangeTradeCount: '{n} 笔', exchangeListing: '新交易池上线', exchangeLarge: '大宗成交',
    exchangeAwait: '等待链上成交', exchangeAwaitListing: '暂无新交易池', exchangeRankVolume: '按成交额',
    exchangeRankChange: '按涨跌幅', exchangeReport: '交易所时段报告', exchangeHighestVolume: '成交额最高',
    exchangeTopRise: '涨幅最大', exchangeTopFall: '跌幅最大', exchangeHistory: '行情排行',
    exchangeNotice: '这里把城里各交易池的成交汇总成行情，价格来自链上成交，只反映这段时间的记录，不构成任何投资建议。',
    exchangeRule: '价格取自交易池成交后的报价，金额取计价币一侧的绝对值。',
  },
  en: {
    exchangeHall: 'Trading Hall', exchangeBalcony: 'Opening Bell', exchangeSupply: 'Tokenized assets · on-chain supply',
    exchangeNoSupply: 'Live · no circulating supply', exchangeListings: 'New listings', exchangeQuotes: 'Quotes',
    exchangeCount: 'Trades', exchangeVolume: 'Period volume', exchangeActive: 'Active pairs',
    exchangePair: 'Pair', exchangePrice: 'Last price', exchangeChange: 'Change', exchangeAmount: 'Amount',
    exchangeVersion: 'Version', exchangePool: 'Trading pool', exchangeTrader: 'Trader address', exchangeRecipient: 'Recipient',
    exchangeDirection: 'Side', exchangeBuy: 'Buy', exchangeSell: 'Sell', exchangeFlat: 'Undetermined',
    exchangeUnknown: 'Token', exchangeOther: 'Other', exchangeIdentifying: 'Identifying', exchangePricing: 'Pricing…', exchangeTradeCount: '{n} trades', exchangeListing: 'New pool listing', exchangeLarge: 'Large trade',
    exchangeAwait: 'Awaiting on-chain trades', exchangeAwaitListing: 'No new pools', exchangeRankVolume: 'By volume',
    exchangeRankChange: 'By change', exchangeReport: 'Exchange period report', exchangeHighestVolume: 'Highest volume',
    exchangeTopRise: 'Biggest gain', exchangeTopFall: 'Biggest decline', exchangeHistory: 'Market rankings',
    exchangeNotice: 'This hall aggregates trades across the city’s pools. Prices come from on-chain trades in this period and do not constitute investment advice.',
    exchangeRule: 'The price is the post-trade pool quote. Volume uses the absolute amount of the quote currency.',
  },
});
