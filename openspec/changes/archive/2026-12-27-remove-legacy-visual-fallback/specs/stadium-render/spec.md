## MODIFIED Requirements
### Requirement: 画质降级联动
画质降到低档时，系统 SHALL 同时关闭四向影子、草皮细节纹理和角旗飘动，离开低档时恢复；电脑上的写实比赛层 SHALL 保留。首次进场时，写实层就绪前 SHALL 隐藏原有球员和观众，加载失败时再显示；`__debug.state().render` SHALL 报告当前画质等级和这些效果的开关状态。

#### Scenario: 降级
- **WHEN** 持续低帧率使画质降到低档
- **THEN** `__debug.state().render.quality` 为 `low`，`floodShadows` 为 false
