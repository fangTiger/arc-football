// 坐标依次为设施中心与拾取尺寸。
import { facility } from '../fixed-facilities.js';

export default {
  bazaar: [
    facility('gate', 1, ['夜市牌楼', 'Market gate'], ['牌楼下的摊位按近期的池子活动排布。', 'Stalls beyond the gate are arranged by recent pool activity.'], [0, 6.3, -26.44, 8.8, 1.65, .08]),
    facility('grill', 1, ['夜宵摊', 'Grill stall'], ['备餐台旁是随成交开张的交易摊位。', 'Trading stalls open beside the grill as swaps come in.'], [-5.07, .78, 7.72, 1.25, 1.4, 1.48]),
    facility('dessert', 1, ['糖水摊', 'Dessert stall'], ['糖水摊沿街营业，摊位页可查看附近交易摊的币对。', 'The stall list shows trading pairs served along this street.'], [4.99, .78, 7.3, 1.25, 1.4, 1.48]),
  ],
  launchpad: [
    facility('leaderboard', 1, ['今日发射榜', 'Launch leaderboard'], ['榜单收录本地今日观察到的发射记录。', 'The board lists launches observed today in local time.'], [.18, 5.75, -5.31, 10.32, 2.24, .10]),
    facility('platform', 0, ['发射盘', 'Launch pad'], ['发现新发行时，火箭从发射盘升空。', 'A rocket lifts off here when a new launch is observed.'], [-5.77, .43, 1.05, 2.83, .62, 2.83], [-5.77, 4.89, .24, 3.05, .46, .10]),
    facility('rack', 1, ['停放架', 'Rocket berths'], ['火箭停放架对应发射榜当前展示的项目。', 'The berths correspond to launches shown on the current board.'], [.18, .49, -3.86, 10.5, .72, 2.12]),
    facility('control', 0, ['发射控制台', 'Launch controls'], ['控制台记录发射流程，流水展示观测到的发射动作。', 'The controls stage the sequence. Observed launches appear in the feed.'], [-9.32, .84, -1.64, 2.2, 1.48, 1.13], [7.41, .84, -1.64, 2.2, 1.48, 1.13], [.18, 3.26, -5.31, 9.62, 1.66, .10]),
  ],
  gallery: [
    facility('rooms', 1, ['展厅额板', 'Exhibition rooms'], ['展厅按系列排列，展厅页汇总该系列的作品。', 'Rooms are grouped by collection, with works listed in the exhibition tab.'], ...[-2, -1, 0, 1, 2].map(i => [i * 6.18, 5.79, -8 + i * i * 1.18, 5.44, 1.01, 1.96])),
    facility('guide', 1, ['展厅导览台', 'Gallery guide'], ['导览台提供展厅分区和当前展品索引。', 'The guide links to exhibition rooms and their current works.'], [-4.55, .86, 10.7, 3.15, 1.72, 1.35]),
    facility('display', 1, ['立体习作展柜', 'Sculpture display'], ['这件习作为驻场陈设，链上作品可在展厅页查看。', 'This is a permanent study. See the exhibition rooms for onchain works.'], [6.57, 1.33, 9.18, 2.31, 2.61, 1.32]),
    facility('bronze', 1, ['铜构展台', 'Bronze study'], ['窗边的铜构是驻场习作，展厅页提供链上藏品索引。', 'The bronze sculpture is a permanent study. The exhibition tab lists onchain works.'], [13.7, 1.16, 10.10, 2.65, 2.33, 1.72]),
  ],
  arcade: [
    facility('marquee', 0, ['最高分霓虹牌', 'High score marquee'], ['霓虹牌标记街机主排，列表可查看当前可玩的游戏。', 'The marquee marks the main row. See the cabinet list for available games.'], [-.7, 4.015, -5.60, 5.55, .86, .12]),
    facility('tokens', 0, ['兑币机', 'Token machine'], ['兑币机是场内陈设，游戏从街机列表进入。', 'The token machine is part of the room. Games open from the cabinet list.'], [-10.265, 1.26, .02, 1.23, 2.52, 1.2]),
    facility('hockey', 0, ['空气曲棍球桌', 'Air hockey table'], ['这张球桌是休息区陈设，街机列表收录可玩的机台。', 'This table furnishes the lounge. Playable machines are in the cabinet list.'], [4.38, .92, 5.07, 2.75, .62, 1.8]),
  ],
  keys: [
    facility('machine', 0, ['刻钥机', 'Key cutter'], ['授权记录在柜台演成刻钥动作。', 'Approval events are staged as key cutting at the bench.'], [-7.35, 1.66, -1.18, 2.5, 1.82, 2]),
    facility('ranking', 1, ['授权榜', 'Spender board'], ['墙上榜单汇总本时段授权次数较多的地址。', 'The board ranks addresses by approvals observed this period.'], [-2.9, 4.95, -3.01, 1.91, .41, .08]),
    facility('recycling', 0, ['钥匙回收箱', 'Key recycling bin'], ['回收箱演示已清零的授权。', 'The bin represents approvals that have been reset to zero.'], [2.68, .94, 1.29, 1.35, 1.62, 1.64]),
  ],
  vending: [
    facility('front-row', 1, ['巷口售货机', 'Entrance machines'], ['机身对应机器页中的不同支付通道。', 'Each cabinet represents a payment channel in the Machines tab.'], [3.55, 1.4, 4.8, 1.68, 2.8, 1.18], [-4.35, 1.4, 3.8, 1.68, 2.8, 1.18]),
    facility('courtyard', 1, ['内院售货机', 'Courtyard machine'], ['内院售货机等待对应通道的新付款。', 'The courtyard cabinet waits for payments in its channel.'], [4.7, 1.4, -8.2, 1.68, 2.8, 1.18]),
    facility('stairs', 1, ['台阶售货机', 'Upper landing machine'], ['台阶上的售货机对应独立的支付设备。', 'The upper landing cabinet represents a separate payment device.'], [-4.95, 2.52, -10.65, 1.68, 2.8, 1.18]),
  ],
};
