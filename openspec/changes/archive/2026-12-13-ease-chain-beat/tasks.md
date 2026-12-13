## 1. Implementation
- [x] 1.1 judge.js：WINDOWS 改为 0.06/0.11/0.16，APPROACH 改为 3.0/2.6/2.0
- [x] 1.2 judge.js：Miss 连击减半；长按尾部按完成比例判 Perfect/Great/Miss
- [x] 1.3 chart.js：SHIFTS 改为 easy −2、normal −1、hard 0；第 3 章 +1 只对普通和困难；普通、简单上限 L3
- [x] 1.4 chart.js：简单无双押，普通只在高潮段双押且每小节最多 1 个
- [x] 1.5 scene.js：第 1 章键位预示（音符到达前 0.4 s 亮轨道键帽），低闪烁模式只变色
- [x] 1.6 ui.js / copy.js：简单难度加“第一次玩推荐”（中英）
- [x] 1.7 更新受影响的单测（判定窗口、连击、长按尾部、谱面密度、长按占比）并新增 Miss 减半、尾部宽容的用例
- [x] 1.8 单跑节拍相关单测与 e2e（CITY_E2E_FILTER 过滤链上节拍），npm test 全量通过
