# place-routing Specification

## Purpose
TBD - created by archiving change add-city-map. Update Purpose after archive.
## Requirements
### Requirement: 单一渲染上下文
系统 SHALL 在整个页面生命周期内只创建 1 个 WebGL2 上下文和 1 套后期链。城市、体育场、场所室内都通过切换场景和相机来渲染，MUST NOT 为任何场景新建 canvas 或上下文。

#### Scenario: 多次切换后上下文数量
- **WHEN** 用户从地图进出体育场 10 次，再进出一个施工中室内 3 次
- **THEN** 页面内 `getContext('webgl2')` 只被成功调用过 1 次

### Requirement: 场景生命周期
系统 SHALL 用统一的场景契约管理城市、体育场和场所室内：`mount`、`suspend`、`resume`、`dispose`、`update`，以及可选的 `tick`。同一时刻只有 1 个激活场景被渲染。挂起的场景 MUST NOT 渲染，如果实现了 `tick`，就以 4 Hz 调用它。桌面端被挂起的场景常驻显存；移动端或 `deviceMemory ≤ 4` 时，场景离开 60 秒后释放；任何设备离开 5 分钟后释放。共享的渲染目标和后期链 MUST NOT 被释放。

#### Scenario: 进出无泄漏
- **WHEN** 用户进出体育场 10 次后回到地图
- **THEN** `renderer.info.memory` 的几何体数和纹理数与第一次回到地图时相差不超过 5%

#### Scenario: 移动端释放
- **WHEN** 在 `deviceMemory = 4` 的设备上离开体育场超过 60 秒
- **THEN** 体育场场景已调用 `dispose()`；再次进入时重新挂载，比赛比分和时钟保持连续

### Requirement: 场所路由与历史记录
系统 SHALL 用 `?place=<id>` 表示当前场景：`map` 是城市地图，`stadium` 是体育场，其余是场所 id。切换场景时 SHALL 用 `history.pushState` 只增删 `place` 参数，其他参数保留；离开体育场时同时删除 `addr`、`view`、`at`。浏览器后退和前进 SHALL 触发对应的反向切换。未知的场所 id SHALL 打开地图，并提示“没有这个场所”。地图上镜头停在某个场所（未进入室内）时，地址栏 SHALL 为 `?place=map&focus=<id>`，同样用 `pushState` 写入；打开带 `focus` 的链接时镜头直接停在该场所。

#### Scenario: 后退返回地图
- **WHEN** 用户在 `?place=map` 点击体育场进入比赛，然后按浏览器后退
- **THEN** 地址栏回到 `?place=map`，画面倒放进场过渡回到地图

#### Scenario: 聚焦深链
- **WHEN** 用户打开 `?place=map&focus=fx`
- **THEN** 地图加载后镜头停在汇兑所取景机位，场所面板可见

#### Scenario: 未知场所
- **WHEN** 用户打开 `?place=nowhere`
- **THEN** 显示城市地图，并出现“没有这个场所”的提示

### Requirement: 旧链接兼容
系统 SHALL 把没有 `place` 参数、但带有 `addr`、`at`、`view`、`tv` 或旧截图参数 `capture` 的链接视为 `place=stadium`，延续原有的首屏、面板、请求和 Esc 行为。精确的 `capture=1` SHALL 只启用录制模式，场所继续按普通链接的规则确定。显式的 `?place=map` 链接 SHALL 继续打开地图。

#### Scenario: 地址深链
- **WHEN** 用户打开 `/?addr=0x…&view=full`
- **THEN** 直接打开体育场里该地址的查询展开视图

#### Scenario: 旧的 TV 链接
- **WHEN** 用户打开 `/?tv`
- **THEN** 进入体育场 TV 模式

#### Scenario: 旧的地图链接
- **WHEN** 用户打开 `/?place=map`
- **THEN** 进入地图

#### Scenario: 录制模式使用普通首页
- **WHEN** 使用桌面默认首页的用户打开 `/?capture=1`
- **THEN** 进入地图并启用录制模式

#### Scenario: 旧截图链接
- **WHEN** 用户打开 `/?capture`
- **THEN** 进入体育场并使用旧截图行为

### Requirement: 一键关闭城市
系统 SHALL 提供配置开关 `CITY_ENABLED`。关闭后不显示城市入口，任何 `place` 参数都按体育场处理。

#### Scenario: 关闭城市
- **WHEN** `CITY_ENABLED` 为 false，用户打开 `?place=map`
- **THEN** 页面显示体育场，没有城市入口

