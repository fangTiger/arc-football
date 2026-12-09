import { registerTranslations } from '../../i18n.js';

const entries = {
  vaultDay: ['The Vault · Period {n}', '金库 · 第 {n} 时段'],
  vaultDeposit: ['Deposit', '存入'], vaultWithdraw: ['Transfer out', '转出'],
  vaultCredit: ['Mint in', '铸入'], vaultBatch: ['Batch processed', '批处理'],
  vaultIn: ['Deposited', '存入额'], vaultOut: ['Transferred out', '转出额'],
  vaultNet: ['Net inflow', '净流入'], vaultHot: ['Top destination', '最热目的域'],
  vaultBatches: ['Batches', '批次数'], vaultLeft: ['Time left', '时段剩余'],
  vaultFeed: ['Ledger', '流水'], vaultFlow: ['Domain flows', '域流向'],
  vaultPairs: ['Mint pairs', '造币厂配对'], vaultUnpaired: ['Unpaired', '未配对'],
  vaultPaired: ['Paired', '已配对'], vaultMint: ['Mint', '铸造'], vaultBurn: ['Burn', '销毁'],
  vaultSteps: ['Vault transaction', '金库业务明细'], vaultType: ['Event', '事件'], vaultAmounts: ['Amounts', '金额'], vaultResult: ['Result', '结果'],
  vaultDepositor: ['Depositor', '存款人'], vaultSender: ['Sender', '付款方'],
  vaultRecipient: ['Recipient', '接收方'], vaultToken: ['Token', '代币'], vaultFee: ['Fee', '手续费'],
  vaultDomain: ['Domain {n}', '域 {n}'], vaultSource: ['Source domain', '来源域'],
  vaultDestination: ['Destination domain', '目的域'], vaultSources: ['Sources', '来源链'],
  vaultDestinations: ['Destinations', '目的域'], vaultOther: ['Other domains', '其他域'],
  vaultHash: ['Batch hash', '批次哈希'], vaultRawTopic: ['Raw field topic[2]', '原始字段 topic[2]'],
  vaultUnverified: ['Field role unverified', '字段含义待核实'],
  vaultNote: [
    'Gateway unified balance (public contracts). Deposits can fund USDC minting across supported chains. This display reads public Arc logs and is independently operated.',
    'Gateway 统一余额（公开合约）。存入的 USDC 可用于在支持的链上铸入。此处由独立项目展示 Arc 公开日志。',
  ],
  vaultDocs: ['Gateway documentation ↗', 'Gateway 官方文档 ↗'],
  vaultReport: ['Vault Daily Report', '金库日报'], vaultRollover: ['Period ended · View Vault Daily Report', '时段结束 · 查看金库日报'],
  vaultMaxIn: ['Largest deposit', '最大存入'], vaultMaxOut: ['Largest transfer', '最大转出'],
  vaultNonUsdc: ['Non-USDC entries', '非 USDC 笔数'], vaultFollow: ['Follow the action', '镜头跟随'],
  vaultLoading: ['Reading recent public logs…', '正在读取近期公开日志…'],
  vaultLimited: ['Backfill reached its byte limit', '回填已达到字节上限'],
  vaultBackfillError: ['Recent logs unavailable', '近期日志读取失败'],
  vaultIdle: ['Last entry {n} min ago', '距上一笔 {n} 分钟'],
  vaultNoEntry: ['No activity observed', '尚无流水'],
  vaultNoRecent: ['No Vault entries observed in the last 30 minutes', '最近 30 分钟未观测到金库流水'],
  vaultHours: ['OPENING HOURS', '营业时间'],
  vaultWindow: ['DEPOSIT WINDOWS', '存款窗口'],
  vaultPneumatics: ['PNEUMATIC TRANSFER', '气动传送'],
  vaultDispatch: ['ARMORED DISPATCH', '运钞通道'],
};

registerTranslations(Object.fromEntries(['en', 'zh'].map((lang, index) =>
  [lang, Object.fromEntries(Object.entries(entries).map(([key, values]) => [key, values[index]]))])));
