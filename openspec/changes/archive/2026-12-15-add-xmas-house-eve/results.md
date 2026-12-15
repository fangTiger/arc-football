# 圣诞小屋阶段二「平安夜」验收记录

按[设计第七节](../../../docs/plans/2026-12-15-xmas-tree-hearth-design.md)的阶段二范围验收。复用原有五个站点、今晚清单、说明卡、节日日历和本机分季存档。默认英文，支持中文。变更保持开放，未提交、归档或部署。

## 逐项验收

| 项 | 结果 | 证据与复核方法 |
| --- | --- | --- |
| 1. 纸雪花 | 自动化通过 | 浏览器三折后逐刀检查，未满三刀不能展开。第一张标有练习，贴窗后正式计数仍为零。第二张送到个人树枝，刷新后两份路径及去处不变。单测比对量化路径和实际绘制指令，覆盖最多十六刀、十二张正式纸和额外练习纸的位置。 |
| 2. 长袜 | 桌面和竖屏通过，系统候选窗待实机确认 | 四种面料，DOM 输入框支持中英文。桌面拖挂和点击挂满六只，单测拒绝越界、重复占位和 23:00 后的改动。竖屏用例以 390 × 844 模拟组合输入和数字选词，核对输入焦点、两端挂钩和姓名。系统候选列表属于操作系统，网页截图无法证明其位置。 |
| 3. 寄信 | 自动化通过 | 写信、折两次、短按取消、持续按住两秒寄出。城市独立镜头从小屋烟囱拍摄向北升起的金色火星，分别验证点击返回和八秒自动返回。再访只读，单测覆盖旧标签页不能覆盖已寄出的信。城市镜头不接收信件原文。 |
| 4. 烤栗子 | 自动化通过 | 首次四格说明，第一锅高亮和大字目标。划好一颗，另五颗爆开，首次出锅只增加锅数。第二锅取消练习提示，给六颗逐一划十字，按三次提示颠锅再拖出，六颗金黄。存档为两锅、最好六颗。单测覆盖有效十字、爆开、生、金黄、焦、颠锅时机和最高分不倒退。只在本机记录锅数和最好金黄数。 |
| 5. 午夜 | 浏览器通过，听感待实机确认 | 以 `?place=xmas-house&season-date=2026-12-24T23:59:50` 进屋并点击切换语言，跨零点检查煤灰离开起点、提示居中和唯一的就寝任务。浏览器旁听运行中的 Web Audio 非静音采样，检查七串铃及随后两声脚步。单测另验八音盒播放中也能排入全部十三个声音。点击就寝后转入清晨。午夜前就寝则淡出回城。 |
| 6. 清晨 | 自动化通过 | 同一浏览器按 `?place=xmas-house&season-date=2026-12-25T07:00:00` 回访。截图核对晨光、煤灰鞋印、残盘和六只鼓袜。英文和中文回信分别引用 “a quiet snowfall” 和“平安回家”。拆袜按固定顺序掉下五类物品，能剥开巧克力和橘子、转动茶几上的陀螺。另用空档验证祝福短卡、纸条、可拆的灰色素袜，单测分别覆盖缺项。 |
| 7. 封炉 | 自动化通过 | 浏览器分别摆放三块饼干配牛奶、一块百果馅饼配热茶，均配胡萝卜。拖动拨火棍后记录封炉时间，回到城市检查烟囱。单测断言余烬热度降低、烟雾网格隐藏。 |
| 8. 中英文与插图 | 待真人通读 | 已逐页核对 [13 页双语诗](../../../src/season/xmas/house/data/poem.js)、[回信与短卡](../../../src/season/xmas/house/hearth/letter-state.js)及[自绘插图](../../../src/season/xmas/house/sofa/illustrations.js)。英文保留公版原诗措辞，按驯鹿不点名的要求略去两行，中英文均标节选，中文自译。未发现宗教场景、品牌角色、酒类饮品或正面圣诞老人。自动化检查双语配对、首尾与节选标记，尚无真人通读记录。 |

