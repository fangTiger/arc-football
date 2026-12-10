# Change: 地址与交易哈希紧凑显示，图标复制，详情卡放宽

## Why
各场所详情卡把完整地址（42 位）和交易哈希（66 位）直接当文字显示，后面跟写着“复制”的文字按钮和“查地址”链接，368px 宽的抽屉被撑得很长（例如售货机详情的付款方、收款方，机器页的收款地址）。复制按钮在项目里有五六份各自实现，样式和行为不一致。

## What Changes
- 新增公共组件：地址显示为 `0x1234…abcd`，交易哈希显示为 `0xabcdef…1234`，等宽字体，悬停 `title` 显示完整值；后跟图标按钮——复制（成功后短暂变为对勾，失败变为叉）与查地址（放大镜）。按钮不显示汉字或英文文字，用 `aria-label`/`title` 提供中英双语名称。交易哈希缩写后仍是指向区块浏览器的链接。
- 全站凡显示完整地址或交易哈希的位置改用该组件：通用详情卡、各场所 `copyField`、售货机机器页、金库、汇兑所、交易解剖、查地址面板、地图与球场卡片等；原各自实现的复制按钮合并。理由、证据等纯文本中的完整地址/哈希同样缩写，完整原文放在 `title`。
- 桌面端场所详情抽屉宽度由 368px 放宽到 420px（不超过视口减边距），字段表标签列按内容收窄，手机底部抽屉不变。

## Impact
- Affected specs: venue-kit
- Affected code: src/venue/hud/{nodes,detail-card,tx-anatomy}.js、src/venue/market-hud.js、src/venue/*/hud.js、src/venue/vault/hud.js、src/venue/fx/hud.js、src/venue/vending/hud.js、src/ui/{card,lookup}.js、src/world/labels.js、src/venue/hud/hud.css 等
