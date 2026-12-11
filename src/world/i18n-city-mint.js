import { registerTranslations } from '../i18n.js';

registerTranslations({
  en: {
    mintShift: 'Period {n}', mintMinted: 'Minted', mintBurned: 'Burned', mintNet: 'Net issuance',
    mintPageNet: 'Page net issuance', mintRemaining: 'Time left', mintChart: 'Net issuance curve',
    mintPress: 'Mint', mintFurnace: 'Burn', mintAmount: 'Amount', mintToken: 'Token', mintKind: 'Type',
    mintPressDetail: 'Mint detail', mintBurnDetail: 'Burn detail',
    mintRecipient: 'Recipient', mintSender: 'Burned from', mintMinter: 'Minter',
    mintUnknown: 'Unknown minter #{n}', mintCheck: 'Zero-address transfer check',
    mintChecked: 'Matched', mintUnchecked: 'Unverified', mintCause: 'Cause', mintLog: 'Log #{n}',
    mintFollow: 'Camera follow', mintNoBatch: 'Waiting for the first batch', mintSince: '{n}s since the last batch',
    mintReportLink: 'Period {n} ended · View report', mintMerged: 'Rapid cycle combined {n} actions', mintFlameFormula: '{formula} m',
    'mintReason-pending': 'Pending', 'mintReason-backfill': 'Unidentified (backfill)', 'mintReason-other': 'Other', 'mintReason-cctp-in': 'Bridge deposit',
    'mintReason-cctp-out': 'Bridge withdrawal', 'mintReason-gateway-in': 'Treasury allocation',
    'mintReason-gateway-out': 'Treasury withdrawal',
  },
  zh: {
    mintShift: '第 {n} 时段', mintMinted: '铸造额', mintBurned: '销毁额', mintNet: '净发行',
    mintPageNet: '本页累计净发行', mintRemaining: '时段剩余', mintChart: '净发行曲线',
    mintPress: '铸造', mintFurnace: '销毁', mintAmount: '金额', mintToken: '代币', mintKind: '类型',
    mintPressDetail: '铸造详情', mintBurnDetail: '销毁详情',
    mintRecipient: '接收方', mintSender: '销毁方', mintMinter: '铸造方',
    mintUnknown: '未知铸造方 #{n}', mintCheck: '零地址转账交叉校验',
    mintChecked: '一致', mintUnchecked: '未校验', mintCause: '原因', mintLog: '日志 #{n}',
    mintFollow: '镜头跟随', mintNoBatch: '等待首炉', mintSince: '距上一炉 {n} 秒',
    mintReportLink: '第 {n} 时段结束 · 查看时段报表', mintMerged: '连冲合并 {n} 个动作', mintFlameFormula: '{formula} 米',
    'mintReason-pending': '待识别', 'mintReason-backfill': '未识别（回填）', 'mintReason-other': '其他', 'mintReason-cctp-in': '跨链入城',
    'mintReason-cctp-out': '跨链出城', 'mintReason-gateway-in': '金库调拨', 'mintReason-gateway-out': '金库转出',
  },
});
