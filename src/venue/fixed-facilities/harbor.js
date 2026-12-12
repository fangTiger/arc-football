// 坐标依次为设施中心与拾取尺寸。
import { facility } from '../fixed-facilities.js';

export default {
  workshop: [
    facility('bench', 0, ['装配调试台', 'Assembly bench'], ['合约部署和升级在此演成装配与调试流程。', 'Contract deployments and upgrades are staged here as assembly work.'], [-1.9, .72, 1.3, 4.64, 1.42, 2.38]),
    facility('rack', 0, ['上架层架', 'Deployment rack'], ['已部署的模块在此上架，完整记录保留在流水。', 'Deployed modules are shelved here and recorded in the activity feed.'], [5.18, 2.32, -3.69, 8.58, 4.65, .97]),
    facility('authorization', 0, ['授权工作台', 'Authorization station'], ['这里演示代理合约的授权操作。', 'This station illustrates proxy contract authorization.'], [7.68, 1.11, 5.3, 2.55, 1.41, 1.1]),
    facility('parts', 0, ['零件架', 'Parts shelves'], ['零件架为装配工位备料，部署记录在流水中查看。', 'These shelves supply the assembly bench. Deployments are listed in the feed.'], [-9.05, 1.98, -1.94, 3.21, 3.96, 1.47]),
    facility('diagnostics', 0, ['检测柜', 'Diagnostics cabinets'], ['检测柜陈列装配图纸与仪表，观测到的部署和升级在流水中查看。', 'The cabinets hold assembly diagrams and instruments. See the feed for observed deployments and upgrades.'], [13.22, 2.8, 3.15, .43, 5.40, 6.55]),
  ],
  dock: [
    facility('crane', 1, ['岸桥', 'Gantry crane'], ['岸桥把代表流动性变化的箱体搬进或搬出堆区。', 'The crane moves containers representing liquidity additions and removals.'], [9.1, 11.1, 1.4, 28.8, 1.76, 1.2], [22.8, 5.38, .1, 1.58, 10.2, 2.5]),
    facility('yard', 1, ['堆区标牌', 'Yard signs'], ['标牌汇总当前时段各堆区的新增、撤出和净值。', 'The signs summarize additions, removals and net changes by yard zone.'], ...[[2, 6.65], [9.75, 6.65], [17.5, -.85], [9.75, -.85], [2, -.85], [4.1, -8.35], [14.65, -8.35]].map(([x, z], i) => [x + .18, i < 2 ? 1.25 : 1.9, z + 3.36, 6.15, 1.55, .39])),
    facility('watch', 0, ['港务值班室', 'Port watch office'], ['值班室记录本时段看到的流动性事件。', 'The watch office tracks observed liquidity events for the period.'], [20.4, 1.4, -12.2, 4.38, 2.8, 1.5]),
  ],
  lighthouse: [
    // 灯塔使用灯室局部坐标，随城市场景借用和归还。
    facility('lens', 2, ['菲涅尔透镜', 'Fresnel lens'], ['透镜用光色区分金额档位，观察图显示光束落点。', 'Lens colors indicate transfer tiers. The flow view shows where beams land.'], [0, 2.50, 0, 2.40, 2.4, 2.40]),
    facility('chart', 2, ['海图台', 'Chart table'], ['海图对照灯塔观察到的资金去向。', 'The chart traces the destinations observed from the lighthouse.'], [2.44, .92, .42, 1.52, .66, .83]),
    facility('logbook', 0, ['航海日志', 'Watch log'], ['日志按时段记录达到灯塔观测门槛的转账。', 'The log records transfers that meet the lighthouse threshold.'], [.1, 1.48, 2.74, 1.49, .78, 1.03]),
    facility('radio', 1, ['无线电台', 'Watch radio'], ['电台指示当前观察信号，图鉴列出可识别的大额流动。', 'The radio indicates the active signal. The atlas catalogs observed large transfers.'], [-1.84, 1.85, 2.85, .97, .59, .80]),
  ],
  bridge: [
    facility('canopy', 1, ['跨链桥收费站', 'Bridge toll plaza'], ['站牌标记出入桥口，航线图汇总各路线通行量。', 'The toll plaza marks bridge entrances. The route map summarizes traffic by route.'], [0, 7.19, 3.01, 19.2, 2.45, .1]),
    facility('routes', 1, ['路线控制室', 'Route control room'], ['控制室汇总跨链车辆的方向与目的网络。', 'The control room tracks crossing directions and destination networks.'], [-24.5, 3, 5.35, 12.7, 5.6, .55]),
    facility('booths', 0, ['收费亭', 'Toll booths'], ['通过收费亭的车辆对应跨链流水中的单笔行程。', 'Vehicles passing the booths correspond to trips in the bridge feed.'], ...[-9.6, -3.2, 3.2, 9.6].map(x => [x, .92, -.42, 1.22, 1.75, 1.67])),
  ],
};
