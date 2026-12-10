# Change: 全局查地址入口

## Why
主动查地址只在球场里可用（右上角放大镜和快捷键 `/`），地图和场所里只能从详情卡点地址进入；图标按钮和快捷键也很难被发现。

## What Changes
- 右上角公共工具栏加一个带文字的“查地址”搜索栏式按钮（右侧显示 `/` 键帽），在地图、全部场所和球场同一位置出现；TV 模式隐藏；窄屏只显示图标。
- `/` 快捷键与按钮在地图、场所、球场都可用；不在输入框时粘贴 0x 地址（Ctrl/⌘+V）直接打开查地址并开始查询。
- 场所内打开现有的场所查地址面板，不离开场景；地图上打开同一面板覆盖在地图上，结果中“城市足迹”的场所可点，飞到并进入该场所；球场行为不变。
- 输入框提示改为“输入或粘贴 0x… 地址”。
- 地图新手提示增加一步，指向“查地址”，看过一次不再出现。
- 详情卡点地址进入查地址的路径保留。

## Impact
- Affected specs: address-lookup
- Affected code: index.html、src/ui/hud.js、src/ui/lookup.js、src/ui/hud.css、src/i18n.js、src/scenes/city.js、src/scenes/stadium.js、src/world/i18n-city.js 与地图新手提示、src/venue/*（场所工具栏）
