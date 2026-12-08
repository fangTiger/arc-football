## 1. 数据
- [x] 1.1 dock/filters.js：三类 topic、解析、零流动性过滤、mapSample
- [x] 1.2 bazaar/pairs.js：回执推交易对的流动性版本（含净金额）；V4 回执限速与分区优先补查队列，V3 查询额度恢复后重试
- [x] 1.3 dock/rules.js：状态、分区排序、加撤双堆、净值、时段汇总；config.js 实时与回填预算

## 2. 场景与 HUD
- [x] 2.1 dock/scene.js：沿轨行走的岸桥、货轮与堆场布景、双语名牌、跨运车 ambient 与各分区调试统计
- [x] 2.2 起重机动作队列与节流；彩色箱与空箱框拾取
- [x] 2.3 dock/hud.js、copy.js、style.css：记分牌、流水、堆场分页、详情、说明以及币对补查后的各视图刷新

## 3. 接入
- [x] 3.1 registry、catalog、places、controls、readouts、city.js、i18n、sound、city-samples
- [x] 3.2 anatomy：加减流动性步骤归入 dock
- [x] 3.3 双堆、限速排队与币对补全单测（用 tests/fixtures/dock）

## 4. 验收
- [x] 4.1 1440×900 高档截图与预算
- [x] 4.2 主网短时观察（回填、实时动作、详情）
- [x] 4.3 地图入口截图
