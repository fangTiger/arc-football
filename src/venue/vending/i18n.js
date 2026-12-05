import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    vdPeriod: '第 {n} 时段', vdSales: '售出次数', vdRevenue: '营业额', vdCustomers: '独立顾客', vdHot: '最热机器',
    vdInterval: '平均间隔', vdSeconds: '{n} 秒', vdRemaining: '剩余时间', vdFeed: '交易流水',
    vdMachines: '机器详情', vdMachine: '售货机 {n}', vdMisc: '杂货机', vdSold: '本时段售出 {n}',
    vdSince: '距上一单 {n} 分钟', vdWaiting: '本页尚无交易', vdPrice: '疑似按次计费',
    vdRegular: '熟客（第 {n} 次）', vdDetail: '授权代付', vdPayer: '付款方', vdPayee: '收款方',
    vdAmount: '金额', vdNonce: 'Nonce', vdRunner: '代发方', vdGeneric: '通用跑腿员', vdTx: '交易哈希',
    vdReason: '授权人与同笔 USDC 转账付款方一致',
    vdNote: 'EIP-3009 授权代付，常见于 x402；无法判断付款方是人、脚本还是 AI；Gateway 批量结算的小额支付看不到单笔',
    vdReceipt: '营业小票', vdDisclaimer: '个人实验 · 非官方作品 · 只读公开链上数据', vdRoll: '营业时段结束 · 查看小票', vdRanking: '机器销量排行',
    vdPrices: '价位分布', vdOtherPrices: '其他价位', vdTopCustomer: '最常客', vdNew: '新顾客数',
    vdComposition: '顾客构成', vdRegulars: '熟客', vdOthers: '其他顾客', vdRecent: '最近交易',
    vdFollow: '镜头跟随', vdIncomplete: '回填不完整', vdLimit: '0 条 · 回填未完整取回',
    vdNoSales: '0 条 · 未发现留存前的近期授权代付', vdLoading: '正在读取近期流水…', vdError: '0 条 · 回填读取失败',
  },
  en: {
    vdPeriod: 'Period {n}', vdSales: 'Sales', vdRevenue: 'Revenue', vdCustomers: 'Unique customers', vdHot: 'Top machine',
    vdInterval: 'Mean interval', vdSeconds: '{n} sec', vdRemaining: 'Time left', vdFeed: 'Sales log',
    vdMachines: 'Machine details', vdMachine: 'Machine {n}', vdMisc: 'General goods', vdSold: '{n} sold this hour',
    vdSince: 'Last sale {n} min ago', vdWaiting: 'Waiting for first sale', vdPrice: 'Likely pay-per-use',
    vdRegular: 'Regular (visit {n})', vdDetail: 'Authorized payment', vdPayer: 'Payer', vdPayee: 'Payee',
    vdAmount: 'Amount', vdNonce: 'Nonce', vdRunner: 'Relayer', vdGeneric: 'Generic runner', vdTx: 'Transaction hash',
    vdReason: 'The authorizer matches the USDC sender in this transaction',
    vdNote: 'EIP-3009 authorized payment, often seen with x402. The payer could be a person, a script or AI. Individual micropayments within Gateway batch settlements are not visible.',
    vdReceipt: 'Sales receipt', vdDisclaimer: 'Personal experiment · Unofficial · Public chain data only', vdRoll: 'Hour closed · View receipt', vdRanking: 'Machine sales ranking',
    vdPrices: 'Price distribution', vdOtherPrices: 'Other prices', vdTopCustomer: 'Most frequent', vdNew: 'New customers',
    vdComposition: 'Customer mix', vdRegulars: 'Regulars', vdOthers: 'Other customers', vdRecent: 'Recent sales',
    vdFollow: 'Follow camera', vdIncomplete: 'Backfill incomplete', vdLimit: '0 sales · Backfill incomplete',
    vdNoSales: '0 sales · No earlier authorized payments found', vdLoading: 'Loading recent sales…', vdError: '0 sales · Backfill failed',
  },
});
