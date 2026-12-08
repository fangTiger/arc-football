## 1. 数据
- [x] 1.1 newsstand/sources/eqn.js：NewsSource 实现、字段映射、429 退避、URL 校验
- [x] 1.2 newsstand/search.js：分词、精确匹配、最多 3 页补取、计数
- [x] 1.3 newsstand/feed.js：在场 30 秒刷新、新条目检测、mapSample

## 2. 场景与 HUD
- [x] 2.1 newsstand/scene.js：报亭、LED 标题条、报刊架、摊主与路人、街景
- [x] 2.2 号外动作与节流
- [x] 2.3 newsstand/hud.js、copy.js、style.css：来源分页、工具条与快捷词、列表、详情、官方入口卡片、免责声明

## 3. 接入
- [x] 3.1 registry、catalog、places（地图报亭）、controls、readouts、city.js、i18n、sound
- [x] 3.2 单测：精确匹配、补取页数、字段映射、URL 校验、429 退避（用 tests/fixtures/newsstand 的小样本，不连网）

## 4. 验收
- [x] 4.1 1440×900 高档截图与预算
- [x] 4.2 真实接口短时观察（≤2 分钟）：列表、搜索 USDC 与 Arc 的计数、详情
- [x] 4.3 地图入口截图与 e2e-city 用例（e2e 用本地模拟接口，不连第三方）
