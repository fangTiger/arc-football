## MODIFIED Requirements

### Requirement: 通用 HUD 组件
系统 SHALL 提供场所记分牌、跑马灯、流水列表和详情卡组件。详情卡固定包含：字段表、映射原因、证据日志、区块浏览器交易链接，以及地址的“查地址”入口；“查地址”SHALL 在当前场所内打开查地址面板，不离开场所。所有链上来源的文本 MUST 用 `textContent` 写入，MUST NOT 写入 `innerHTML`。组件 SHALL 支持中英双语、手机底部抽屉和 TV 模式隐藏。

#### Scenario: 恶意字符串
- **WHEN** 一条事件的字段包含 `<img src=x onerror=alert(1)>`
- **THEN** 详情卡按纯文本显示该字符串，页面不执行脚本

#### Scenario: 场内查地址
- **WHEN** 用户在借贷行详情卡点击操作地址的“查地址”
- **THEN** 借贷行内打开查地址面板，关闭后仍在借贷行
