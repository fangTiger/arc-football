import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    councilNotice: 'Arc 主网由许可制验证者出块；本页只显示链上的提议者地址。',
    councilObserved: '观察区块', councilUnobserved: '未观察到的区块', councilGasUsed: 'Gas 用量', councilProposers: '提议者',
    councilAverage: '平均出块间隔', councilLongest: '最长连续出块', councilRemaining: '时段剩余',
    councilSeats: '席位表', councilFeed: '区块流水', councilTransactions: '交易数',
    councilInterval: '出块间隔', councilTime: '区块时间', councilAddress: '提议者地址',
    councilCount: '出块次数', councilShare: '占比', councilReport: '议事厅时段报告',
    councilMost: '出块最多', councilLeast: '出块最少',
    councilLoading: '正在读取最近区块头', councilRetry: '区块头读取中断，正在重试',
    councilPartial: '历史回填只覆盖回填预算内成功读取的区块。',
  },
  en: {
    councilNotice: 'Permissioned validators produce blocks on Arc Mainnet. This page only shows on-chain proposer addresses.',
    councilObserved: 'Observed', councilUnobserved: 'Unobserved blocks', councilGasUsed: 'Gas used', councilProposers: 'Proposers',
    councilAverage: 'Mean block interval', councilLongest: 'Longest streak', councilRemaining: 'Time left',
    councilSeats: 'Seats', councilFeed: 'Block feed', councilTransactions: 'Transactions',
    councilInterval: 'Block interval', councilTime: 'Block time', councilAddress: 'Proposer address',
    councilCount: 'Blocks', councilShare: 'Share', councilReport: 'Council period report',
    councilMost: 'Most blocks', councilLeast: 'Fewest blocks',
    councilLoading: 'Reading recent block headers', councilRetry: 'Block header request interrupted. Retrying.',
    councilPartial: 'History covers the headers successfully read within the backfill budget.',
  },
});
