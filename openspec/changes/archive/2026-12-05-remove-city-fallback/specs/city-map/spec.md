## REMOVED Requirements

### Requirement: 画质档位与 2D 降级
**Reason**: 用户 2026-12-06 明确不需要降级版本，只做桌面网页端的 3D 城市。
**Migration**: 不支持 WebGL2 的浏览器在地图和场所路由下显示“需要支持 WebGL2 的浏览器”提示；画质档位与绘制预算移到新需求「画质档位」。

## ADDED Requirements

### Requirement: 画质档位
城市 SHALL 与体育场共用画质档位（高、中、低），连续 2 秒低于 40 fps 时降一档。地图总览 SHALL 满足：高档 ≤280 draw call、≤30 万三角面；低档 ≤150 draw call、≤15 万三角面。系统 MUST NOT 提供 2D 或其他替代形态的地图；浏览器不支持 WebGL2 时，`?place=map` 和场所路由 SHALL 只显示“需要支持 WebGL2 的浏览器”的提示。

#### Scenario: 高档预算
- **WHEN** 桌面高档停在总览机位
- **THEN** `__debug.place().render.calls` ≤ 280，`triangles` ≤ 300000

#### Scenario: 减少动态效果不切换形态
- **WHEN** 系统设置为减少动态效果，用户打开 `?place=map`
- **THEN** 仍然加载 3D 城市；钟楼只更新数字，不做闪烁

#### Scenario: 没有 WebGL2
- **WHEN** 浏览器不支持 WebGL2，用户打开 `?place=map`
- **THEN** 页面显示“需要支持 WebGL2 的浏览器”，不加载任何城市分块
