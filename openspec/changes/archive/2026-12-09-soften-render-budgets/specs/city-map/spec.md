## MODIFIED Requirements
### Requirement: 画质档位
城市 SHALL 与体育场共用画质档位（高、中、低），连续 2 秒低于 40 fps 时降一档。地图总览的参考线为：高档 280 次绘制、30 万三角面；低档 150 次绘制、15 万三角面。参考线 MUST NOT 作为测试失败条件，超出时测试 SHALL 记录警告并给出实测值。系统 MUST NOT 提供 2D 或其他替代形态的地图；浏览器不支持 WebGL2 时，`?place=map` 和场所路由 SHALL 只显示“需要支持 WebGL2 的浏览器”的提示。

#### Scenario: 高档总览超出参考线
- **WHEN** 桌面高档停在总览机位，`__debug.place().render.calls` 为 300
- **THEN** 测试通过，并打印“高档总览”超出参考线 280 的警告

#### Scenario: 画面没有绘制
- **WHEN** 总览机位的 `render.calls` 为 0
- **THEN** 测试失败

#### Scenario: 减少动态效果不切换形态
- **WHEN** 系统设置为减少动态效果，用户打开 `?place=map`
- **THEN** 仍然加载 3D 城市；钟楼只更新数字，不做闪烁

#### Scenario: 没有 WebGL2
- **WHEN** 浏览器不支持 WebGL2，用户打开 `?place=map`
- **THEN** 页面显示“需要支持 WebGL2 的浏览器”，不加载任何城市分块
