import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    dockAdd: '加流动性', dockRemove: '撤流动性', dockNet: '净箱数', dockBusiest: '最忙交易池',
    dockYard: '堆场', dockOther: '其他', dockOpen: '空置', dockPair: '交易对', dockVersion: '版本',
    dockPool: '交易池', dockOwner: '操作地址', dockDirection: '方向', dockAdded: '加', dockRemoved: '撤',
    dockZoneCounts: '加 {add} · 撤 {remove} · 净 {net}',
    dockUnknownDecimals: '未知精度', dockShed: '流动性码头',
    dockLegendAdd: '彩色箱 = 加流动性', dockLegendRemove: '红纹箱 = 撤流动性',
    dockLegendDetail: '每个箱子是一笔，点击看详情',
    dockNotice: '流动性是存进交易池、供别人兑换的两种代币。存入叫加流动性，取回叫撤流动性。这里只展示链上记录，不构成任何建议。',
  },
  en: {
    dockAdd: 'Add liquidity', dockRemove: 'Remove liquidity', dockNet: 'Net containers', dockBusiest: 'Busiest pool',
    dockYard: 'Yard', dockOther: 'Other', dockOpen: 'Vacant', dockPair: 'Pair', dockVersion: 'Version',
    dockPool: 'Pool', dockOwner: 'Operator', dockDirection: 'Direction', dockAdded: 'Adds', dockRemoved: 'Removals',
    dockZoneCounts: 'Add {add} · Remove {remove} · Net {net}',
    dockUnknownDecimals: 'Unknown decimals', dockShed: 'Liquidity Dock',
    dockLegendAdd: 'Colored containers = Add liquidity', dockLegendRemove: 'Red-striped containers = Remove liquidity',
    dockLegendDetail: 'One event per container. Click for details.',
    dockNotice: 'Liquidity is two tokens deposited into a pool for others to swap. Depositing adds liquidity. Withdrawing removes it. This display shows on-chain records and offers no advice.',
  },
});
