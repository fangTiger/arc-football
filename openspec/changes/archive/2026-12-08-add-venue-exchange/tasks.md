## 1. 数据
- [x] 1.1 exchange/filters.js：Swap + Initialize 查询、Initialize 解析、mapSample
- [x] 1.2 exchange/rules.js：行情聚合（USDC/EURC 计价、涨跌基准、成交额）、新上市、大宗、时段报告；未登记代币显示规则与 decimals 缓存
- [x] 1.3 venue-tokens.js 补 USYC；代币化资产 totalSupply 轮询；config.js 实时与回填预算

## 2. 场景与 HUD
- [x] 2.1 exchange/scene.js：弧形大屏、报价带、钟台、成交额计数器、交易席位与交易员、布景
- [x] 2.2 动作：格子闪动、报价带插入、敲钟、大宗横幅队列、交易员抬手节流
- [x] 2.3 exchange/hud.js、copy.js、style.css：记分牌、行情、新上市、流水、详情、说明、时段报告

## 3. 接入
- [x] 3.1 registry、catalog、places（地图大楼与跑马灯）、controls、readouts、city.js、i18n、sound、city-samples
- [x] 3.2 anatomy：Initialize 归入 exchange
- [x] 3.3 单测：价格换算、涨跌、未登记代币显示、大宗队列、新上市、时段报告

## 4. 验收
- [x] 4.1 1440×900 高档截图与预算
- [x] 4.2 主网短时观察（回填、实时成交、新上市）
- [x] 4.3 地图入口截图与 e2e-city 用例

## 5. 行情识别修复
- [x] 5.1 按计价币成交额展示前 12 格，缺价格时显示识别状态，取得价格后更新涨跌和走势
- [x] 5.2 位数查询独立限额并按成交额排序，回填未知池按笔数排队补查并补记行情
- [x] 5.3 报价带仅纳入已识别交易对，记分牌单列未知池成交
- [x] 5.4 单测、包体预算与交易所离线 E2E 通过
- [x] 5.5 Arc 主网单页实测第 60 秒 8 格有交易对，已目视确认截图。备用 dRPC 节点回填返回 HTTP 400，此次画面来自实时成交
