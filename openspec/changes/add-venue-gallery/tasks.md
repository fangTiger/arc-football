## 1. 数据
- [ ] 1.1 gallery/filters.js：铸造查询、4 topic 过滤、排除登记处与头寸 NFT、mapSample
- [ ] 1.2 gallery/rules.js：展厅分配（前 4 系列 + 其他）、每厅 8 幅、时段报告
- [ ] 1.3 gallery/art.js：按“合约+tokenId”确定性生成画作（同系列同风格），纹理缓存与上限

## 2. 场景与 HUD
- [ ] 2.1 gallery/scene.js：5 个展厅、画框、射灯、长椅、策展人与参观者
- [ ] 2.2 挂画动作与节流（同一时刻只演一幅，队列 >6 时只更新墙面）
- [ ] 2.3 gallery/hud.js、copy.js、style.css：记分牌、流水、展厅、详情、说明
- [ ] 2.4 环境声与挂画声

## 3. 接入与测试
- [ ] 3.1 registry、catalog、places（地图建筑）、controls、readouts、city.js、i18n、sound、city-samples
- [ ] 3.2 单测：过滤、排除、展厅分配、画作确定性、报告
- [ ] 3.3 e2e-city 用例与 1440×900 高档截图、预算；主网短时观察（≤2 分钟）
