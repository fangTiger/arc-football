import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    workshopLaunch: '合约上线', workshopUpgrade: '代理升级', workshopEstablish: '所有权设立', workshopHandover: '所有权移交',
    workshopLaunchCount: '上线 {n} 个合约', workshopTodayLaunches: '今日上线（笔）', workshopTodayContracts: '今日新合约（个）',
    workshopHour: '最近一小时上线', workshopSince: '已回溯到 {time}', workshopSinceEstimate: '已回溯到约 {time}', workshopPartial: '回溯未完成，已读记录仍可查看。',
    workshopReading: '正在补读，已回溯到 {time}', workshopEmptyCoverage: '已覆盖区间暂无记录', workshopEmptyUnknown: '尚未读到本时段记录',
    workshopNotice: '只展示链上事件，不代表合约安全或可信。', workshopLast: '距上一次上线 {n} 分钟',
    workshopEvent: '事件类型', workshopTime: '区块时间', workshopAddress: '合约地址', workshopName: '验证合约名',
    workshopLookup: '正在查询…', workshopUnverified: '未验证', workshopOwner: '新所有者', workshopPreviousOwner: '原所有者',
    workshopImplementation: '实现地址', workshopReport: '工坊时段报告', workshopReportLaunches: '本时段上线',
    workshopReportContracts: '本时段新合约', workshopBench: '装配测试台', workshopRack: '上线架', workshopParts: '零件库',
    workshopIdle: '调试与巡检', workshopAssembly: '吊装与拼装', workshopTest: '通电检测', workshopMove: '移入上线架',
  },
  en: {
    workshopLaunch: 'Contract launch', workshopUpgrade: 'Proxy upgrades', workshopEstablish: 'Ownership established',
    workshopHandover: 'Ownership transferred', workshopLaunchCount: '{n} contracts launched', workshopTodayLaunches: 'Launch transactions today',
    workshopTodayContracts: 'New contracts today', workshopHour: 'Launches in the past hour', workshopSince: 'Read back to {time}', workshopSinceEstimate: 'Read back to about {time}',
    workshopPartial: 'History is incomplete. Loaded records remain available.',
    workshopReading: 'Reading history, now back to {time}', workshopEmptyCoverage: 'No records in the covered interval', workshopEmptyUnknown: 'No records loaded for this period yet',
    workshopNotice: 'On-chain events only. They do not establish contract safety or trustworthiness.',
    workshopLast: 'Last launch {n} min ago', workshopEvent: 'Event type', workshopTime: 'Block time',
    workshopAddress: 'Contract address', workshopName: 'Verified contract name', workshopLookup: 'Checking…',
    workshopUnverified: 'Unverified', workshopOwner: 'New owner', workshopPreviousOwner: 'Previous owner',
    workshopImplementation: 'Implementation', workshopReport: 'Workshop shift report',
    workshopReportLaunches: 'Launches this shift', workshopReportContracts: 'New contracts this shift',
    workshopBench: 'Assembly & test', workshopRack: 'Launch rack', workshopParts: 'Parts store',
    workshopIdle: 'Diagnostics & inspection', workshopAssembly: 'Lift & assemble', workshopTest: 'Power-on test',
    workshopMove: 'Move to rack',
  },
});
