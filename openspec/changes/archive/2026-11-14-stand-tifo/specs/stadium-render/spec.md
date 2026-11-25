## ADDED Requirements

### Requirement: 看台拼图
系统 SHALL 在远端看台和两端球门后看台显示卡片马赛克风格的拼图：远端为蓝底"USDC"字样、通用硬币图标和 ARC 字样，两端为两队队色条纹。拼图 SHALL 在页面开场、进球后、新一场开球时举起，平时约每 150 秒举起一次，每次约 20 秒，举起和放下都有翻卡波浪动画；其余时间放下，以免长期遮住看台闪光。项目默认 MUST NOT 在拼图中使用任何真实球队的队徽或名称。

#### Scenario: 开场
- **WHEN** 页面加载完成
- **THEN** 3 秒内拼图开始举起，`__debug.state().tifo.raised` 为 true

#### Scenario: 进球
- **WHEN** 任一队进球
- **THEN** 拼图举起约 15 秒后放下

### Requirement: 自定义拼图
系统 SHALL 读取 `site.json`：设置了 `partnerLogo` 时，远端拼图右侧显示"× 合作方标识"；设置了 `tifo` 时，用该图片整体替换远端拼图。图片加载失败时保持默认拼图。

#### Scenario: 设置合作方标识
- **WHEN** `site.json` 的 `partnerLogo` 指向一张可加载的图片
- **THEN** 远端拼图包含该标识，`__debug.state().tifo.partner` 为 true
