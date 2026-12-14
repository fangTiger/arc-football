## MODIFIED Requirements

### Requirement: 品牌标识

系统 SHALL 使用“夜路灯”LOGO（深夜蓝圆形底、白色挑臂灯杆、灯下一块暖金色灯光，图形内部使用纯色）作为浏览器标签页图标与触屏图标。城市总览与首屏海报 SHALL 显示同一个 40–44 px 内联 SVG 徽标，使用细冷青至暖金外圈和柔光。品牌字标 SHALL 为近白英文“NIGHT CITY”与小字“built on Arc”；中文界面 SHALL 在小字前显示“不夜城 · ”。首屏品牌 SHALL 保留在左上角，在全屏启动插画上清晰可读。Arc SHALL 在品牌组合中仅出现在“built on Arc”。LOGO MUST NOT 使用任何真实品牌或代币标识。

#### Scenario: 标签页图标

- **WHEN** 用户打开地图页或任一独立游戏页
- **THEN** 标签页显示夜路灯图标，16px 下仍可辨认灯杆轮廓与暖金灯光

#### Scenario: 中文界面的品牌区

- **WHEN** 界面语言为中文
- **THEN** 总览与海报在左上角显示相同的夜路灯徽标、NIGHT CITY 和“不夜城 · built on Arc”

#### Scenario: 英文界面的品牌区

- **WHEN** 界面语言为英文
- **THEN** 总览与海报字标下只显示“built on Arc”

#### Scenario: 城市字标首次点亮

- **WHEN** 用户首次看到城市总览，且未启用减少动态效果或低画质
- **THEN** 字标在约 0.6 秒内轻闪两下，随后保持冷青内光和淡暖金外光
- **AND** 同一页面再次进入总览时字标保持静止

#### Scenario: 插画淡出交接

- **WHEN** 实时城市总览首帧完成并开始交接
- **THEN** 插画上的徽标和字标与城市总览使用相同的样式和左上角位置
