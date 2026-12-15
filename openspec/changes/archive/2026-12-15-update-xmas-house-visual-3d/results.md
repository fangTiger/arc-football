# 圣诞小屋视觉改版 · 批次 1 验收

验收依据为《[手作微缩客厅](../../../docs/plans/2026-12-16-xmas-house-visual-overhaul.md)》第 7 节批次 1，截图存于 `output/city-map-e2e/`。材质、装饰、贴花、框画均由程序生成。

## 逐项验收

| 检查项 | 截图或结果 |
|---|---|
| 全屋构图 | 从门口斜看，壁炉和冷杉分居画面左右，沙发扶手在左下，地板铺向画面纵深。[客厅](../../../output/city-map-e2e/xmas-house-v2-room.png) |
| 炉火暖区与房间暗部 | 炉膛向炉台和地毯投橙色暖光，墙角和天花板留暗。全屋截图从地毯炉光区和天花板各取一个小块，线性亮度相差约 4.6 档。台灯、落地灯的布纹和暖光范围可以辨认。[客厅](../../../output/city-map-e2e/xmas-house-v2-room.png) · [窗边书桌](../../../output/city-map-e2e/xmas-house-v2-desk.png) |
| 窗格光与树影 | 窗光使用带十字窗格的光斑贴图。两盏聚光灯分别投射窗外和炉前阴影，进屋、切换站点、装饰及主要时段变化时更新。[客厅](../../../output/city-map-e2e/xmas-house-v2-room.png) · [清晨](../../../output/city-map-e2e/xmas-house-v2-morning-late-dawn.png) |
| 表面材质 | 木纹、砖缝和灰浆、枝叶壁纸、亚麻、毛毡及编织地毯可区分。砖和地毯色图为 1024²，法线为分行生成的 512² Sobel 贴图。[客厅](../../../output/city-map-e2e/xmas-house-v2-room.png) · [手作桌](../../../output/city-map-e2e/xmas-house-v2-craft.png) |
| 家具圆角与车削 | 主桌面、盒体、坐垫有圆角，桌腿和烛台采用车削轮廓。手作台露出剪刀和纸屑，书桌焦面覆盖纸和笔。[手作桌](../../../output/city-map-e2e/xmas-house-v2-craft.png) · [书桌](../../../output/city-map-e2e/xmas-house-v2-desk.png) |
| 景深与前景 | 站点随镜头拉焦，近处沙发或椅背柔焦，纸面开启时降低背景曝光。操作拖拽时减弱景深，系统减少动态效果关闭镜头呼吸与视差。[客厅](../../../output/city-map-e2e/xmas-house-v2-room.png) · [树](../../../output/city-map-e2e/xmas-house-v2-tree.png) · [信纸](../../../output/city-map-e2e/xmas-house-v2-eve-letter.png) |
| 灰猫与收音机 | 猫有圆脸、闭眼、白爪和灰虎斑。胡桃木收音机在沙发边几上，炉边机位的机壳包围盒在画外，热区按面板遮挡裁切。[沙发](../../../output/city-map-e2e/xmas-house-v2-sofa.png) · [炉边](../../../output/city-map-e2e/xmas-house-v2-fireside.png) |
| 雪夜港湾画 | 256² 城市快照经过笔触采样，并以程序笔触补画雪脊、码头房舍和倒影。炉架保留另一幅小屋和猫的蜡笔画。[客厅](../../../output/city-map-e2e/xmas-house-v2-room.png) · [壁炉](../../../output/city-map-e2e/xmas-house-v2-hearth.png) |
| 炉架花环与灯罩 | 花环的三段垂弧长度不同，针叶间点缀干橙、松果、黄铜铃和暖灯。落地灯和台灯是透光亚麻罩，可看到褶纹。[壁炉](../../../output/city-map-e2e/xmas-house-v2-hearth.png) · [书桌](../../../output/city-map-e2e/xmas-house-v2-desk.png) |
| 冷杉、灯和饰品 | 九层主枝支撑 1,072 张针叶卡，有可见的枝间空隙和树干。两串共 120 颗灯沿原路径排列，玻璃 C7 灯的光斑小于窗外灯斑。保留修灯按钮与饰品位置，用立体模型和沿用的彩绘表现饰品。[点亮](../../../output/city-map-e2e/xmas-house-v2-lit.png) · [松灯泡](../../../output/city-map-e2e/xmas-house-v2-loose.png) · [饰品](../../../output/city-map-e2e/xmas-house-v2-heirloom.png) |
| 金色引导带 | 金色细管沿既有采样路径绕树，深色针叶之间可读，原来分段拖动、挂饰和修灯流程通过回归。[引导](../../../output/city-map-e2e/xmas-house-v2-spiral.png) |
| 六只长袜和炉膛 | 长袜和点心镜头中可看见六个挂位、炉膛和右侧入画的树枝；收音机在画外。测试仍操作两端挂钩及拨火棍。[长袜](../../../output/city-map-e2e/xmas-house-v2-eve-stockings.png) · [点心](../../../output/city-map-e2e/xmas-house-v2-eve-treats.png) |
| 炉边火焰 | 同一个噪声着色器绘制三片交叉火焰，炭裂纹随炉火变化。拨火、添柴与火星相联，猫在低机位前景柔焦。[炉边](../../../output/city-map-e2e/xmas-house-v2-fireside.png) · [清晨炉边](../../../output/city-map-e2e/xmas-house-v2-eve-fireside.png) |
| 午夜 | 落地灯熄灭，环境偏冷，树灯和炉膛余烬聚焦，保留原有的煤灰和响铃流程。[午夜](../../../output/city-map-e2e/xmas-house-v2-eve-midnight.png) |
| 清晨 | 窗光从更低的角度入射，提高蓝白环境光；炉火主光使用夜间标称强度的 40%。封炉在既有存档中继续保持余烬。[清晨](../../../output/city-map-e2e/xmas-house-v2-morning-late-dawn.png) |
| 沙发和脚印 | 圆钝坐垫、深靛格纹毛毯、灰猫纸箱。十八枚煤灰靴印合并为一个贴花网格，保留断开的鞋头、鞋跟和渐淡的痕迹。[沙发](../../../output/city-map-e2e/xmas-house-v2-sofa.png) · [拉炮](../../../output/city-map-e2e/xmas-house-v2-morning-cracker.png) |
| 城市前后 | 城市默认保持原有后期。小屋窗光按方案调整为 `#FFD9A0`。回到城市时移除景深及深度贴图并恢复原泛光和调色。[总览前](../../../output/city-map-e2e/xmas-house-v2-city-overview-before.png) · [总览后](../../../output/city-map-e2e/xmas-house-v2-city-overview-after.png) · [小屋外观前](../../../output/city-map-e2e/xmas-house-v2-exterior-before.png) · [小屋外观后](../../../output/city-map-e2e/xmas-house-v2-exterior.png) |

