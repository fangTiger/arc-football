# stadium-render Specification

## Purpose
TBD - created by archiving change arc-night-stadium. Update Purpose after archive.
## Requirements
### Requirement: 后期处理渲染管线
系统 SHALL 使用 EffectComposer 渲染：半精度渲染目标（4 倍 MSAA）→ 场景 → 数值净化 → 泛光 → 输出（ACES 色调映射与 sRGB）→ 暗角。像素比上限为 1.75。渲染器 MUST NOT 默认开启 preserveDrawingBuffer，仅在网址带 `capture` 参数时开启。

#### Scenario: 默认渲染
- **WHEN** 页面正常打开
- **THEN** 灯塔、球的拖尾、发光球衣有泛光效果，画面四角有轻微暗角

### Requirement: 程序化环境与球场
系统 SHALL 用 PMREM 从程序生成的环境场景得到环境贴图，供 PBR 材质反射；草皮 SHALL 有单向割草条纹（不再叠加横向条纹）、程序生成的法线贴图，条纹明暗 SHALL 随镜头方向变化（相邻条纹一明一暗、镜头方向反转时明暗互换），近处 SHALL 叠加随视距衰减的细节纹理，球门区、点球点和中圈 SHALL 有磨损；四座灯塔 SHALL 有发光灯头和柔和光晕（不使用假体积光锥：它在半精度渲染目标加泛光下会被放大成大片光束）；球门 SHALL 有立柱、横梁和网；四个角 SHALL 有会飘动的角旗。不下载外部模型或 HDR 文件。

#### Scenario: 不依赖外部资源
- **WHEN** 页面加载
- **THEN** 除 RPC 请求和本站静态文件外，不请求任何外部 3D 资源

#### Scenario: 割草条纹反光
- **WHEN** 镜头沿球场长边方向从一侧移到另一侧
- **THEN** 同一条割草条纹的明暗随镜头方向改变

### Requirement: 程序化人形球员
系统 SHALL 用基本几何体组成关节人形：收腰宽肩的躯干、脖子、头、发型（至少 3 种，每人随机）、两条手臂（短袖、上臂、前臂、手）、短裤、两条腿（大腿、小腿球袜、球鞋）；球衣 SHALL 是双色的（队色为主色，领口、袖口、球袜顶部为辅色），背后有号码；门将 SHALL 穿不同颜色的球衣并戴手套。姿态 SHALL 由不依赖 three.js 的纯函数计算。系统 SHALL 播放这些动作：
- 待机：呼吸，重心左右换，头转向球。
- 跑动：骨盆与上身反向扭转，屈肘摆臂，每步一次起伏；频率和幅度随速度变化，加速时前倾，转弯时侧倾。
- 门将准备：球靠近本方球门时压低重心、张开双臂。
- 踢球：动作开始时出脚，有后摆、摆腿、送出三段。
- 门将扑救：射门时侧扑。
- 庆祝：进球队球员从至少 3 种庆祝动作中随机选一种。

#### Scenario: 传球
- **WHEN** 一个传球动作开始
- **THEN** 发送方球员播放踢球动作，接收方球员朝落点跑动

#### Scenario: 进球
- **WHEN** 青队进球
- **THEN** 青队球员播放庆祝动作约 3 秒，不同球员的庆祝动作不完全相同

#### Scenario: 姿态函数可测
- **WHEN** 在 Node 中用任意速度和时间调用姿态函数
- **THEN** 返回的关节角都是有限数，且在设定范围内

### Requirement: 看台与人群
系统 SHALL 渲染分层看台和顶棚（顶棚下有桁架），后墙 SHALL 有发光包厢窗带，每排 SHALL 有按看台配色的座椅；人群用 InstancedMesh 实现，每名观众由身体和肤色头部组成，脚落在台阶上，并有轻微起伏；看台闪光点用实例化点精灵渲染。远端中线两侧 SHALL 有替补席，两端底线后 SHALL 有摄影记者。人群实例数 MUST 不超过 6000，以保证性能。

