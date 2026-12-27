# 街景零件库

漫游街景的离线工具。产物在 `public/assets/street/`，运行时代码在 `src/world/roam/streets/`。

城市布局（楼、路、场所）改动后，`tests/roam-streets.test.mjs` 会报“城市布局已改动”，这时需要重新执行第 2、4 步。

## 重新生成

需要 Blender 和支持 Metal 的 Mac。下面的 `工作目录` 放在仓库外。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender

# 1. 下载原始素材（Poly Haven，CC0）。字体 NotoSansSC-Bold.otf、BarlowCondensed-SemiBold.ttf 放进 工作目录/fonts
node tools/street-kit/fetch.mjs 工作目录/assets brick_wall_006:tex:1k white_sandstone_bricks_03:tex:1k brushed_concrete:tex:1k \
  exterior_wall_cladding:tex:1k rectangular_facade_tiles:tex:1k brick_pavement_02:tex:1k \
  fire_hydrant:model:1k metal_trash_can:model:1k painted_wooden_bench:model:1k

# 2. 导出一个城区的布局与街景计划：cbd 金融区、mkt 市集、civ 市政区、mid 中心区（体育场周围）、city 外城（其余全部街区，自动避开前四区）。同时写出 plan.json
node tools/street-kit/layout.mjs 工作目录/scene.json cbd

# 3. 零件库（约 10 秒）、贴图与道具（约 15 秒）
$B -b --factory-startup -P tools/street-kit/blender/kit.py -- 工作目录/fonts 工作目录/out 96
$B -b --factory-startup -P tools/street-kit/blender/assets.py -- 工作目录/assets 工作目录/out

# 3.1 做旧零件和贴花图集
$B -b --factory-startup -P tools/street-kit/blender/wear.py -- 工作目录/out
node tools/street-kit/decals.mjs 工作目录/fonts 工作目录/out

# 3.2 交易所和汇兑所的写实外壳（约 1.5 分钟）。环境变量 LANDMARK=fx 或 exchange 可只做一栋
$B -b --factory-startup -P tools/street-kit/blender/landmarks.py -- 工作目录/out 128 2048

# 4. 该城区的地面光照图与路缘，每个城区各跑一次（图片边长 4096、64 次采样，M1 Max 上约需四分钟，分 16 块烘焙并显示进度）
#    环境变量 KERB=1 时只重算路缘，不烘焙光照
$B -b --factory-startup -P tools/street-kit/blender/ground.py -- 工作目录/scene.json 工作目录/out 4096 64

# 5. 车辆（Gazebo Fuel，两款货车为 CC BY 4.0，其余 CC0，署名见 cars-LICENSE.txt）：下载九款车，解压到 工作目录/cars/<名称>/x，再合并
for n in Hatchback SUV Pickup "Prius Hybrid" Bus Ambulance "Fire truck" TruckBox TruckDelivery; do d="工作目录/cars/${n// /_}"; mkdir -p "$d"
  curl -sSL "https://fuel.gazebosim.org/1.0/OpenRobotics/models/${n// /%20}.zip" -o "$d/m.zip" && unzip -qo "$d/m.zip" -d "$d/x"; done
$B -b --factory-startup -P tools/street-kit/blender/cars.py -- 工作目录/cars 工作目录/out

# 6. 行人（Microsoft Rocketbox，MIT，原始素材约 1 GB）：下载、减面、合并贴图，输出到 工作目录/people/out
zsh tools/street-kit/people.sh 工作目录/people

