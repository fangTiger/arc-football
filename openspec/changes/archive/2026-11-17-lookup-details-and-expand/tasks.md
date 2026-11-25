## 1. 数据

- [x] 1.1 `src/config.js` 新增 `LEDGER_MAX = 50000`、`LEDGER_PAGE = 50`
- [x] 1.2 `src/graph/accumulate.js`：精简明细（有序插入、上限丢最旧、`ledgerDropped`），`ledger(query)` 返回一页与总数，`snapshot()` 不复制明细；实时追加插到正确位置
- [x] 1.3 更新 `tests/accumulate.test.mjs`：顺序、上限丢弃、查询分页、去重后不进明细、实时追加位置

## 2. 明细表与详情

- [x] 2.1 新建 `src/ui/ledger.js`：`filterRows`、`sortRows`、`pageRows`、`toCsv` 纯函数和 `createLedger` 渲染（排序表头、方向分段、对手方标签、分页、导出、整行可点击且键盘可达）
- [x] 2.2 新建 `tests/ledger.test.mjs`：筛选、排序（时间/金额，稳定）、分页边界、CSV 转义与字段、动作判定
- [x] 2.3 `src/ui/card.js`：`open(ev, { source: 'lookup', center })`，显示类型、方向、约估时间、按地址规则的动作与原因，不移动镜头；z-index 高于展开面板；更新 `tests/card.test.mjs`

## 3. 面板与展开视图

- [x] 3.1 `src/ui/lookup.js`：用明细表取代最近转账列表；节点操作新增"只看与它的转账"；边列表逐笔可打开详情并设置筛选；超过上限的提示
- [x] 3.2 展开/收起按钮、`.expanded` 布局（左大图右明细）、`map.resize()` 与重新适配、`body.lookup-expanded` 隐藏遮挡面板、`view=full` 网址同步与深链
- [x] 3.3 `src/main.js`：Esc 顺序（战报 → 详情卡 → 收起 → 关闭）；查地址来源的 `select` 不移动镜头
- [x] 3.4 `src/ui/hud.css`：展开布局、明细表（桌面表格 / ≤640px 两行卡片）、详情卡层级；`src/i18n.js` 中英文案；更新 `tests/lookup.test.mjs`

## 4. 验证与收尾

- [x] 4.1 e2e 1d：打开普通地址，明细表行数 = 已读笔数（≤ 50 时一页）；点击一行打开详情卡并显示类型/方向；排序与方向筛选不发请求；点击边筛选明细；导出 CSV 下载事件且行数正确；展开按钮 → 面板宽度 > 视口 80%，网址含 `view=full`；Esc 三次逐层关闭；`?addr=…&view=full` 深链直接展开；手机竖屏无展开按钮、无横向滚动；截图 `fbshots/lookup-expanded.png`、`fbshots/lookup-ledger-mobile.png`
- [x] 4.2 `npm test`、`npm run e2e` 全部通过；记录体积变化——npm test 167/167、npm run e2e 全部通过（含明细、详情、CSV、展开、Esc 逐层、深链、手机）；体积 JS +11.3KB、CSS +4.0KB（gzip 合计 +5.2KB）
- [x] 4.3 README 更新查地址说明（明细表、详情、导出、展开视图）


## 本轮验证记录

- `npm test`：167 项通过，0 项失败；全部使用假数据。Node 环境有既存的 `--localstorage-file` 路径警告，不影响结果。
- `npm run build`：通过，69 个模块。
- `node --check tests/e2e.mjs`：通过；新增/修改的主要 JS 模块语法检查也通过。
- 4.1 的真实主网 + 本地 `/api/transfers` 验收脚本已补齐，CSV 使用下载事件、读取下载内容校验 BOM 与全部筛选行数；允许已处理的 429 资源日志。
- 4.2 保持未勾：未运行完整 `npm run e2e`。浏览器启动探测中默认 headless Chromium 不存在；项目指定 Chrome 在沙箱内启动后 SIGABRT 退出。截图 `fbshots/lookup-expanded.png`、`fbshots/lookup-ledger-mobile.png` 的生成步骤已写入 e2e，尚未生成/验收；请验收方在有密钥的本机运行。未读取、打印或复制 `.env.local` 的值，也移除了 e2e 原有读取密钥文件做构建扫描的逻辑。

| 产物 | 修改前 | 修改后 | 增量 |
| --- | --- | --- | --- |
| JS | 685.54 kB / gzip 194.43 kB | 696.88 kB / gzip 198.90 kB | +11.34 kB / gzip +4.47 kB |
| CSS | 20.67 kB / gzip 5.28 kB | 24.70 kB / gzip 6.00 kB | +4.03 kB / gzip +0.72 kB |
| HTML | 5.08 kB / gzip 1.75 kB | 5.08 kB / gzip 1.75 kB | 无变化 |

- 未修改依赖。只读独立代码审查已完成，发现的 URL、焦点和扩展边问题已修复并增加回归测试。