### Requirement: 场景调试接口
系统 SHALL 暴露 `window.__debug.place()`，至少返回：当前场景 id、路由状态、各场景的生命周期状态（mounted / active / suspended / disposed）、过渡进度，以及 `render`（draw call、三角面、几何体数、纹理数、画质档位）。

#### Scenario: 读取场景状态
- **WHEN** 测试脚本在地图上调用 `window.__debug.place()`
- **THEN** 返回的 `current` 为 `map`，`render.calls` 为正整数

### Requirement: 首页选择
系统 SHALL 在没有 `place` 参数且没有旧参数时，按以下顺序决定首屏：回滚开关 `HOME_PLACE` 为 `'stadium'` 或城市关闭时进体育场；视口宽度 <768 px 时进体育场；本地偏好 `arc.home` 为 `stadium` 时进体育场；否则进地图。系统 SHALL 在页面隐藏（`pagehide`）时把当前场景写入 `arc.home`（体育场写 `stadium`，其余写 `map`），且 MUST NOT 在本地存储任何链上数据。首页为地图时，体育场的地址 SHALL 写成 `?place=stadium`，地图写成不带 `place` 的地址。地图 SHALL 提供“直接看球”按钮。体育场内没有任何弹层时，Esc SHALL 返回地图。

#### Scenario: 新用户打开首页
- **WHEN** 桌面端新用户打开 `/`
- **THEN** 首屏是地图，体育场在地图上最显眼，并有“直接看球”按钮

#### Scenario: 上次离开时在体育场
- **WHEN** 用户上次在体育场关闭页面，再次打开 `/`
- **THEN** 首屏是体育场

#### Scenario: 窄屏
- **WHEN** 视口宽度为 390 px 的用户打开 `/`
- **THEN** 首屏是体育场

#### Scenario: 回滚
- **WHEN** `HOME_PLACE` 设为 `'stadium'`
- **THEN** `/` 进入体育场，体育场地址不带 `place` 参数，与切换之前一致

#### Scenario: Esc 返回城市
- **WHEN** 用户在体育场内、没有打开任何弹层时按 Esc
- **THEN** 回到地图；有弹层时 Esc 先逐层关闭弹层

### Requirement: 体育场返回城市
城市开放且首页为地图时，体育场左上角品牌区 SHALL 显示“← 城市地图”按钮（英文“← City Map”），点击后回到地图。城市关闭或回滚开关 `HOME_PLACE` 为 `'stadium'` 时 MUST NOT 显示这个按钮。

#### Scenario: 从球赛回到城市
- **WHEN** 用户在体育场点击“← 城市地图”
- **THEN** 回到地图总览，地址栏不再带 `place=stadium`

#### Scenario: 回滚时不显示
- **WHEN** `HOME_PLACE` 为 `'stadium'`
- **THEN** 体育场里没有“← 城市地图”按钮

### Requirement: 城市场所资源预取

系统 SHALL 在已绘制首帧的可见城市中，使用 `requestIdleCallback` 与低优先级、限并发的请求预取常用场所的 JavaScript 分块、样式及入场使用的可下载模型和纹理。鼠标悬停在可进入的场所或进场按钮上时，系统 SHALL 优先预取该场所。程序化模型和纹理随生成代码下载，场景挂载和链上数据读取仍由正常进场流程控制。体育场 SHALL 复用已有的分帧预热。

#### Scenario: 城市首帧和空闲期
- **WHEN** 用户打开城市，首帧交接完成并出现足够的空闲时间
- **THEN** 系统依次预取常用场所资源，保持室内分包与正常进场交互

#### Scenario: 鼠标悬停
- **WHEN** 鼠标停留在某个可进入的场所或进场按钮上
- **THEN** 该场所优先于空闲队列预取，已完整下载的资源复用浏览器缓存

#### Scenario: 隐藏标签页或开始进场
- **WHEN** 标签页被隐藏或开始切换到室内
- **THEN** 系统取消等待中的任务并中止未完成的预取请求，正常进场仍可加载所需资源

#### Scenario: 预取失败
- **WHEN** 清单或资源预取失败
- **THEN** 用户仍可通过正常入口进入场所

### Requirement: 季节地标聚焦路由

地图 SHALL 在圣诞季开启时解析 `focus=xmas-house` 并打开圣诞树近景；节日关闭时忽略此聚焦参数。

#### Scenario: 节日深链和返回

- **WHEN** 在节日开放时打开聚焦深链、点击季节地标或经历史恢复聚焦
- **THEN** 地图显示季节近景和面板，退出聚焦与常设场所使用相同的返回行为

#### Scenario: 非节日期间访问近景

- **WHEN** 节日关闭时打开圣诞树聚焦深链
- **THEN** 地图保持总览

