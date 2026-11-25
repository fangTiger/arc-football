## ADDED Requirements

### Requirement: 中英双语
系统 SHALL 在右上角提供语言切换按钮，默认英文，可切换为中文；URL 参数 `?lang=zh|en` 优先，其次为本机保存的偏好。切换 MUST 不刷新页面、不重置比赛，比分牌、统计、动作列表、详情卡（含映射原因）、帮助、声明、LED 新内容都使用当前语言。

#### Scenario: 默认语言
- **WHEN** 首次打开页面且无 `lang` 参数
- **THEN** 界面为英文，`<html lang>` 为 `en`

#### Scenario: 切换为中文
- **WHEN** 用户点击语言按钮
- **THEN** 界面变为中文，比分和比赛分钟保持不变

### Requirement: USDC × 合作方标识位
系统 SHALL 在品牌区显示 USDC 标识位与合作方标识位。标识图片从 `public/brand/` 加载，项目本身不附带任何第三方商标文件；合作方图片不存在时隐藏该位并显示「Live USDC on Arc」。

#### Scenario: 未放入标识文件
- **WHEN** `brand/partner.svg` 与 `brand/partner.png` 都不存在
- **THEN** 品牌区只显示内置 USDC 硬币与「Live USDC on Arc」，页面无报错

## MODIFIED Requirements

### Requirement: 合规声明
系统 SHALL 常驻显示"个人实验 · 非 Arc / Circle 官方作品 · 只读公开链上数据，不连钱包，不涉及竞猜"（随语言切换）。页面 MUST NOT 出现竞猜、下注、奖池等与钱挂钩的玩法，MUST NOT 使用真实球员、联赛的名字或球衣。默认构建 MUST NOT 包含任何真实球队标识；用户自行在 `public/brand/` 放入合作方标识时，声明 SHALL 追加"与 Arc、Circle 及任何俱乐部均无关联"。

#### Scenario: 任意模式
- **WHEN** 页面处于普通模式或 TV 模式
- **THEN** 合规声明可见

#### Scenario: 放入合作方标识
- **WHEN** `brand/partner.png` 存在并显示
- **THEN** 声明中出现无关联说明
