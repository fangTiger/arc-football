import { registerTranslations } from '../../i18n.js';

export const postSource = {
  zh: '数据来自 Wirex 公开的合约，本项目与其无关联',
  en: 'Data comes from Wirex’s public contracts. This project is not affiliated with Wirex.',
};

registerTranslations({
  zh: {
    postBoardMinutes: '后台柜台：最近约 {n} 分钟内，用户在 App 里开的委托单次数（抽样）',
    postSettlementNote: '说明', postSettlementFees: '含汇率与手续费', postOriginalType: '原始交易类型',
    postLetters: '{n} 封信', postBags: '邮袋',
    postReport: '邮戳统计', postShift: '邮局 · 第 {n} 邮班', postFeed: '收发流水',
    postOut: '寄出', postIn: '收到', postAccounts: '新信箱', postDirection: '方向', postType: '类型',
    postCurrency: '币种', postTopCurrency: '最多的币种', postTopType: '最多的类型', postTime: '时间', postAmount: '金额', postBlock: '区块',
    postWallet: '钱包地址', postOwner: '账户所有者',
    postPos: '刷卡', postEpos: '网购', postAtm: 'ATM', postBank: '银行转账', postPush: '推送到卡', postRamp: '入金', postOther: '其他',
    postTechnical: '技术细节', postSettlement: '结算代币与数量', postSource: '数据来源', postUnknownToken: '未知代币',
    postAnalysis: '深挖', postCurrencies: '币种构成', postTypes: '类型分布', postPeak: '最活跃的一分钟',
    postBoard: '后台柜台告示板', postBoardSample: '后台柜台（抽样）', postSample: '近 {n} 块（抽样）', postNoIntents: '该样本无开单',
    postDeposit: '充值', postWithdraw: '提现', postSwap: '兑换', postSavings: '理财', postLoan: '借款', postPoints: '积分兑换',
    postSlots: '信格墙', postBoardClick: '点击看统计', postCounter: '后台柜台', postFollow: '跟随信件', postSorting: '分拣台', postPartial: '回填已达预算上限，流水可能不完整',
    postFillError: '历史流水回填失败', postBoardSkipped: '该样本过密，已跳过',
  },
  en: {
    postBoardMinutes: 'Back office: orders placed in the app over about the last {n} minutes (sampled).',
    postSettlementNote: 'Note', postSettlementFees: 'Includes exchange rates and fees', postOriginalType: 'Original transaction type',
    postLetters: '{n} letters', postBags: 'Mailbags',
    postReport: 'Postmark report', postShift: 'Post Office · Shift {n}', postFeed: 'Mail log',
    postOut: 'Sent', postIn: 'Received', postAccounts: 'New mailboxes', postDirection: 'Direction', postType: 'Type',
    postCurrency: 'Currency', postTopCurrency: 'Top currency', postTopType: 'Top type', postTime: 'Time', postAmount: 'Amount', postBlock: 'Block',
    postWallet: 'Wallet', postOwner: 'Account owner',
    postPos: 'Card payment', postEpos: 'Online purchase', postAtm: 'ATM', postBank: 'Bank transfer',
    postPush: 'Push to card', postRamp: 'On-ramp', postOther: 'Other',
    postTechnical: 'Technical details', postSettlement: 'Settlement token and amount', postSource: 'Data source', postUnknownToken: 'Unknown token',
    postAnalysis: 'Breakdown', postCurrencies: 'Currency mix', postTypes: 'Type distribution', postPeak: 'Busiest minute',
    postBoard: 'Back-office bulletin', postBoardSample: 'Back office (sampled)', postSample: 'Last {n} blocks (sampled)', postNoIntents: 'No orders opened in this sample',
    postDeposit: 'Deposit', postWithdraw: 'Withdrawal', postSwap: 'Exchange', postSavings: 'Savings', postLoan: 'Loan', postPoints: 'Points redemption',
    postSlots: 'Mail slots', postBoardClick: 'Click for counts', postCounter: 'Back office', postFollow: 'Follow letters', postSorting: 'Sorting desk', postPartial: 'Backfill reached its budget. The log may be incomplete.',
    postFillError: 'Could not load the recent mail log', postBoardSkipped: 'Skipped this sample due to high activity',
  },
});
