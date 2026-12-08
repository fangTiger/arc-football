import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    lendingSupply: '存款', lendingWithdraw: '取款', lendingBorrow: '借款', lendingRepay: '还款',
    lendingSupplyCollateral: '存入抵押', lendingWithdrawCollateral: '取回抵押', lendingLiquidate: '清算', lendingAccrueInterest: '计息',
    lendingMarkets: '市场', lendingLoan: '借出币', lendingCollateral: '抵押物', lendingDeposits: '存款余额',
    lendingLoans: '借款余额', lendingUtilization: '利用率', lendingLltv: '清算线', lendingApr: '借款年化',
    lendingAwaitingAccrual: '待计息', lendingLoadingMarket: '市场状态读取中', lendingNoMarkets: '等待市场事件',
    lendingMarketId: '市场 ID', lendingActor: '操作地址', lendingAmount: '金额', lendingContract: '借贷市场合约',
    lendingTotalSupply: '本时段存款', lendingTotalBorrow: '本时段借款', lendingTotalRepay: '本时段还款',
    lendingNetCollateral: '抵押净变化', lendingPeak: '最高利用率', lendingTop: '最活跃市场',
    lendingReport: '借贷行时段报告', lendingNotice: '借贷行只展示链上数据，不构成任何借贷建议。',
    lendingCounter: '第 {n} 柜台', lendingVault: '抵押保险柜',
  },
  en: {
    lendingSupply: 'Deposit', lendingWithdraw: 'Withdraw', lendingBorrow: 'Borrow', lendingRepay: 'Repay',
    lendingSupplyCollateral: 'Post collateral', lendingWithdrawCollateral: 'Withdraw collateral',
    lendingLiquidate: 'Liquidation', lendingAccrueInterest: 'Interest accrual',
    lendingMarkets: 'Markets', lendingLoan: 'Loan asset', lendingCollateral: 'Collateral', lendingDeposits: 'Deposited',
    lendingLoans: 'Borrowed', lendingUtilization: 'Utilization', lendingLltv: 'Liquidation threshold', lendingApr: 'Borrow APR',
    lendingAwaitingAccrual: 'Awaiting accrual', lendingLoadingMarket: 'Reading market state', lendingNoMarkets: 'Awaiting market activity',
    lendingMarketId: 'Market ID', lendingActor: 'Operator', lendingAmount: 'Amount', lendingContract: 'Lending market contract',
    lendingTotalSupply: 'Deposited this period', lendingTotalBorrow: 'Borrowed this period', lendingTotalRepay: 'Repaid this period',
    lendingNetCollateral: 'Net collateral', lendingPeak: 'Peak utilization', lendingTop: 'Most active market',
    lendingReport: 'Lending Hall period report', lendingNotice: 'Lending Hall displays on-chain data only and does not provide lending advice.',
    lendingCounter: 'Counter {n}', lendingVault: 'Collateral safe',
  },
});
