# 圣诞小屋阶段一验收记录

2026-12-15，在本地生产构建上验证。浏览器只使用 8962 端口，模拟城市 RPC，未放行公网请求。保留 8960 上已有的预览。仅跑相关用例，未做全量回归、部署、提交或归档。

## 对照设计第七节

| 项 | 验收内容 | 结果与证据 |
| --- | --- | --- |
| 1 | 三入口、镜头和后退 | 通过。浏览器分别从大树卡、悬停后点击小屋实体、工具栏进屋，验证浏览器后退、返回按钮和 Esc，比较后退前后的城市镜头坐标。另由外观单测验证悬停卡按钮和遮挡拾取。进屋后依次切换五个站点。 |
| 2 | 第一分钟引导 | 自动化通过。在新存档里打开说明，选择复古彩灯，练习一圈后松手暂停、继续绕完两串，再补开第一格、揭两次纸、拖挂玻璃鸟。用时 10.745 秒，含换语言和截图。计时仅反映脚本操作，未组织真人首次体验测试。 |
| 3 | 本地恢复与窗中小树 | 通过。挂饰后刷新，点亮后关闭原标签页并用同一浏览器上下文的新标签打开，逐项比较完整 house 存档。返回城市拍摄窗景。外观单测检查挂灯前后、换色、关灯和烟囱粒子移动。 |
| 4 | 首次松灯泡 | 通过。放好镂空铁皮星、手动倒数、拖入插头，出现八颗待查灯泡。点错不会修复，点歪灯泡后修复并记录首次点亮时间。重新进屋、关灯再开均不再出题。 |
| 5 | 按日开盒、补开 | 通过。用 season-date=2026-12-10T12:00:00 进入，前十格可用，补开第 1 格。通过同一节日日历的调试入口将时间推进至 2026-12-25T07:00:00，24 格均可开。单测另检验提前开格、重复开格及跨季隔离。 |
| 6 | 炉边和旧入口 | 通过。旧链接 ?yule 和放映厅 Yule Log 频道均进入同一小屋炉边，放映厅可原路返回。浏览器验证拨火、添柴、全屏和季末退出。已移除旧状态、界面和样式，画布与噼啪声迁入小屋，火势只取决于本地时间和操作。常亮的申请与释放由模拟接口单测覆盖，真机效果取决于浏览器权限和设备支持。 |
| 7 | 关闭时回地图 | 通过。?place=xmas-house&xmas=0 回地图并提示开放时间，地址移除小屋地点，入口和小屋标签均不存在。炉边跨到 1 月 7 日也退出。 |
| 8 | 双语 | 通过。默认英文，在说明卡打开时切到中文核对清单、步骤，在来历卡切回英文核对玻璃鸟名称，并在炉边核对添柴按钮。 |
| 9 | 测试和渲染 | 通过。81 条相关单测、10 个浏览器场景均通过。点亮后在树站点实测一帧 55 次绘制、54,230 个三角面，低于参考线 150 次、150,000 个三角面。渲染超线只警告。 |

## 可复现验证

修改的测试文件先各自单跑，再运行以下限定集合。浏览器场景覆盖小屋、旧炉边与放映厅、造币厂退场、树卡、节日挂载、市集和无 WebGL 降级。

```sh
perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 --test-concurrency=1 tests/xmas-house-*.test.mjs tests/xmas-venue-interiors.test.mjs tests/place-router.test.mjs tests/place-host.test.mjs tests/place-transition.test.mjs tests/xmas-season.test.mjs tests/xmas-market.test.mjs tests/scene-audio.test.mjs
NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 300 npm run build
perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 tools/check-bundle.mjs
CITY_E2E_FILTER='节日季 小屋|节日季 H：小屋|节日季 H：放映厅|节日季 H：造币厂|放映厅：无 WebGL 时使用原播放层|节日季：颂歌解锁|节日季：平安夜进站|节日季 E：木屋市集' CITY_E2E_PORT=8962 NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 600 node tests/e2e-city.mjs
OPENSPEC_TELEMETRY=0 openspec validate add-xmas-house-tree --strict
git diff --check
```

构建、分块检查、变更脚本语法检查及 OpenSpec 严格校验通过。首包 JS 为 212.960 kB gzip，含样式 221.517 kB，地图静态 JS 为 435.159 kB。节日按需资源 121.904 kB gzip。小屋室内独立懒加载，未加入场所预取。节日入口预算增加 220 B 用于地点识别、声音和旧链接，地图预算增加 550 B 用于小屋拾取、镜头恢复、导览及关闭提示。

进度写入本机 localStorage 的 arc-xmas-2026.house，版本为 1。灯路保存最多 120 个量化高度，按采样序号还原等距角度。禁用本机存储时退回内存，关闭页面后无法恢复。

## 截图

均位于仓库的 `output/city-map-e2e/` 目录。

| 场景 | 文件 |
| --- | --- |
| 小屋外观与悬停卡 | `xmas-house-exterior.png` |
| 客厅全景 | `xmas-house-room.png` |
| 挂灯引导、来历卡、首次松灯泡 | `xmas-house-spiral.png`、`xmas-house-heirloom.png`、`xmas-house-loose.png` |
| 装好点亮并重新进屋 | `xmas-house-lit.png` |
| 返回城市后的窗中树 | `xmas-house-window.png` |
| 全屏炉边 | `xmas-house-fireside.png` |
