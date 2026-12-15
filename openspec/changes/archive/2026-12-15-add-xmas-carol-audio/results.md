# 圣诞节日季第一阶段 B 实施结果

## 已实现

- `src/season/xmas/audio/` 收录 12 首公有领域曲调和九种 WebAudio 合成音色。Austin 1909 版《The Twelve Days of Christmas》第五日旋律已对照印刷谱核对，其中保留原版金戒指乐句的 B♮ 与三拍、四拍转换。
- 伴奏固定跟随音频时钟。实时交易按八分音符格点推进旋律，同一交易的原始和复合表示择优一次，多笔合并成高八度装饰音。静默两拍后的幽灵音、开场和树灯共用 24 声预算。
- 节日通道标称比体育场背景乐低 6 dB，与现有音频共用上下文、主混音和混响脉冲。独立混响返回可在关节日、关声、关音乐、离开城市鸟瞰、隐藏页面或开始放映时同时断开干声和尾音。
- 开场包含八音盒、10 到 1 的上行手铃、点灯铜管和跳过处理。需要时可在开场第一帧前预留静音，完整版和三秒短版各有相应长度的铜管乐句。树灯每 650 毫秒最多响一次，大额灯使用更明亮的钟琴。
- `window.__debug.carol()` 返回 `{ track, voices, recentEvents, muted }`。`voices` 含已排入音频时钟的声部，`recentEvents` 统计最近两小节的去重触发。卸载会删除调试入口。

## A 路接线

在 A 路已按需加载的 `src/season/xmas/index.js` 内引入音频入口，把现有全局音频实例和季节快照交给 `startCarol`。模块加载之前发出的状态不会由总线回放，因此初始快照要从调用处传入。

```js
import { soundControls } from '../../ui/sound.js';
import { getSeasonState } from '../state.js';
import { startCarol } from './audio/index.js';

// 在 mountXmas() 中，和树及仪式共用挂载生命周期。
const carol = startCarol({ audio: soundControls, initialState: getSeasonState() });

// 在 start(mode, date) 中确认要开场后、创建 createCeremony() 前调用。
carol.prepareCeremony(mode);

// 在 dispose() 中，先释放颂歌，再停止仪式并清理外景。
carol.dispose();
```

- A 路目前发出的 `season:state`、`season:ceremony`、`season:tree` 已符合入口契约。继续广播 `{ enabled, phase, date }`、`{ type, n? }` 和 `{ type: 'light', amount }` 即可。`mode` 使用现有的 `'full'` 或 `'short'`。
- 如果初始快照暂时拿不到，可省略 `initialState`，此时在第一条启用事件前保持静音。现有全局音频控制器继续负责浏览器的手势解锁。
- 经典模式与速度接线是可选的。菜单可以调用 `carol.setMode('classic')` 或 `carol.setMode('chain')`。天气可通过 `carol.setWeather()` 传入 `frost`、`light`、`medium`、`blizzard`，分别对应 72、84、96、108 BPM。按目前 A 路的天气名，可将 `clear/fog` 映射为 `frost`，`wet` 映射为 `light`，`rain` 映射为 `medium`，`storm` 映射为 `blizzard`。未接入天气时使用 84 BPM。
- 本阶段交付可按需加载的入口，由 A 路完成页面接线。场所中的节日乐点、体育场节日插曲、雪橇等附加事件音效和其它演出的接线属于各自功能。

## 验证记录

| 项目 | 结果 |
| --- | --- |
| `DO_NOT_TRACK=1 openspec validate add-xmas-carol-audio --strict` | 通过 |
| 逐个运行 `tests/xmas-carol-{scores,scheduler,audio}.test.mjs` | 12 项通过，每个文件以 120 秒进程上限、4 GiB Node 堆上限、60 秒测试上限运行 |
| 全量 Node 单测，进程上限 300 秒、并发 2、每个 Node 进程 4 GiB 堆上限 | 1,328 项通过，包含场景声音、漫游声音、游戏音乐及放映相关测试 |
| `NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 300 npm run build` | 主站与游戏厅构建通过 |
| 通过临时 Vite 库配置单独打包节日音频入口，并导入检查 `startCarol` | 通过 |
| `node --check` 检查改动的 JS 和测试，`git diff --check` 检查空白错误 | 通过 |
| 测试与构建进程检查 | 测试和构建已退出，没有本次任务遗留的 Node 或浏览器进程 |

全量测试命令：

```bash
perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 \
  --test --test-concurrency=2 --test-timeout=60000 tests/*.test.mjs
```

音频行为以模拟 WebAudio 的单测验证，本阶段未执行浏览器听感验收或 E2E。
