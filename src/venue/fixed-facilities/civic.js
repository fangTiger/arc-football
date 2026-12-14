// 坐标依次为设施中心与拾取尺寸。
import { facility } from '../fixed-facilities.js';

export default {
  post: [
    facility('sorting', 1, ['分拣台', 'Sorting bench'], ['分拣台将邮件按币种与流转类型归类。', 'The bench sorts mail by currency and transfer type.'], [-1.63, .62, 2.08, 4.62, 1.24, 1.96]),
    facility('sacks', 1, ['币种信袋', 'Currency sacks'], ['信袋对应流转图里的各币种归组。', 'The sacks correspond to the currency groups in the flow view.'],
      ...[-2, -1, 0, 1, 2].flatMap(i => {
        const x = -.27 + i * 1.48;
        return [[x, 1.82, -2.04, 1.23, 1.12, .91], [x, 2.48, -1.44, 1.09, .29, .08]];
      })),
    facility('accounts', 0, ['新开户窗口', 'New account window'], ['首次见到的收件账户由这组信格接收。', 'These slots receive mail for newly observed recipients.'], [-4.6, 3.98, -4.06, 3.4, .66, .12], [-4.6, 1.77, -4.27, 3.49, 2.34, .24]),
    facility('postage', 2, ['邮资表', 'Postage board'], ['邮资表介绍大厅的业务分类，后台账册显示对应统计。', 'The postage board explains service categories. See the counter ledger for totals.'], [6.96, 3.83, -5.856, 2.61, 1.6, .10]),
  ],
  apartments: [
    facility('windows', 0, ['住户窗灯', 'Apartment windows'], ['窗灯的变化表示观察到的账户活动。', 'Changes in the windows show observed account activity.'], [0, 15, 5.60, 29, 17, .10]),
    facility('lobby', 0, ['公寓大堂', 'Apartment lobby'], ['大堂是进出楼栋的入口，流水显示住户近期活动。', 'The lobby is the building entrance. The feed shows recent resident activity.'], [0, 2.63, 8.13, 21, 4.84, .25]),
    facility('shelter', 0, ['公交候车亭', 'Bus shelter'], ['候车亭沿街设置，标出大堂前的抵达路线。', 'The shelter marks the arrival route along the street.'], [-19.42, 1.57, 10.43, 5.55, 2.9, .8]),
  ],
  council: [
    facility('board', 0, ['议事读数牌', 'Council board'], ['中央读数牌显示议事厅观测到的最新区块。', 'The central board shows the latest block observed by the council.'], [0, 1.89, 3.08, 5.5, 2.19, .18]),
    facility('rostrum', 0, ['议事槌台', 'Gavel dais'], ['议事槌从这里出发，为新观察到的区块点亮席位。', 'The gavel leaves the dais to mark the seat for a newly observed block.'], [0, 3.19, 0, 5.32, .24, 5.32]),
    facility('seats', 1, ['提议者席位', 'Proposer seats'], ['席位表汇总本时段观察到的区块提议者。', 'The seat list summarizes observed proposers for the current period.'], ...Array.from({ length: 24 }, (_, i) => {
      const angle = i * Math.PI / 12;
      return [Math.sin(angle) * 8.18, 2.15, Math.cos(angle) * 8.18, 1.95, .82, .48];
    })),
  ],
  cinema: [
    facility('screen', 0, ['放映银幕', 'Projection screen'], ['银幕播放节目单中选定的剧集。', 'The screen shows the episode selected in the program.'], [0, 9.72, -15.26, 29.6, 16.65, 1.02]),
    facility('seating', 0, ['观众席', 'Audience seating'], ['阶梯座席面向银幕，可在节目单中选片。', 'The tiered seats face the screen. Choose a film in the program.'], ...Array.from({ length: 11 }, (_, row) =>
      [-8.9, 8.9].map(x => [x, (row + 1) * .31 + .7, -5.8 + row * 1.56, 13.9, 1.3, 1.2])).flat()),
    facility('stage', 0, ['舞台介绍台', 'Stage introduction stand'], ['开场介绍在银幕两侧进行，节目单提供分集导览。', 'The stage hosts introduce the show. The program lists individual episodes.'], ...[-16.35, 16.35].map(x => [x, 2.18, -12.05, 2.13, 3.14, 1.57])),
  ],
  newsstand: [
    facility('ticker', 0, ['新闻跑马灯', 'Headline ticker'], ['跑马灯滚动播放当前的即时新闻标题。', 'The ticker scrolls headlines from the live news feed.'], [0, 3.63, 2.137, 7.4, .43, .12]),
    facility('shelves', 0, ['报刊陈列架', 'Newspaper racks'], ['陈列架标记即时新闻入口，列表提供可阅读的报道。', 'The racks lead to the current list of readable news stories.'], ...[-2.56, 2.56].map(x => [x, 1.64, 1.60, 1.96, 2.72, .38])),
    facility('counter', 1, ['报刊服务台', 'News counter'], ['服务台的官方入口集合发布方链接。', 'The counter points to the official publisher links.'], [0, .83, 1.49, 3.18, 1.27, .68]),
  ],
  agents: [
    facility('archive', 0, ['代理档案墙', 'Agent archive'], ['档案墙归集已观察到的代理注册记录。', 'The archive collects observed agent registrations.'], [-8.62, 6.08, -6.66, 7.8, .67, .12]),
    facility('board', 0, ['事务所公告牌', 'Office board'], ['公告牌汇总事务所本时段的登记读数。', 'The board summarizes registrations for the current period.'], [4.35, 5.98, -5.50, 10.95, 1.47, .08]),
    facility('windows', 0, ['登记窗口', 'Registration windows'], ['登记窗口将代理登记和评分事件演成柜台业务。', 'These windows stage agent registration and scoring as counter service.'], ...[-1.5, 4.4, 10.3].map(x => [x, 4.53, -5.32, 3.7, .56, .1])),
  ],
};