在同一构建、相同室内机位下对照 AgX 与 ACES。AgX 较能保留树针、灰猫和暗部木纹，炉火外沿的橙红变化也更柔和，因此选用 AgX。[AgX](../../../output/city-map-e2e/xmas-house-v2-grade-agx.png) · [ACES](../../../output/city-map-e2e/xmas-house-v2-grade-aces.png)

## 验证与性能

离线 Playwright，1440×900 CSS 像素，像素比 1.75。绘制数和三角面含场景与后期整帧。参考线取 180 次绘制、35 万三角面。

| 镜头 | 绘制调用 | 三角面 |
|---|---:|---:|
| 客厅 | 132 | 170,772 |
| 树 | 123 | 165,088 |
| 壁炉 | 97 | 150,360 |
| 书桌 | 54 | 126,068 |
| 手作桌 | 64 | 120,232 |
| 沙发 | 76 | 126,418 |
| 点亮且挂饰后的树（像素比 1） | 135 | 191,884 |

- 静态阴影为两张 1024² 贴图。光强闪烁、呼吸、火星和飘雪无需重绘；材质和阴影数据由房间所有者释放。
- 程序纹理空闲任务累计约 121.6 毫秒，最长一段 6.3 毫秒，待生成队列为零。另计 PMREM 创建 38.3 毫秒。
- 材质、纹理与环境反射约 30.9 MiB。像素比 1.75 时，半分辨率景深缓冲与全分辨率解析深度另增约 22.7 MiB，合计约 53.6 MiB。这是按像素格式估算的占用，树上独立贴图、阴影底层附件和驱动额外分配单列。景深 GPU 中位 4.84 毫秒（47 个有效样本），CPU 提交均值 0.05 毫秒。
- 景深超过 1 毫秒、上述合计超过 48 MiB，空闲生成最长一段超过 6 毫秒，端到端只发出告警。机位和整帧绘制量保留，无新的降级逻辑。
- 全屋截图的 Rec.709 编码亮度均值由 0.297 降至 0.199，下降约 32.9%。按 HSV 色相 0–25°、饱和度大于 0.45 统计，红橙像素占比从约 52.0% 降至 33.4%，仍高于方案的 15% 可选参考值。
- 两张城市总览以相同视角和季节日期采集。RGB 通道绝对差的均值是 0.54 / 255，98.5% 的像素各通道差值均小于等于 5。余差包含实时雪、渲染颗粒、车流和界面时间。[城市并排对照](../../../output/city-map-e2e/xmas-house-v2-city-overview-comparison.png)
- 主入口 JavaScript 为 213,190 B gzip，相对基线增加 64 B。小屋效果代码位于独立的 `house-*.js`，其 JavaScript 为 127.52 kB gzip；地图静态 JavaScript 为 435.156 kB gzip。构建检查通过。


## 回归结果

- 小屋相关单测 76 项全部通过。附加覆盖包括静态阴影更新、收音机投影范围、程序随机种子、针叶与灯泡数、火焰贴片及灰猫几何。
- 19 个小屋端到端用例和城市节日装束对照用例通过。修复清单被收音机热区拦截的问题后，原用例继续按真实按钮操作；补测从新茶几直接点开布面书。清晨复拍增加遮罩退场条件，并修复系统关闭动画时遮罩无法自动清除的问题。
- 23 张验收截图通过文件检查，所列画面逐张检查。第一次取景后提高冷侧补光、优化窗景和织物法线，并校准全屋、壁炉和茶几取景。定帧对照保留 AgX。
- 构建、分块检查、JavaScript 语法和 OpenSpec 严格校验通过。

## 复验命令

- 本地单测使用 `node --max-old-space-size=4096 --test --test-concurrency=1 --test-timeout=60000 tests/xmas-house-*.test.mjs`，外层限时 120 秒。
- 构建使用 `NODE_OPTIONS=--max-old-space-size=4096 npm run build`，外层限时 300 秒；另执行 `node --max-old-space-size=4096 tools/check-bundle.mjs`。
- 端到端使用 `CITY_E2E_PORT=8962`、`CITY_E2E_FILTER` 与 `node --max-old-space-size=4096 tests/e2e-city.mjs`，单轮限时 600 秒。城市总览从相同的节日装束用例采集。
- OpenSpec 使用 `openspec validate update-xmas-house-visual-3d --strict`。