## 联动与回归

- 年份球可改字、笔迹、颜色和点纹，背面使用当季年份。大树南枝展示年份球、指定的纸雪花及传家饰品数，侧窗按原路径绘制窗花。
- 钟楼原到账提示改为“关注地址长袜 / Watched-address stockings”，不读取家庭长袜。炉边模式保留全屏和常亮，长袜、空陈列位、睡猫入画，三秒后控件隐藏，移动指针唤回。
- 回归阶段一三入口、镜头与后退、装树和修灯、跨标签恢复、关闭节日、旧频道和放映厅返回。覆盖节日进站、颂歌与树卡、钟楼、平安夜倒数、清晨和季外加载。
- 按阶段二范围，清晨只做室内痕迹、回信和拆袜。门外脚印、屋顶滑痕、礼物盒及睡纸箱的猫属于下一阶段。

## 可复现命令

新增或修改的测试先单文件执行，再按下列范围验证。未运行全量回归。端到端只使用 8962，未占用预览端口 8960。

```sh
perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 --test-concurrency=1 tests/xmas-house-*.test.mjs tests/xmas-days.test.mjs tests/xmas-clock-midnights.test.mjs tests/xmas-season.test.mjs tests/xmas-venue-interiors.test.mjs tests/scene-audio.test.mjs
NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 300 npm run build
perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 tools/check-bundle.mjs
CITY_E2E_FILTER='节日季 小屋|节日季 H：小屋|节日季 H：放映厅|节日季：颂歌解锁|节日季：平安夜进站|节日季 F：平安夜追踪|节日季：钟楼过去|节日季：平安夜零时|节日季：季外和强制关闭' CITY_E2E_PORT=8962 NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 600 node tests/e2e-city.mjs
NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 120 sh -c 'for file in $(find src/season/xmas/house -name "*.js") src/season/xmas/stocking.js tests/xmas-house-*.test.mjs tests/e2e-xmas-house.mjs tests/e2e-city.mjs; do node --check "$file" || exit 1; done'
OPENSPEC_TELEMETRY=0 openspec validate add-xmas-house-eve --strict
git diff --check
```

单测 78/78 通过。相关浏览器场景 17/17 通过，模拟 RPC，放行公网请求为零。首次挂灯和饰品耗时 10.478 秒，房间 56 次绘制、54,358 个三角面。构建、包体检查、语法检查、OpenSpec 严格校验通过。圣诞节日季按需资源 127.494 kB gzip，参考上限 180 kB。地图静态 JavaScript 435.175 kB gzip，预算 435.325 kB。未修改预算。

最后调整了午夜提示和竖屏面料卡的布局。重新构建后，按上面的端到端命令将筛选器改为 `节日季 小屋：平安夜午夜|节日季 小屋：平安夜手作|节日季 小屋：平安夜竖屏`，3/3 通过。截图可见煤灰落入炉膛、城市侧窗上的第一张剪纸和无遮挡的竖屏目标。

结束时用 `ps` 和 `lsof` 检查，本轮测试、构建及无头浏览器均已退出，8962 和 8963 无监听，用户原有 8960 预览仍在。

## 截图

位于 `output/city-map-e2e/`，统一前缀为 `xmas-house-eve-`。

| 场景 | 文件后缀 |
| --- | --- |
| 手作、年份球、树枝 | `craft.png`、`bauble.png`、`branch.png`、`window.png` |
| 长袜与竖屏 | `stockings.png`、`portrait.png` |
| 写信与城市镜头 | `letter.png`、`flight.png` |
| 留点心、封炉后城市、炉边模式 | `treats.png`、`banked.png`、`fireside.png` |
| 练习与正式烤栗子 | `chestnuts.png`、`golden.png` |
| 双语故事书与午夜落灰 | `story.png`、`midnight.png` |
| 清晨、回信、拆袜、未准备时的欢迎 | `morning.png`、`reply.png`、`unpack.png`、`welcome.png` |