# 7. 把 工作目录/out 、工作目录/people/out 的全部文件和 plan.json 复制到 public/assets/street/
#    市集、市政区、中心区和外城只需第 2、4 步的 plan.json、ground.json、ground-light.jpg、kerb.png、kerb.bin，分别放进其中的 mkt/、civ/、mid/、city/
```

外城的 `plan.json` 用 `src/world/roam/streets/packed.js` 的紧凑格式，页面读取时还原。外城铺地图每像素约 1.2 米，进入前四个城区后页面换用各区自己的细图。

车辆图集为 4×3 格，车身依次排列，第 11 格放车轮；新增车型时在 `cars.py` 的 `CARS` 末尾追加。运钞车 `van` 是去掉标志的救护车。

城区名后面再传 `0` 时不补建临街店铺。各城区的楼型、墙面和补建层数在 `layout.mjs` 的 `DISTRICTS` 里。

## 夜市外景

摊位、牌楼、灯串布局和广场灯光一起烘焙，输出 `market.bin`、`market.json` 和三张 `market-*.webp`，由 `src/world/night-market.js` 读取。

```bash
node tools/street-kit/market-signs.mjs 工作目录/fonts 工作目录/signs.png
cd tools/street-kit/blender
# 三段互不依赖，可同时跑；M1 Max 上共约 2.5 分钟。试样用 24 次采样、边长 1024，约 20 秒
for s in stalls ground; do STAGE=$s $B -b --factory-startup -P market.py -- 工作目录/signs.png 工作目录/out 128 3072 & done
STAGE=gate $B -b --factory-startup -P market.py -- 工作目录/signs.png 工作目录/out 96 2048 & wait
STAGE=merge $B -b --factory-startup -P market.py -- 工作目录/signs.png 工作目录/out
```

把 `工作目录/out/market*` 复制到 `public/assets/street/`。改布局时改 `market_bake.py` 的 `layout`，三段都要重跑。

## 室内写实层的素材

输出到 `public/assets/venue/`，供 `src/venue/realism/` 使用。

```bash
# 1. 六层表面贴图（木、灰泥、漆、亚麻、皮、混凝土）
node tools/street-kit/fetch.mjs 工作目录/surfaces american_walnut_veneer:tex:1k painted_plaster_wall:tex:1k plastered_wall_04:tex:1k \
  rough_linen:tex:1k brown_leather:tex:1k concrete_floor_02:tex:1k
$B -b --factory-startup -P tools/venue-kit/surfaces.py -- 工作目录/surfaces 工作目录/out

# 2. 两棵树，从 public/assets/street/kit.glb 取出
python3 tools/venue-kit/trees.py
```

工装人物用 `tools/street-kit/blender/people.py`，运行前设环境变量 `SET=staff`，输出以 `staff` 开头。`people.sh` 不会下载这一组素材，需要另外从 Rocketbox 仓库取 7 个人物、坐姿和工作动作，以及 `head_color_a`、`helmet_color`、`tools_color`、`equipment_color` 贴图。


比赛场的球员和观众：

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender
# 1. 球员：两名 Rocketbox 运动员加八张脸，输出 players.bin、players.json 和贴图
$B -b --factory-startup -P tools/street-kit/blender/athletes.py -- 工作目录/match 工作目录/match/out
# 2. 看台观众图块：人物读取 public/assets/street/people*，输出 crowd.webp、crowd-mask.webp
$B -b --factory-startup -P tools/street-kit/blender/spectators.py -- 工作目录/match 工作目录/match/out
```

`工作目录/match` 需含 `av/`（人物）和 `anim/*.fbx`（动作），取自 Rocketbox 仓库；草皮贴图是 ambientCG 的 Grass004，缩小后直接转成 WebP。

## 打包与还原

Blender 脚本写出的仍是 `.bin`、`.glb`、`.png` 和 `.jpg`。复制到 `public/assets/` 后再打包，页面只读打包后的文件：

```bash
# 网格、模型和底图几何 → .pack（写完逐字节核对，再删原文件）；人物、外壳和夜市要和同名 .json 放在一起
MESHOPT=某目录/node_modules/meshoptimizer node tools/pack-assets.mjs public/assets/street/*.bin public/assets/street/*.glb
# PNG → 无损 WebP（逐像素核对）；JPEG → 高质量 WebP
SHARP=某目录/node_modules/sharp node tools/pack-assets.mjs --webp public/assets/street/kerb.png public/assets/street/ground-light.jpg
# 路缘图再去掉着色器用不到的数值，约小四成五，画面不变；--check 只核对不写入
SHARP=某目录/node_modules/sharp node tools/street-kit/slim-kerb.mjs public/assets/street/kerb.webp
# 需要原文件时（观众图块、树、室外底图等脚本读取 people.bin、kit.glb、cars.glb、trees.glb、leaf.png）
node tools/pack-assets.mjs --unpack 输出目录 public/assets/street/kit.pack
```
