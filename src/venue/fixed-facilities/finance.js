// 坐标依次为设施中心与拾取尺寸。
import { facility } from '../fixed-facilities.js';

export default {
  fx: [
    facility('rates', 1, ['汇率牌', 'Rate board'], ['翻牌记录 EURC 对 USDC 的最新成交读数。', 'The flip board shows the latest EURC to USDC trade.'], [-2.2, 5.21, -3.58, 10.6, 3.05, .08]),
    facility('counters', 2, ['汇兑柜台', 'Exchange counters'], ['各柜台展示汇兑结算的步骤与席位。', 'The counters represent settlement steps and seats.'], ...[-7.2, -3.85, -.5, 2.85].flatMap(x => [[x, .68, .57, 3.02, 1.17, .22], [x, 2.1, -.46, 2.88, 2.32, .07]])),
    facility('euro', 2, ['欧元窗口', 'Euro window'], ['欧元业务从这扇窗口递交，席位图册记录各席的凭条。', 'This window handles euro business. The seat atlas lists slips from each seat.'], [6.9, 4.41, -3.22, 3.24, .55, .07], [6.9, 1.9, -5.98, 2.6, 3.55, .1]),
  ],
  exchange: [
    facility('quotes', 1, ['主行情墙', 'Quote wall'], ['行情墙汇总已观测币对的最新报价。', 'The quote wall summarizes the latest observed pair prices.'], [-2.65, 9.2, -16.25, 22.1, 9.7, .5]),
    facility('listings', 2, ['新上币栏', 'New listings'], ['上新栏收录近期新识别的链上池子。', 'The listings column records recently identified onchain pools.'], [11.2, 9.2, -15.75, 5.2, 9.7, .32]),
    facility('channels', 3, ['交易渠道屏', 'Trading channels'], ['屏幕按协议和入口汇总交易来源。', 'This screen groups trades by protocol and entry point.'], [17.7, 9.2, -7.5, .75, 9.7, 17.4]),
    facility('bell', 0, ['开市钟', 'Opening bell'], ['大额交易会触发钟声，流水记录对应成交。', 'Large trades ring the bell and appear in the trade feed.'], [0, 3.56, -5.07, 1.4, 1.16, 1.4]),
  ],
  gold: [
    facility('prices', 0, ['黄金价牌', 'Gold price board'], ['价牌汇总 clxBTC 当前时段的开、高、低、收读数。', 'The board shows the current period’s clxBTC open, high, low and close.'], [0, 5.15, -5.34, 9.5, 3.08, .2]),
    facility('scale', 0, ['称重柜台', 'Weighing counter'], ['柜台的秤把本时段的链上活动演成称重动作。', 'The counter scale turns onchain activity into weighing gestures.'], [0, 1.18, 1.7, 5.6, 2.3, 1.75]),
    facility('cases', 0, ['金条展柜', 'Bullion cases'], ['两侧陈列金条，成交读数在流水中查看。', 'Both cases display bullion. The feed lists observed trades.'], ...[-7.7, 7.7].map(x => [x, 1.25, 1.9, 4.75, 2.46, 1.68])),
    facility('furnace', 0, ['熔炉', 'Furnace'], ['熔炉演示代币销毁，详情收录在流水。', 'The furnace illustrates token burns recorded in the activity feed.'], [4.88, 1.62, -2.51, 3.1, 2.72, 1.45]),
  ],
  lending: [
    ...[[-8, 'left', '左侧'], [0, 'center', '中间'], [8, 'right', '右侧']].map(([x, key, side]) =>
      facility(key, 1, [side + '借贷柜台', 'Lending counter · ' + key],
        ['柜台的水箱对照可用流动性与已借用量，市场页可查看读数。', 'The tank compares available liquidity with borrowed supply. See Markets for the figures.'],
        [x - .6, 2.5, -4.77, 3.45, 3.63, .13], [x - .6, 4.9, -4.78, 3.72, 1.18, .12], [x, .72, -2.1, 5.62, 1.43, 1.6])),
    facility('waiting', 1, ['候办档案台', 'Market archive'], ['候办区可以先查阅各市场的流动性与利用率。', 'The waiting area provides a guide to market liquidity and utilization.'], [14.32, 2.24, 3.28, .92, 4.38, 6.35]),
  ],
  vault: [
    facility('deposit', 0, ['存取窗口', 'Deposit window'], ['窗口接收存入与提取的业务记录。', 'The window handles observed deposits and withdrawals.'], [6.64, 4.28, -3.76, 3.48, .44, .045]),
    facility('dispatch', 1, ['押运窗口', 'Dispatch window'], ['押运区以车辆和路线展示对应业务。', 'The dispatch area shows the vehicles and routes for vault operations.'], [-8.22, 4.29, -5.88, 3.16, .51, .045]),
    facility('pneumatic', 0, ['气动收发管', 'Pneumatic dispatch'], ['气动管运送本时段业务的凭据。', 'The pneumatic tube carries receipts for vault activity.'], [-5.03, 6.20, -4.97, 1.79, .38, .07]),
  ],
  mint: [
    facility('dial', 1, ['净发行表', 'Net issuance gauge'], ['表盘显示铸造与销毁相抵后的净发行量。', 'The gauge shows net issuance after mints and burns are offset.'], [-1.5, 10.6, -20.995, 6.1, 6.1, .05]),
    facility('board', 0, ['班次黑板', 'Shift board'], ['黑板记下本班次的铸造与销毁。', 'The board summarizes mints and burns for the shift.'], [-4.6, 3.2, -11.19, 4.45, 2.22, .07]),
    facility('ticker', 0, ['发行走字条', 'Issuance ticker'], ['走字条播报近期观察到的发行事件。', 'The ticker summarizes recently observed issuance events.'], [-1, 6.2, -21.94, 22, .96, .05]),
  ],
};
