# Change: 全新英文 LOGO（城心光轮）与英文标签页标题

## Why
现有标签页图标是一幅缩小的风景插画，16px 下认不出；左上角品牌区只有文字“不夜城 夜场 / Night City Night Match”，没有标识；标签页标题过长，只能看到前几个字。用户要求 LOGO 与标签页标题只用英文。

## What Changes
- 新 LOGO“城心光轮”（Hub）：深夜蓝圆角底、中央发光球场环（绿色球场）+ 八条放射状金色街道，取自开屏俯瞰的城市；源文件见本提案 `logo-hub.svg`。
- 标签页图标换成该 LOGO（SVG 文件 + 180px PNG 触屏图标），地图页与独立游戏页共用。
- 品牌区与开屏改为英文组合标：LOGO + “NIGHT CITY” + 小字“built on Arc”，中英文界面一致；品牌区说明文字仍随语言切换。
- 标签页标题一律英文：总览“Night City · built on Arc”；进入场所“<场所英文名> · Night City”；独立游戏页“<游戏英文名> · Night City”。
- 分享描述（meta description）保留完整英文介绍。

## Impact
- Affected specs: brand-identity（新增）
- Affected code: index.html、play.html、public/（图标文件）、src/i18n.js、品牌区与场所切换处的标题更新、src/minigames/play.js、相关测试