#### Scenario: 性能
- **WHEN** 在 1440×810 的视口中运行
- **THEN** 每帧的绘制调用数不超过 300

#### Scenario: 观众不陷入台阶
- **WHEN** 页面加载完成
- **THEN** 每名观众的身体底部不低于所在台阶的顶面

### Requirement: 球与拖尾
系统 SHALL 为运动中的球绘制拖尾：颜色按动作类型（传球白、抢断为接收方队色、射门金色），宽度随金额的对数增大。

#### Scenario: 射门
- **WHEN** 一次射门发生
- **THEN** 球拖出一条比传球更长、更亮的金色拖尾

### Requirement: 转播镜头与特效
系统 SHALL 使用侧面高位的转播镜头跟随球移动；进球时镜头轻微震动，球门附近喷出进球队颜色的彩纸；用户打开详情卡时，镜头短暂拉近到相关球员（横屏约 16 米、竖屏约 24 米外），能看清球衣细节，关闭后恢复。

#### Scenario: 进球特效
- **WHEN** 进球
- **THEN** 镜头震动约 0.6 秒，彩纸持续约 3 秒

#### Scenario: 详情近景
- **WHEN** 用户在横屏下打开某个球员相关的详情卡
- **THEN** 镜头移到该球员约 16 米以内

### Requirement: 看台拼图
系统 SHALL 在远端看台和两端球门后看台显示卡片马赛克风格的拼图。远端拼图为蓝底循环长条，包含"USDC"字样、通用硬币图标、ARC 与 LIVE 字样；页面开场以翻卡波浪举起后 SHALL 常驻不放下，并 SHALL 以"一张卡一格"的步进持续从右向左滚动，卡片格子本身不移动。两端拼图为两队队色条纹，SHALL 在页面开场、进球后、新一场开球时举起，平时约每 150 秒举起一次，每次约 20 秒，举起和放下都有翻卡波浪动画。项目默认 MUST NOT 在拼图中使用任何真实球队的队徽或名称。

#### Scenario: 开场
- **WHEN** 页面加载完成
- **THEN** 3 秒内远端拼图开始举起，`__debug.state().tifo.raised` 为 true

#### Scenario: 远端常驻滚动
- **WHEN** 页面运行超过 30 秒
- **THEN** `__debug.state().tifo.reveal` 保持不低于 1，`tifo.scroll` 随时间增大

#### Scenario: 进球
- **WHEN** 任一队进球
- **THEN** 两端拼图举起约 15 秒后放下，远端拼图保持举起

### Requirement: 自定义拼图
系统 SHALL 读取 `site.json`：设置了 `partnerLogo` 时，远端拼图右侧显示"× 合作方标识"；设置了 `tifo` 时，用该图片整体替换远端拼图。图片加载失败时保持默认拼图。

#### Scenario: 设置合作方标识
- **WHEN** `site.json` 的 `partnerLogo` 指向一张可加载的图片
- **THEN** 远端拼图包含该标识，`__debug.state().tifo.partner` 为 true

### Requirement: 球员落地影子
系统 SHALL 在每名球员脚下绘制朝四个对角方向伸出的柔和影子，模拟四座灯塔的照明，同时保留主光阴影和队色光环；球员离地越高，影子越淡越小。

#### Scenario: 起跳
- **WHEN** 球员庆祝时跳起
- **THEN** 脚下的四向影子随高度变淡

### Requirement: 画质降级联动
低帧率触发降级时，系统 SHALL 同时关闭四向影子、草皮细节纹理和角旗飘动；`__debug.state().render` SHALL 报告当前画质等级和这些效果的开关状态。

#### Scenario: 降级
- **WHEN** 连续 2 秒低于 40fps 触发降级
- **THEN** `__debug.state().render.quality` 为 `low`，`floodShadows` 为 false

