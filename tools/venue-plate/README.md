# 场所底图工具

把场所的静态部分搬进 Blender，换上真实材质和灯光，用 Cycles 路径追踪出图，再从原机位投射回真实几何。人物、屏幕、文字牌和随链上数据变化的件仍由页面实时绘制。

## 流程

```bash
# 1. 导出：需要开发服务在运行。隔一段时间导出两次
node tools/venue-plate/export.mjs 8941 导出 fx vault
node tools/venue-plate/export.mjs 8941 导出二 fx vault
# 2. 对比两次导出，把随数据变化的网格标成会动，避免烘进底图
node tools/venue-plate/drift.mjs 导出 导出二
# 3. 试渲：约 10 秒一处，生成 输出/fx.jpg
blender -b --factory-startup -P tools/venue-plate/build.py -- fx 导出 素材 输出 1000 20
# 4. 正式出图：约两分钟一处
blender -b --factory-startup -P tools/venue-plate/build.py -- fx 导出 素材 输出 4096 64 final
# 5. 压缩后写入 public/assets/venue/plate/
MESHOPT=某目录/node_modules/meshoptimizer node tools/venue-plate/pack.mjs 输出 fx
MESHOPT=某目录/node_modules/meshoptimizer node tools/pack-assets.mjs public/assets/venue/plate/fx.bin   # 再压成页面读取的 .pack
```

`素材` 目录放 Poly Haven 的 CC0 贴图，每种一个文件夹，内含 `diff.jpg`、`nor.jpg`、`arm.jpg`；另有自制的 `夜城全景.exr`，供窗玻璃按视线方向取景，用下面的命令生成（约 20 秒）：

```bash
blender -b --factory-startup -P tools/venue-plate/panorama.py -- 导出/fx.json 素材
```

所用贴图列在 `CREDITS.md`。`meshoptimizer` 只在打包时用，装在项目外即可。

## 文件

| 文件 | 作用 |
|---|---|
| `export.mjs` | 从开发服务导出几何、材质、贴图、灯光和机位，标出会动的件 |
| `drift.mjs` | 对比两次导出，标出随链上数据变化的件 |
| `stage.py` | 搭建库：材质、造件、灯、夜城、出图、裁面 |
| `auto.py` | 场所脚本没有处理的网格按颜色和尺寸自动选材质 |
| `hall.py` | 两层挑高大厅：石柱、回廊、拱窗、藻井、吊灯 |
| `outdoor.py` | 湿地面、水面、临街楼、车、树影 |
| `panorama.py` | 窗外 360° 夜城全景：远处高楼、脚下的低层街区、街道和车灯 |
| `coast.py` | 隔海相望的城市：堤岸、滨海路、入城大道和逐层升高的楼群，只进背景图 |
| `venues/*.py` | 每处场所一份：材质、灯光、需要重做的件 |
| `build.py`、`preview.py`、`pack.mjs` | 入口、按页面色调预览、压缩打包 |

## 场所脚本约定

- 坐标一律写场所坐标 `(x, y, z)`，y 朝上。
- `LOOK`：`power` 灯光倍率，`key` 画面平均亮度，曝光据此自动计算。
- `EYES`：推近和拖动时镜头会到的位置，裁面时保留这些位置看得到的面。
- `SIDES`：成交时镜头推近到的机位，每项为（机位、朝向、半宽半高的正切），同一场所各项画幅比例要一致。出图时另存 `场所-side.webp`，`pack.mjs` 会一并复制。机位改了要同步改这里并重出底图。
- `FOLD`：高楼超出底图的楼层按层高折回低区取色。
- `LOOK['back']`：镜头会推近或拖动的露天场所设为真，另出一张没有前景的背景（`场所-back.webp`）。值为真时页面把它放在很远处；写成米数（跨链桥为 232）时放在那个距离，拖动时与桥头对齐。低于 -5 米的水面被前景挡住时改取背景图，因此背景里要有完整水面。
- `LOOK['reach']`：相机能看到的最远距离，默认 500 米。远处有天际线时要放大，不然只剩最近一圈楼，窗格会显得过大。
- `LOOK['view']`：窗外夜城的亮度倍率，默认 1。室内灯很强的场所可调高。
- `look['paint']`：按原颜色指定材质，相近的颜色也会匹配。
- 只替换原有的件，不新增陈设，不出现真实品牌。
- 改了场所几何或配色后要重新导出并出图，否则页面认不出要隐藏的原件。
