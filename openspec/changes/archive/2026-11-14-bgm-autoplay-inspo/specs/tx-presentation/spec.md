## ADDED Requirements

### Requirement: 合作灵感说明
系统 SHALL 在品牌区（桌面）和帮助面板中以事实陈述的方式说明灵感来源：Circle（USDC 发行方）自 2026/27 赛季起为 Chelsea FC 的主要合作伙伴、USDC 印在球衣胸前，并链接到 Chelsea FC 官方公告；同时说明本页是独立个人实验、不属于该合作。说明 MUST NOT 使用队徽图片。

#### Scenario: 桌面打开
- **WHEN** 在桌面宽度打开页面
- **THEN** 品牌区可见合作说明，链接指向 chelseafc.com 的官方公告

## MODIFIED Requirements

### Requirement: 合规声明
系统 SHALL 常驻显示"个人实验 · 非 Arc / Circle 官方作品 · 只读公开链上数据，不连钱包，不涉及竞猜"（随语言切换）。页面 MUST NOT 出现竞猜、下注、奖池等与钱挂钩的玩法，MUST NOT 使用真实球员、联赛的名字或球衣；可以用事实陈述提及 Circle × Chelsea FC 的真实合作。默认构建 MUST NOT 包含任何真实球队标识文件；用户自行在 `public/brand/` 放入合作方标识时，声明 SHALL 追加"与 Arc、Circle 及任何俱乐部均无关联"。

#### Scenario: 任意模式
- **WHEN** 页面处于普通模式或 TV 模式
- **THEN** 合规声明可见

#### Scenario: 放入合作方标识
- **WHEN** `brand/partner.png` 存在并显示
- **THEN** 声明中出现无关联说明
