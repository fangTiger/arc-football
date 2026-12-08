## 1. 数据
- [x] 1.1 council/source.js：最新区块头轮询（2 秒）、进场补读 40 个、跳块计数、字节记账
- [x] 1.2 council/rules.js：席位分配（≤24）、出块次数与占比、出块间隔、最长连续、时段报告

## 2. 场景与 HUD
- [x] 2.1 council/scene.js：圆形议事厅、席位、议事槌传递、中央大屏、交易数光柱
- [x] 2.2 council/hud.js、copy.js、style.css；环境声与木槌声（每秒最多一次）

## 3. 接入与测试
- [x] 3.1 registry、catalog、places、controls、readouts、city.js、i18n、sound
- [x] 3.2 单测：轮询与跳块、席位分配上限、统计、报告、地址不配名
- [x] 3.3 e2e-city 用例与 1440×900 高档截图、预算；主网短时观察（≤2 分钟）
