export const TWELVE = [
  ['tree', '梨树上的山鹑', 'A partridge in a pear tree', 'USDC 转账点亮树灯', 'USDC transfers light the tree'],
  ['bridge', '两只斑鸠', 'Two turtle doves', '跨入与跨出', 'Inbound and outbound bridge transfers'],
  ['fx', '三只法国母鸡', 'Three French hens', '录单、交付与结算', 'Trade recording, delivery and settlement'],
  ['post', '四只鸣鸟', 'Four calling birds', '欧元、美元、英镑及其他邮袋', 'EUR, USD, GBP and other mailbags'],
  ['gold', '五只金环', 'Five gold rings', '已观测 cirBTC 成交', 'Observed cirBTC trades'],
  ['mint', '六只下蛋的鹅', 'Six geese a-laying', '每次铸币留下一颗金蛋', 'Each mint brings out a gold egg'],
  ['dock', '七只游水的天鹅', 'Seven swans a-swimming', '港口流动性活动', 'Harbor liquidity activity'],
  ['vending', '八只奶桶', 'Eight maids a-milking', 'x402 付款依次装满奶桶', 'x402 payments fill the pails'],
  ['tree', '九位舞者', 'Nine ladies dancing', '一分钟内的独立转账地址', 'Distinct transfer addresses in one minute'],
  ['launchpad', '十位跳跃的领主', 'Ten lords a-leaping', '代币发射', 'Token launches'],
  ['council', '十一位风笛手', 'Eleven pipers piping', 'Arc 出块节奏', 'Arc block cadence'],
  ['clock', '十二位鼓手', 'Twelve drummers drumming', '每十二块一轮滚奏', 'One drum roll every twelve blocks'],
].map(([place, zh, en, sourceZh, sourceEn]) => ({ place, zh, en, sourceZh, sourceEn }));

// -1 表示按事件序号轮流点亮，固定索引表示事件各自的轨道。
export function twelveEvent(day, { kind, payload = {} }) {
  switch (day) {
    case 1: if (kind === 'usdc.transfer') return 0; break;
    case 2: if (kind === 'bridge' && ['in', 'out'].includes(payload.direction)) return Number(payload.direction === 'out'); break;
    case 3: return { 'fx.step1': 0, 'fx.step2': 1, 'fx.step3': 1, 'fx.settle': 2 }[kind];
    case 4: if (kind === 'post') return ['EUR', 'USD', 'GBP'].indexOf(payload.currency) < 0 ? 3 : ['EUR', 'USD', 'GBP'].indexOf(payload.currency); break;
    case 5: if (kind === 'gold') return -1; break;
    case 6: if (kind === 'mint') return -1; break;
    case 7: if (kind === 'dock') return -1; break;
    case 8: if (kind === 'x402') return -1; break;
    case 9: if (kind === 'usdc.transfer') return -1; break;
    case 10: if (kind === 'launch') return -1; break;
    case 11: if (kind === 'block') return -1; break;
    case 12: if (kind === 'block' && payload.height % 12 === 0) return -1; break;
  }
}
