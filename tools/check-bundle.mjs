// 城市构建体积和源码自查。Vite 的 kB 单位为 1,000 字节。
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { transformWithEsbuild } from 'vite';
import { fixedFacilityGroup } from '../src/venue/fixed-facilities.js';
import { storyArt } from '../src/world/story-art-data.js';
import { recordingPlaylistForPhase } from '../src/season/xmas/audio/recordings.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'));
const logDir = new URL('log/', root);
mkdirSync(logDir, { recursive: true });
function log(message) {
  console.log(message);
  appendFileSync(new URL('e2e-city_2026-12-05.log', logDir), message + '\n');
}

const size = file => gzipSync(readFileSync(new URL(file, dist))).length;
function budget(label, files, max) {
  const bytes = files.reduce((total, file) => total + size(file), 0);
  log(label + ' ' + (bytes / 1000).toFixed(3) + ' kB gzip，预算 ' + max / 1000 + ' kB · ' + files.join('、'));
  assert.ok(bytes <= max, label + '超出体积预算');
  return bytes;
}

// 递归统计构建清单记录的依赖。深挖检查还会跟随按需加载的分块。
function related(entry, shared = [], { followDynamic = () => false, entries = manifest } = {}) {
  const seen = new Set();
  const files = new Set();
  function visit(key) {
    if (seen.has(key)) return;
    seen.add(key);
    const asset = entries[key];
    assert.ok(asset, '构建清单缺少 ' + key);
    if (shared.includes(asset.file)) return;
    for (const file of [asset.file, ...(asset.css ?? []), ...(asset.assets ?? [])]) files.add(file);
    for (const imported of asset.imports ?? []) visit(imported);
    if (followDynamic(key)) {
      for (const imported of asset.dynamicImports ?? []) visit(imported);
    }
  }
  visit(entry);
  return [...files].filter(file => !shared.includes(file));
}

const index = manifest['index.html'].file;
assert.match(index, /^assets\/index-[^/]+\.js$/);
const initial = related('index.html');
// public/games 的静态文件随构建复制，只有打开内嵌游戏后才加载。
assert.ok(initial.every(file => !file.startsWith('games/')), '内嵌游戏资源不能进入首包依赖');
const games = new URL('games/', dist);
if (existsSync(games)) {
  const files = readdirSync(games, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  const plain = files.reduce((total, entry) => total + readFileSync(entry.parentPath + '/' + entry.name).length, 0);
  log('内嵌游戏 public/games/ ' + (plain / 1000).toFixed(3) + ' kB 原始体积（' + files.length + ' 个文件，按需加载）');
}
const initialJavaScript = initial.filter(file => file.endsWith('.js'));
// 以城市体验打磨前的构建为基线，早期各场所的基线继续用于对比。
const beforeGoldApartmentsGzip = 206_703;
// 体育场从首屏即可折叠，给共用状态、按钮和样式单独预留体积。
const hudHideJsBudget = 750;
const hudHideTotalBudget = 1_200;
// 12-08 链上扩展常驻首包的部分：交易解剖的折叠外壳与共享回执缓存、查地址面板“城市足迹”的渲染与按需加载入口。
// 解码规则、场所名、步骤与足迹文案、足迹计算都已按需加载，这里只给外壳留额度（以 da781b7 复测 209,745 B 为基线实测）。
const onchainShellJsBudget = 2_000;
// Vite 首包只增加节日分块索引和共用 Three.js 导出，实测相对基线增加约 0.27 kB。
// 阶段 E/F 保持渲染按需加载，首包仅保留体育场门控、声音入口与预取索引。
// 小屋只在外壳登记地点、旧链接和声音去向。实测首包增加约 170 B gzip，另留构建哈希波动。
// 共用引擎的场景后期回调增加约 70 B，效果实现随小屋异步加载。
const xmasShellBudget = 1_200 + 220 + 100;
// 地图增加节日样本转发、看台积雪、待演队列和可点礼物接线，几何与面板仍在节日分块。
// 小屋拾取、导览末站、深链提示和原镜头保留约需 0.5 kB，室内及陈设不得静态加载。
const xmasMapBudget = 6_700 + 550;
// 比赛场写实层按需加载，首包只多出入口和待接管部件的引用，实测约 0.32 kB，原余量约 0.2 kB。
const matchShellBudget = 200, matchShellTotalBudget = 330;
export const initialGzip = budget('首包 JavaScript', initialJavaScript, 207_678 + 1_500 + hudHideJsBudget + onchainShellJsBudget + xmasShellBudget + matchShellBudget);
// 同一批外壳加上它们的样式。
const onchainShellTotalBudget = 2_200;
// GLTFLoader 仍是动态依赖。Three.js 的单体内核共用分块因车模支持增加约 10.7 kB gzip，
// 首包 JS 仍用现行上限，只有包含样式的上限需另补约 0.6 kB。
const roamSharedThreeBudget = 10_900;
const roamShellTotalBudget = 650;
// 首包的动态依赖表记录题图分块路径，正文及样式仍留在共享分块。
const storyArtImportTableBudget = 80;
// 录制模式的路由匹配与动态加载入口随首包交付，波纹和录制样式按需加载。
const promoCaptureShellBudget = 440;
budget('首包 JavaScript 与样式', initial, 214_244 + 1_500 + hudHideTotalBudget + onchainShellTotalBudget + roamShellTotalBudget + storyArtImportTableBudget + promoCaptureShellBudget + xmasShellBudget + matchShellTotalBudget);
const promoCapture = manifest['src/ui/promo-capture.js'];
assert.ok(promoCapture?.isDynamicEntry && [promoCapture.file, ...(promoCapture.css ?? [])].every(file => !initial.includes(file)),
  '录制脚本与样式应按需加载');
const about = manifest['src/world/about.js'];
assert.ok(about?.isDynamicEntry && !initial.includes(about.file), '简介文案应按需加载');
// 第八期阶段 A 构建的首包为 206.30 kB gzip。
export const beforeBazaarKeysGzip = 206_300;
log('第八期首包增量约 ' + (initialGzip - beforeBazaarKeysGzip) + ' B gzip');
// 漫游静态复用路网和场地数据后，Rollup 可用共用分块名记录城市入口。
const cityEntry = manifest['index.html'].dynamicImports.find(key => manifest[key]?.name === 'city');
assert.ok(cityEntry && manifest[cityEntry].isDynamicEntry, '构建清单缺少城市动态入口');
const city = manifest[cityEntry].file;
assert.match(city, /^assets\/city-[^/]+\.js$/);
// 城市原预算加上远景合批、贴图采样和切换逻辑的 1.5 kB；外观及内景仍分别计算。
// 地图介绍卡、放映入口和取景逻辑新增 0.5 kB 余量。
// 对岸天际线、港湾船只与市集街景同随地图加载，首包另有独立检查。
const harbourSkylineBudget = 10_000;
// 低云、星空和分层雾随城市加载。
const exteriorAtmosphereBudget = 500;
// 路面标线、倒影及岸线着色，近景陈设仍单独按需加载。
const exteriorReflectionBudget = 1_400;
// GPU 车流与近景加载入口随地图交付，行人与铺装仍按需加载。
const ambientTrafficBudget = 3_600;
// 城市夜景的着色器、程序化环境反射与原有镜头动效随地图加载。
const cityLookBudget = 4_000;
// 公园与铺装着色、园灯布局和街区彩灯共占约 2.7 kB gzip。
const groundAccentsBudget = 2_800;
// 箱垛着色、灯下光池、场桥与集卡随地图加载，实测增加约 1.92 kB gzip。
const dockYardBudget = 1_900;
// 全局查地址入口增加少量控制逻辑、按钮和引导文案，查询面板仍按需加载。
const lookupEntryCityBudget = 450;
const lookupEntryShellBudget = 200;
// 地图近期快照入口、标签与共用滚动样式的分块链接。
const recentCityBudget = 560;
// 街道相交裁切、端点诊断、场地铺装与街具同随地图加载。
const venueSitesBudget = 9_300; // 场地共用路缘、前庭视廊和窄屏取景随地图分块加载。
// 两座金融地标的取景和汇兑所程序化立面随城市分块交付。
const exchangeFxCityBudget = 1_200;
// 实例着色器、自适应分级与双语近期提示随地图加载。
const citySpectacleBudget = 9_000;
// 统一路面覆盖图、路口标线和漫游启停控制随地图加载。
const roamingRoadBudget = 4_200;
// 地图只常驻候选分发、实例池扩展与总览详情接线。
const chaseCityBudget = 700;
// 第二轮把海面涟漪、低空雾带和云内闪光并入现有材质，城市静态代码实测增加约 1.5 kB。
const weatherMaterialBudget = 1_550;
// 新手引导的双语文案、交互和模式接线随城市加载，实测城市分块增加约 1.26 kB gzip。
const cityGuideBudget = 1_500;
// 造币厂两翼、采光带和金库铜穹顶只随城市分块交付。
const financeExteriorRoundTwoBudget = 1_650;
// 介绍卡与引导接线随 3D 城市加载，实测增加约 0.27 kB gzip。
const storyArtMapWiringBudget = 400;
// 脉搏条独立测量读数宽度，并随 HUD 一起释放观察器。
const pulseBarLayoutBudget = 120;
// 环绕的输入状态与悬停卡跟随随地图加载，gzip 实测增量约 0.42 kB。
const idleOrbitMapBudget = 550;
const promoCaptureHintBudget = 100;
// 城市保留悬停和可见性接线，调度器与资源清单在首帧之后加载。
const venuePrefetchWiringBudget = 550;
// 体育场近景的菱形灯腔、看台座位人形和草皮质感，全部是着色器文本，约 2 kB
const stadiumCloseupBudget = 2_300;
budget('3D 城市分块', [city], 60_500 + stadiumCloseupBudget + 2_000 + 500 + harbourSkylineBudget
  + exteriorAtmosphereBudget + exteriorReflectionBudget + ambientTrafficBudget + cityLookBudget + groundAccentsBudget + dockYardBudget + lookupEntryCityBudget + recentCityBudget + exchangeFxCityBudget + venueSitesBudget + citySpectacleBudget + roamingRoadBudget + weatherMaterialBudget + cityGuideBudget + financeExteriorRoundTwoBudget + storyArtMapWiringBudget + pulseBarLayoutBudget + idleOrbitMapBudget + promoCaptureHintBudget + venuePrefetchWiringBudget + xmasMapBudget);
assert.ok(!initial.includes(city), '地图车流不能进入首包依赖');
const mapFiles = related(cityEntry);
const skyline = 'src/world/skyline/index.js';
assert.ok(manifest[cityEntry].dynamicImports?.includes(skyline) && manifest[skyline]?.isDynamicEntry
  && ![...initial, ...mapFiles].includes(manifest[skyline].file), '俯瞰写实层应从地图按需加载');
// 按真实尺寸成组亮灭的夜窗，俯瞰、对岸和漫游远景共用一份
const nightWindowsBudget = 600;
// 对岸街网的光照、坡地铺面与岸边倒影
const farShoreBudget = 500;
// 普通楼房的屋顶零件、墙面细部和首层店面，实测增加约 4.05 kB
const ordinaryBuildingsBudget = 4_300;
budget('俯瞰写实层分块', related(skyline, [...initial, ...mapFiles]), 18_000 + nightWindowsBudget + farShoreBudget + ordinaryBuildingsBudget);
const weather = 'src/world/city-weather.js';
const weatherEffects = 'src/world/city-weather-effects.js';
const weatherBase = [...initial, ...mapFiles];
assert.ok(manifest[cityEntry].dynamicImports?.includes(weather) && manifest[weather]?.dynamicImports?.includes(weatherEffects),
  '城市天气应按需加载，并延迟加载雨丝与雷声');
for (const key of [weather, weatherEffects]) {
  assert.ok(manifest[key]?.isDynamicEntry && !weatherBase.includes(manifest[key].file), '天气分块不能进入首包或地图静态依赖');
}
const weatherFiles = related(weather, weatherBase);
budget('城市天气判定与标签', weatherFiles, 7_250);
const xmas = 'src/season/xmas/index.js';
assert.ok(manifest[cityEntry].dynamicImports?.includes(xmas) && manifest[xmas]?.isDynamicEntry
  && !weatherBase.includes(manifest[xmas].file), '节日外景必须独立于地图静态依赖加载');
const xmasManifest = JSON.parse(readFileSync(new URL('xmas-assets.json', dist), 'utf8'));
assert.ok(xmasManifest.includes(manifest[xmas].file), '节日预取清单须包含节日入口');
const xmasClock = 'src/season/xmas/clock-midnights.js';
assert.ok(manifest[cityEntry].dynamicImports?.includes(xmasClock) && manifest[xmasClock]?.isDynamicEntry
  && !weatherBase.includes(manifest[xmasClock].file), '钟楼外景和午夜演出须按节日状态加载');
const xmasStadium = 'src/venue/stadium/winter.js';
assert.ok(manifest[xmasStadium]?.isDynamicEntry && !weatherBase.includes(manifest[xmasStadium].file),
  '冬季体育场布置须独立于首包和地图静态依赖');
const xmasAssets = new Set([...related(xmas, weatherBase), ...related(xmasClock, weatherBase), ...related(xmasStadium, weatherBase)]);
const recordings = recordingPlaylistForPhase('new-years-day');
for (const { src } of recordings) {
  assert.ok(readFileSync(new URL(src, dist)).equals(readFileSync(new URL('public/' + src, root))),
    '节日录音须原样发布为静态文件：' + src);
}
const bundled = Object.values(manifest).flatMap(asset => [asset.file, ...(asset.assets ?? [])]);
assert.ok([...bundled, ...xmasManifest].every(file => !/\.(?:mp3|m4a)$/.test(file)),
  '节日录音不得进入构建依赖或预取清单');
for (const file of readdirSync(new URL('assets/', dist)).filter(file => file.endsWith('.js'))) {
  assert.ok(!/data:audio\/(?:mpeg|mp3|x-mp3|mp4|aac)\b/i.test(readFileSync(new URL('assets/' + file, dist), 'utf8')),
    '录音不得内嵌在 JavaScript 分块：' + file);
}
log('节日录音 ' + recordings.length + ' 首，作为独立文件交付');
// 曲目元数据与播放器计入节日按需资源，录音文件通过 public 独立交付。
const xmasGzip = [...xmasAssets].reduce((total, file) => total + size(file), 0);
log('圣诞节日季按需资源 ' + (xmasGzip / 1000).toFixed(3) + ' kB gzip，参考上限 180 kB');
if (xmasGzip > 180_000) console.warn('圣诞节日季按需资源超过设计参考线');
const bazaarDressing = 'src/venue/bazaar/season-dressing.js';
const bazaarEntry = 'src/venue/bazaar/index.js';
assert.ok(manifest[bazaarDressing]?.isDynamicEntry && manifest[bazaarEntry].dynamicImports?.includes(bazaarDressing)
  && !weatherBase.includes(manifest[bazaarDressing].file) && !xmasAssets.has(manifest[bazaarDressing].file)
  && !related(bazaarEntry).includes(manifest[bazaarDressing].file), '市集室内陈设须在节日进场时单独加载');
const holidayRooms = 'mint bridge dock exchange fx vault lighthouse vending launchpad keys gold apartments workshop lending agents gallery post council cinema arcade newsstand'.split(' ');
const preloadedVenueAssets = Object.values(JSON.parse(readFileSync(new URL('venue-assets.json', dist), 'utf8'))).flat();
const festivePreloads = new Set([...xmasManifest, ...preloadedVenueAssets, ...weatherBase]);
for (const id of holidayRooms) {
  const room = manifest['src/season/xmas/venues/' + id + '.js'];
  assert.ok(room?.isDynamicEntry && !festivePreloads.has(room.file), id + ' 的室内节日陈设须在节日进场时下载');
}
const house = manifest['src/season/xmas/house/index.js'];
assert.ok(house?.isDynamicEntry && !festivePreloads.has(house.file), '圣诞小屋室内须独立懒加载');
const houseStyle = house.css ?? [];
const houseFonts = (house.assets ?? []).filter(file => file.endsWith('.woff2'));
assert.ok(houseStyle.length && houseFonts.length, '小屋需要独立样式和本地字体');
assert.ok([...houseStyle, ...houseFonts].every(file => !festivePreloads.has(file) && !initial.includes(file)),
  '节日预取和首屏不得加载小屋界面资源');
// 切片声明随样式交付。woff2 已压缩，字体分开按原始字节统计。
// 木刻画版、针织及三件特写模型只进入小屋入口。工作线程在翻书或查阅贺卡时请求。
budget('小屋入口与样式', [house.file, ...houseStyle], 192_000);
const housePrintWorkers = readdirSync(new URL('assets/',dist))
  .filter(file => /^print-worker-[^/]+\.js$/.test(file)).map(file => 'assets/' + file);
assert.ok(housePrintWorkers.length === 1 && housePrintWorkers.every(file => !festivePreloads.has(file)),
  '木刻绘图 Worker 只在小屋印刷品打开时请求');
budget('小屋木刻绘图 Worker',housePrintWorkers,8_000);
const latinFonts = houseFonts.filter(file => !file.includes('lxgwwenkai'));
const hanFonts = houseFonts.filter(file => file.includes('lxgwwenkai'));
const rawFontSize = files => files.reduce((total, file) => total + readFileSync(new URL(file, dist)).length, 0);
const latinBytes = rawFontSize(latinFonts);
assert.ok(latinFonts.length === 8 && latinBytes <= 180_000, '小屋拉丁字体超出预算或缺少字重');
assert.ok(hanFonts.length > 1, '文楷需要按 unicode-range 切片交付');
log('小屋拉丁字体 ' + latinBytes + ' B · ' + latinFonts.length + ' 个 woff2');
log('小屋文楷切片 ' + rawFontSize(hanFonts) + ' B · ' + hanFonts.length + ' 个 woff2，只请求显示所需切片');
budget('雨幕与远雷按需分块', related(weatherEffects, [...weatherBase, ...weatherFiles]), 1_600);
// 变更前以同一工具链测得首包 219,770 B gzip。
assert.ok(initial.reduce((sum, file) => sum + size(file), 0) - 219_770 <= 3_000 + xmasShellBudget, '城市天气首包增量超出 3 kB gzip');
const rewindPanel = 'src/world/rewind-panel.js';
assert.ok(manifest[rewindPanel]?.isDynamicEntry && manifest[cityEntry].dynamicImports?.includes(rewindPanel),
  '城市时光机面板和播放控制应从地图按需加载');
const rewindSource = Object.values(manifest).find(asset => asset.name === 'rewind-source');
assert.ok(rewindSource && !initial.includes(rewindSource.file), '时光机录制接线不得进入首包');
for (const file of [manifest[rewindPanel].file, ...(manifest[rewindPanel].css ?? [])]) {
  assert.ok(!initial.includes(file) && !mapFiles.includes(file), '时光机界面不能进入首包或地图静态依赖');
}
const recorderSource = new URL('src/world/rewind-recorder.js', root);
const recorderCode = await transformWithEsbuild(readFileSync(recorderSource, 'utf8'), 'rewind-recorder.js', { minify: true });
const recorderGzip = gzipSync(recorderCode.code).length;
assert.ok(recorderGzip <= 1500, '时光机记录器超出 1.5 kB gzip');
log('时光机记录器 ' + recorderGzip + ' B gzip');
budget('城市时光机按需分块', related(rewindPanel, [...initial, ...mapFiles]), 6_000);
const roaming = 'src/world/roam/index.js';
assert.ok(manifest[roaming]?.isDynamicEntry && manifest[cityEntry].dynamicImports?.includes(roaming),
  '城市必须按需加载漫游入口');
for (const file of [manifest[roaming].file, ...(manifest[roaming].css ?? [])]) {
  assert.ok(!mapFiles.includes(file) && !initial.includes(file), '首包和地图不得预载漫游脚本或样式');
}
// 追光状态、导航与双语故事随漫游加载，并复用交易详情卡分块。
const chaseRoamBudget = 6_900;
// 模型加载器改由漫游和室内写实层共用，拆成独立分块后分开压缩，多出约 0.4 kB
const sharedLoaderBudget = 400;
budget('城市漫游及专用分块', related(roaming, [...initial, ...mapFiles]), 58_000 + chaseRoamBudget + sharedLoaderBudget);
// 写实街景随漫游异步加载，单独计量，不占用漫游原有额度。
const streets = 'src/world/roam/streets/index.js';
assert.ok(manifest[streets]?.isDynamicEntry && manifest[roaming].dynamicImports?.includes(streets), '漫游必须按需加载街景');
assert.ok(!mapFiles.includes(manifest[streets].file) && !initial.includes(manifest[streets].file), '首包和地图不得预载街景');
// 写实行人、车流和外墙改写约占 9.4 kB gzip，动态光影、街道做旧和输出抗锯齿约占 5 kB，进入漫游后才加载。
// 铺满金融区时由 32 kB 调到 41 kB：新增场所外壳、分块生成和远景楼面，只在点击漫游后下载
// 铺到市集和市政区时调到 42 kB：新增城区切换和城区以外的地面改写
// 人物素材读取拆成与室内共用的分块，分开压缩多出约 0.5 kB，调到 42.3 kB
// 城区外楼面的窗内与店内纵深、窗框线脚和中心区接入，实测约 1.8 kB
const streetDepthBudget = 2_100;
// 贴图后台解码与街区地面图后补：代码多 0.4 kB，进漫游前少下约 2.5 MB
const streetLaterMapsBudget = 500;
// 外城：紧凑计划还原、城区切换与铺地拼接、分块零件和新车型约 1.8 kB，远楼夜窗约 2.7 kB
const outerCityBudget = 5_100;
// 远处楼墙复用俯瞰层的墙面代码（暗窗、窗台、壁柱），两个分块共用一个文件，各计一次，实测增加约 0.9 kB。
const distantWallBudget = 1_000;
budget('漫游街景分块', related(streets, [...initial, ...mapFiles, ...related(roaming)]), 42_300 + streetDepthBudget + outerCityBudget + distantWallBudget + streetLaterMapsBudget);

// 真人球员、满座看台和写实草皮只在进入比赛场后下载。
const match = 'src/render/match/index.js';
assert.ok(manifest[match]?.isDynamicEntry && manifest['index.html'].dynamicImports?.includes(match), '比赛场必须按需加载写实层');
assert.ok(!mapFiles.includes(manifest[match].file) && !initial.includes(manifest[match].file), '首包和地图不得预载比赛场写实层');
budget('比赛场写实层分块', related(match, [...initial, ...mapFiles]), 16_000);

// 题图界面由地图、关于和漫游共享，WebP 作为独立静态文件在交互后请求。
const storyChunk = Object.values(manifest).find(asset => asset.name === 'story-art' && asset.file.endsWith('.js'));
assert.ok(storyChunk?.css?.length, '题图应包含共享脚本与样式分块');
const storyFiles = [storyChunk.file, ...storyChunk.css];
assert.ok(storyFiles.every(file => !initial.includes(file)), '应用首包不得预载题图界面');
for (const files of [mapFiles, related('src/world/about.js'), related(roaming)]) {
  assert.ok(storyFiles.every(file => files.includes(file)), '题图界面应共享同一份分块');
}
assert.ok(Object.values(manifest).every(asset =>
  [asset.file, ...(asset.assets ?? [])].every(file => !file.startsWith('stories/'))), '题图资源应独立于分块依赖');
budget('题图共享脚本与样式', storyFiles, 3_500);
for (const { file } of Object.values(storyArt)) {
  for (const width of [720, 1800]) {
    const path = 'stories/' + file + '-' + width + '.webp';
    assert.ok(readFileSync(new URL(path, dist)).equals(readFileSync(new URL('public/' + path, root))),
      '构建应原样复制 ' + path);
  }
}
const registry = manifest['index.html'].dynamicImports.find(key => manifest[key]?.name === 'registry');
assert.ok(registry, '构建清单缺少场所注册入口');
budget('场所注册与共享组件', related(registry, initial), 60000);
const interiors = manifest[registry].dynamicImports ?? [];
const mint = 'src/venue/mint/index.js';
assert.ok(interiors.includes(mint), '造币厂应按需加载');
assert.ok(!initial.includes(manifest[mint].file), '造币厂分块不能进入首包依赖');
const registryFiles = related(registry, initial);
// 室内写实层在进入场所后才下载，低画质和触屏设备不加载
const realism = 'src/venue/realism/index.js';
assert.ok(manifest[realism]?.isDynamicEntry, '室内写实层必须按需加载');
for (const files of [initial, mapFiles, registryFiles]) assert.ok(!files.includes(manifest[realism].file), '首包、地图和场所入口不得预载室内写实层');
// 跨链桥交易车辆换成车模，实测约 0.3 kB
const bridgeFleetBudget = 500;
// 背景图可放在真实距离，水面被前景挡住处改取背景图
const farBackdropBudget = 150;
// 车模与小游戏写实背景共用，拆成独立分块后压缩率略降，实测约 0.8 kB
const sharedCarsBudget = 850;
// 铸币厂、售货机巷和邮局推近机位的侧图取色，加入后整层实测 18.16 kB
const sideViewBudget = 900;
budget('室内写实层分块', related(realism, [...initial, ...mapFiles, ...registryFiles]), 16_000 + bridgeFleetBudget + farBackdropBudget + sharedCarsBudget + sideViewBudget);
const facilityEntry = group => 'src/venue/fixed-facilities/' + group + '.js';
for (const group of new Set(Object.values(fixedFacilityGroup))) {
  const entry = facilityEntry(group);
  assert.ok(interiors.includes(entry) && manifest[entry]?.isDynamicEntry, '固定设施文案应按区域加载');
  budget('固定设施文案 · ' + group, related(entry, [...initial, ...registryFiles]), 2_800);
}
const facilityFiles = (id, shared = initial) => related(facilityEntry(fixedFacilityGroup[id]), shared);
const venueFiles = entry => [...new Set([...registryFiles, ...related(entry, initial), ...facilityFiles(entry.split('/')[2])])];
// 共用拾取、场所 HUD 说明和单区域文案合计占用约 3–4 kB gzip。
const facilityBudget = 4_000;
// 场所共享的放映入口及双语文案单独预留 0.8 kB。
// 共用场所工厂增加快照回放与实时接续，加载器另按需下载。
const recentVenueBudget = 1200;
// 二期增加桌面接续、造币厂原因补查和共用的静默回放处理。
const extendedRecentVenueBudget = 450;
// 共用工厂增加室内写实层的加载、更新和统计入口，人物层交出角色列表，合计约 0.3 kB
const realismHookBudget = 300;
// 跨时段回放和流水分组共用约 1 kB gzip，滚动样式随场所一起加载。
const carryoverVenueBudget = 1_200;
// 关注回顾复用请求超时工具，公共分块重排使造币厂依赖增加约 0.21 kB gzip。
const watchSharedChunkBudget = 250;
const mintFacilityBudget = 2_000;
// 详情卡的录制事件元数据为共用代码，场所内仍按录制参数启用。
const promoCaptureDetailBudget = 75;
budget('造币厂及所需分块', venueFiles(mint), 80_800 + recentVenueBudget + extendedRecentVenueBudget + carryoverVenueBudget + realismHookBudget + watchSharedChunkBudget + mintFacilityBudget + facilityBudget + promoCaptureHintBudget + promoCaptureDetailBudget);
const bridge = 'src/venue/bridge/index.js';
assert.ok(interiors.includes(bridge), '跨链桥应按需加载');
assert.ok(!initial.includes(manifest[bridge].file), '跨链桥分块不能进入首包依赖');
budget('跨链桥入口与样式', [manifest[bridge].file, ...(manifest[bridge].css ?? [])], 80_000);
budget('跨链桥及所需分块', venueFiles(bridge), 80_000 + carryoverVenueBudget + realismHookBudget);
const lighthouse = 'src/venue/lighthouse/index.js';
assert.ok(interiors.includes(lighthouse), '灯塔应按需加载');
assert.ok(!initial.includes(manifest[lighthouse].file), '灯塔不能进入首包依赖');
const flow = 'src/venue/lighthouse/flows.js';
assert.ok(manifest[lighthouse].dynamicImports?.includes(flow), '落点流向图应按需加载');
// 注册入口的动态分支属于各个场所。这里只递归跟随灯塔自身和它的依赖。
const lighthouseFiles = related(lighthouse, initial, { followDynamic: key => key !== registry });
// 每新增一个场所，共享注册表与城市文案都会略增；12-09 加入发射台后由 80 kB 调到 82 kB。
budget('灯塔及深挖所需分块', [...new Set([...registryFiles, ...lighthouseFiles, ...facilityFiles('lighthouse')])], 82_000 + facilityBudget + carryoverVenueBudget + realismHookBudget);
const vending = 'src/venue/vending/index.js';
assert.ok(interiors.includes(vending), '售货机巷应按需加载');
assert.ok(!initial.includes(manifest[vending].file), '售货机巷不能进入首包依赖');
const vendingFiles = related(vending, initial, { followDynamic: key => key === vending });
budget('售货机巷入口与样式', [manifest[vending].file, ...(manifest[vending].css ?? [])], 60_000);
// 12-09 售货机巷室内细节第二轮（电线、霓虹竖牌、消防梯、猫等程序化陈设）约增 2 kB，按需分块上限与灯塔对齐到 80 kB。
budget('售货机巷及所需分块', [...new Set([...venueFiles(vending), ...vendingFiles])], 80_000 + facilityBudget);
// 阶段 B 的首包基线，见阶段 C 的验收记录。
log('售货机巷阶段 C 首包对比增加 ' + (initialGzip - 207_170) + ' B gzip');
const fx = 'src/venue/fx/index.js';
assert.ok(interiors.includes(fx), '汇兑所应按需加载');
assert.ok(!initial.includes(manifest[fx].file), '汇兑所不能进入首包依赖');
export const fxGzip = budget('汇兑所入口与样式', [manifest[fx].file, ...(manifest[fx].css ?? [])], 80_000);
export const fxWithDependenciesGzip = budget('汇兑所及所需分块', venueFiles(fx), 80_000);

const vault = 'src/venue/vault/index.js';
assert.ok(interiors.includes(vault), '金库应按需加载');
assert.ok(!initial.includes(manifest[vault].file), '金库不能进入首包依赖');
export const vaultGzip = budget('金库入口与样式', [manifest[vault].file, ...(manifest[vault].css ?? [])], 80_000);
// 高厅、保险柜墙与延长的运钞通道只随金库入场加载。
const vaultHallBudget = 350;
// 倒影组件改与小游戏共用独立分块，压缩损耗实测约 0.1 kB
const sharedReflectorBudget = 150;
export const vaultWithDependenciesGzip = budget('金库及所需分块', venueFiles(vault), 80_000 + facilityBudget + vaultHallBudget + carryoverVenueBudget + realismHookBudget + sharedReflectorBudget);
export const beforeVaultGzip = 206_248;
log('金库变更的首包增量 ' + (initialGzip - beforeVaultGzip) + ' B gzip');

const liveQuery = 'src/venue/live-query.js';
export const marketGzip = {};
for (const [id, label] of [['bazaar', '夜市'], ['keys', '钥匙铺']]) {
  const entry = 'src/venue/' + id + '/index.js';
  assert.ok(interiors.includes(entry), label + '应按需加载');
  assert.ok(!initial.includes(manifest[entry].file), label + '不能进入首包依赖');
  const entryBytes = budget(label + '入口与样式', [manifest[entry].file, ...(manifest[entry].css ?? [])], 80_000);
  const files = [...new Set([...venueFiles(entry), ...related(liveQuery, initial)])];
  const withDependenciesBytes = budget(label + '及所需分块', files, 80_000 + facilityBudget + carryoverVenueBudget + realismHookBudget);
  marketGzip[id] = { entryBytes, withDependenciesBytes };
}

const examples = /1,284|2,317|2\.1\s*×|1\.0821|5\s*笔\/分|158\s*笔|\b(?:3\.1|1\.2)M\b|34,469,02[01]|186,400\s*USDC|48,200\s*EURC|12\s*笔\/时|2\.45\s*\/分|0\.54\s*(?:秒|s\s*\/\s*block)/;
const htmlSources = new Map([
  ['season/xmas/house/guide.js|ui.innerHTML = markup(s, view, date)', '小屋内置双语卡、固定图形与数字，未插入外部文本'],
  ['i18n.js|e.innerHTML = t(e.dataset.i18nHtml)', '页面静态 data-i18n-html 键对应的内置翻译'],
  ['ui/sound.js|sb.innerHTML = on || armed ? ICON.on : ICON.off', '内置声音开关 SVG'],
  ['ui/sound.js|mb.innerHTML = ICON.music', '内置音乐按钮 SVG'],
  ["ui/badge.js|mark.innerHTML = COIN_SVG + '<b>USDC</b>'", '内置币标 SVG 和 USDC 文本'],
]);
const hits = [];
for (const file of readdirSync(new URL('src/', root), { recursive: true }).sort()) {
  if (!/\.(?:[cm]?js|css|html|json|ts)$/.test(file)) continue;
  const source = readFileSync(new URL('src/' + file, root), 'utf8');
  assert.doesNotMatch(source, examples, file + ' 含原型示意数值');
  assert.doesNotMatch(source, /0x[f]{39}e/i, file + ' 直接写入原生 USDC 日志地址');
  for (const [line, text] of source.split('\n').entries()) {
    if (!text.includes('innerHTML')) continue;
    const matches = [...htmlSources.keys()].filter(key => {
      const [path] = key.split('|', 1);
      return path === file && text.includes(key.slice(path.length + 1) + ';');
    });
    assert.equal(matches.length, 1, file + ':' + (line + 1) + ' 出现未审查的 innerHTML');
    assert.equal(text.split('innerHTML').length, 2, '一行有多处 HTML 写入');
    hits.push(matches[0]);
    log(file + ':' + (line + 1) + ' innerHTML 来源为' + htmlSources.get(matches[0]));
  }
}
assert.deepEqual(hits.sort(), [...htmlSources.keys()].sort(), '更新已审查的 HTML 写入清单');

const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const lock = JSON.parse(readFileSync(new URL('package-lock.json', root), 'utf8')).packages[''];
// Vercel 后台扫描仅在服务端入口使用。
const dependencies = { '@vercel/functions': '^3.9.8', 'd3-force': '3.0.0', three: '0.180.0' };
// 字体依赖只在构建时提供本地 woff2。
const devDependencies = {
  '@fontsource/alegreya': '5.3.1', '@fontsource/alegreya-sc': '5.3.1',
  '@fontsource/im-fell-english': '5.3.1', '@fontsource/kalam': '5.3.1',
  'lxgw-wenkai-screen-webfont': '1.7.0', playwright: '^1.65.1', viem: '^2.57.19', vite: '^7.3.8',
};
for (const manifest of [pkg, lock]) {
  assert.deepEqual(manifest.dependencies, dependencies);
  assert.deepEqual(manifest.devDependencies, devDependencies);
  for (const key of ['optionalDependencies', 'peerDependencies', 'bundledDependencies', 'bundleDependencies']) {
    assert.equal(manifest[key], undefined, '检测到新增依赖声明 ' + key);
  }
}
log('源码自查通过。地址查询和关注地址可定向读取原生 USDC，城市主轮询和场所回填禁止读取。');

log('第九期首包增量 ' + (initialGzip - beforeGoldApartmentsGzip) + ' B gzip');
export const goldApartmentsGzip = {};
// 交易所挂牌原因与场所详情、报告的语言刷新代码合计实测增加 212 B gzip，另留 300 B。
const exchangeLanguageBudget = 512;
// 三面屏墙、侧翼读数、倒影与中央舞台只随交易大厅加载。
const exchangeHallBudget = 850;
// 金店的挑空回廊和展柜在入场时加载，继续使用现有几何分块。
const goldHallBudget = 1_450;
for (const [id, label] of [['gold', '金店'], ['apartments', '公寓楼'], ['exchange', '交易所']]) {
  const entry = 'src/venue/' + id + '/index.js';
  assert.ok(interiors.includes(entry), label + '应按需加载');
  assert.ok(!initial.includes(manifest[entry].file), label + '不能进入首包依赖');
  const entryBytes = budget(label + '入口与样式', [manifest[entry].file, ...(manifest[entry].css ?? [])], 80_000);
  // 交易所新增按需加载的室内窗景、灯具和工位陈设。
  const withDependenciesBytes = budget(label + '及所需分块',
    [...new Set([...venueFiles(entry), ...related(liveQuery, initial)])],
    (id === 'exchange' ? 82_800 + recentVenueBudget + extendedRecentVenueBudget + exchangeLanguageBudget + exchangeHallBudget : 80_000) +
      (id === 'apartments' ? 0 : facilityBudget) + (id === 'gold' ? goldHallBudget : 0) + carryoverVenueBudget + realismHookBudget);
  if (id !== 'exchange') goldApartmentsGzip[id] = { entryBytes, withDependenciesBytes };
}

const gallery = 'src/venue/gallery/index.js';
assert.ok(interiors.includes(gallery) && manifest[gallery]?.isDynamicEntry, '画廊应按需加载');
assert.ok(!initial.includes(manifest[gallery].file) && !mapFiles.includes(manifest[gallery].file),
  '首包和地图不得预载画廊内景');
budget('画廊入口与样式', [manifest[gallery].file, ...(manifest[gallery].css ?? [])], 20_000);
budget('画廊及所需分块', [...new Set([...venueFiles(gallery), ...related(liveQuery, initial)])], 80_000);

const newsstand = 'src/venue/newsstand/index.js';
assert.ok(interiors.includes(newsstand) && !initial.includes(manifest[newsstand].file), '报刊亭分块应按需加载');
assert.ok(!mapFiles.includes(manifest[newsstand].file), '地图不得预加载报刊亭内景');
budget('报刊亭入口与样式', [manifest[newsstand].file, ...(manifest[newsstand].css ?? [])], 80_000);
budget('报刊亭及所需分块', venueFiles(newsstand), 80_000);

// 阶段 A 开始前，同一工具链构建 HEAD 实测 207,964 B gzip。
const beforePostGzip = 207_964;
const post = 'src/venue/post/index.js';
assert.ok(interiors.includes(post) && !initial.includes(manifest[post].file), '邮局分块应按需加载');

log('邮局首包增量 ' + (initialGzip - beforePostGzip) + ' B gzip');
const postEntryGzip = budget('邮局入口与样式', [manifest[post].file, ...(manifest[post].css ?? [])], 60_000);
// 场所注册入口及其静态依赖在调用 loadVenue 前已加载，上方单独校验。
const postWithDependencies = [...new Set([...venueFiles(post), ...related(liveQuery, initial)])];
budget('邮局进入时新增分块', postWithDependencies.filter(file => !registryFiles.includes(file)), 60_000);
const postWithDependenciesGzip = postWithDependencies.reduce((total, file) => total + size(file), 0);
log('邮局含场所注册与共享组件 ' + (postWithDependenciesGzip / 1000).toFixed(3) + ' kB gzip');
export const postGzip = { entryBytes: postEntryGzip, withDependenciesBytes: postWithDependenciesGzip };

// 游戏厅变更前，同一工作区和工具链构建实测 208,233 B gzip。
const beforeArcadeGzip = 208_233;
const arcade = 'src/venue/arcade/index.js';
assert.ok(interiors.includes(arcade) && !initial.includes(manifest[arcade].file), '游戏厅分块应按需加载');

log('游戏厅首包增量 ' + (initialGzip - beforeArcadeGzip) + ' B gzip');
// 第 2 轮 A 批增加共享的覆盖状态和抽样入口，单独约束本轮增量。
const beforeReviewRound2Gzip = 208_461;
// 链上扩展的常驻外壳另记在 onchainShellJsBudget；da781b7 用当前工具链复测已是 1,284 B，比原上限多出 34 B 的工具链漂移一并计入。
assert.ok(initialGzip - beforeReviewRound2Gzip <= 500 + hudHideJsBudget + 34 + onchainShellJsBudget + xmasShellBudget + matchShellTotalBudget,
  '第 2 轮 A 批至 HUD 折叠及链上扩展外壳的首包增量超出预算');
log('第 2 轮 A 批至 HUD 折叠的首包增量 ' + (initialGzip - beforeReviewRound2Gzip) + ' B gzip');
budget('游戏厅入口与样式', [manifest[arcade].file, ...(manifest[arcade].css ?? [])], 60_000);
budget('游戏厅进入时新增分块', venueFiles(arcade).filter(file => !registryFiles.includes(file)), 60_000);
budget('游戏厅及所需分块', venueFiles(arcade), 80_000);


const sorter = 'src/minigames/sorter/index.js';
const sorterEntry = manifest[sorter];
const cabinetList = Object.values(manifest).find(asset => asset.dynamicImports?.includes(sorter));
assert.ok(sorterEntry?.isDynamicEntry && /^assets\/sorter-[^/]+\.js$/.test(sorterEntry.file)
  && cabinetList, '分拣邮差应从街机配置动态导入独立分块');
const sorterFiles = [sorterEntry.file, ...(sorterEntry.css ?? [])];
for (const files of [initial, related(registry), related(arcade)]) {
  assert.ok(sorterFiles.every(file => !files.includes(file)), '分拣邮差只能在开始玩后加载');
}
log('分拣邮差独立分块 ' + (sorterFiles.reduce((total, file) => total + size(file), 0) / 1000).toFixed(3)
  + ' kB gzip · ' + sorterFiles.join('、'));

const beat = 'src/minigames/beat/index.js';
const beatEntry = manifest[beat];
const arcadeFiles = related(arcade);
assert.ok(beatEntry?.isDynamicEntry && Object.values(manifest).some(asset =>
  arcadeFiles.includes(asset.file) && asset.dynamicImports?.includes(beat)), '链上节拍应随街机按需加载');
for (const entry of ['index.html', cityEntry, 'src/city/bus.js', arcade]) {
  assert.ok(!related(entry).includes(beatEntry.file), '链上节拍游戏逻辑进入了 ' + entry + ' 的静态依赖');
}
budget('链上节拍按需分块', related(beat, initial), 40_000);

const standalone = JSON.parse(readFileSync(new URL('.vite/play-manifest.json', dist), 'utf8'));
const standaloneInitial = related('play.html', [], { entries: standalone });
assert.ok(standalone['play.html'].isEntry, '独立游戏页应有自己的入口');
for (const key of [sorter, beat, 'src/minigames/host.js']) {
  assert.ok(standalone[key]?.isDynamicEntry && !standaloneInitial.includes(standalone[key].file),
    '独立游戏页必须按需加载 ' + key);
}
assert.ok(Object.keys(standalone).every(key => !/^src\/(?:scenes|world|place)\//.test(key)),
  '独立游戏页不能依赖城市和场所路由');
assert.ok(standaloneInitial.every(file => !initial.includes(file)), '城市首包不能预载独立游戏入口');
budget('独立游戏页入口与样式', standaloneInitial, 8_000);

const orbit = 'src/minigames/orbit-blades/index.js';
const orbitEntry = manifest[orbit];
assert.ok(orbitEntry?.isDynamicEntry && Object.values(manifest).some(asset =>
  arcadeFiles.includes(asset.file) && asset.dynamicImports?.includes(orbit)), '飞刀夜巷应随机台按需加载');
const orbitOwn = [orbitEntry.file, ...(orbitEntry.css ?? [])];
for (const entry of ['index.html', cityEntry, 'src/city/bus.js', registry, arcade]) {
  assert.ok(orbitOwn.every(file => !related(entry).includes(file)), '飞刀夜巷进入了 ' + entry + ' 的静态依赖');
}
const orbitStandalone = standalone[orbit];
assert.ok(orbitStandalone?.isDynamicEntry && [orbitStandalone.file, ...(orbitStandalone.css ?? [])]
  .every(file => !standaloneInitial.includes(file)), '独立游戏页应按需加载飞刀夜巷');
// 含 U 老师的管状描边几何与独立页链上读取依赖。
budget('飞刀夜巷按需分块', related(orbit, initial), 48_000);
const bridgeHold = 'src/minigames/bridge-hold/index.js';
const bridgeHoldEntry = manifest[bridgeHold];
assert.ok(bridgeHoldEntry?.isDynamicEntry && Object.values(manifest).some(asset =>
  arcadeFiles.includes(asset.file) && asset.dynamicImports?.includes(bridgeHold)), '守桥人应从街机动态导入');
const bridgeHoldFiles = [bridgeHoldEntry.file, ...(bridgeHoldEntry.css ?? [])];
for (const entry of ['index.html', cityEntry, 'src/city/bus.js', registry, arcade]) {
  assert.ok(related(entry).every(file => !bridgeHoldFiles.includes(file)),
    '守桥人进入了 ' + entry + ' 的静态依赖');
}
assert.ok(standalone[bridgeHold]?.isDynamicEntry && !standaloneInitial.includes(standalone[bridgeHold].file),
  '守桥人独立游戏页应按需加载');
// 夜行怪的实例化造型、威胁提示与固定步长插值计入守桥人按需预算（约增 1.4 kB，另留约 0.5 kB 余量）；独立页含共享 Three.js。
// 写实背景的加载入口约 0.5 kB；独立页共享的 Three.js 另含车模加载所需的类，约 11 kB。
const nightLoaderBudget = 600, nightThreeBudget = 11_200;
budget('守桥人城市按需分块', related(bridgeHold, initial), 31_400 + nightLoaderBudget);
budget('守桥人独立页按需分块', related(bridgeHold, standaloneInitial, { entries: standalone }), 160_400 + nightLoaderBudget + nightThreeBudget);

// 四个小游戏共用的写实背景：开局之后才下载，不进入任何静态依赖。
const gameNight = 'src/minigames/shared/night/index.js';
assert.ok(manifest[gameNight]?.isDynamicEntry && standalone[gameNight]?.isDynamicEntry, '小游戏写实背景应按需加载');
for (const entry of ['index.html', cityEntry, arcade, sorter, beat, orbit, bridgeHold]) {
  assert.ok(!related(entry).includes(manifest[gameNight].file), '小游戏写实背景进入了 ' + entry + ' 的静态依赖');
}
budget('小游戏写实背景按需分块', related(gameNight, initial), 40_000);

const agents = 'src/venue/agents/index.js';
assert.ok(interiors.includes(agents) && manifest[agents]?.isDynamicEntry, '事务所应按需加载');
assert.ok(!initial.includes(manifest[agents].file) && !mapFiles.includes(manifest[agents].file),
  '首包和地图不得预载事务所内景');
budget('事务所入口与样式', [manifest[agents].file, ...(manifest[agents].css ?? [])], 20_000);
budget('事务所及所需分块', [...new Set([...venueFiles(agents), ...related(liveQuery, initial)])], 80_000);

const council = 'src/venue/council/index.js';
assert.ok(interiors.includes(council) && manifest[council]?.isDynamicEntry, '议事厅应按需加载');
assert.ok(!initial.includes(manifest[council].file) && !mapFiles.includes(manifest[council].file),
  '首包和地图不得预载议事厅内景');
budget('议事厅入口与样式', [manifest[council].file, ...(manifest[council].css ?? [])], 20_000);
budget('议事厅及所需分块', venueFiles(council), 80_000);

const workshop = 'src/venue/workshop/index.js';
assert.ok(interiors.includes(workshop) && manifest[workshop]?.isDynamicEntry, '开发者工坊应按需加载');
assert.ok(!initial.includes(manifest[workshop].file) && !mapFiles.includes(manifest[workshop].file),
  '首包和地图不得预载开发者工坊内景');
budget('开发者工坊及所需分块', [...new Set([...venueFiles(workshop), ...related(liveQuery, initial)])], 80_000);

const launchpad = 'src/venue/launchpad/index.js';
assert.ok(interiors.includes(launchpad) && manifest[launchpad]?.isDynamicEntry, '发射台应按需加载');
assert.ok(!initial.includes(manifest[launchpad].file) && !mapFiles.includes(manifest[launchpad].file),
  '首包和地图不得预载发射台内景');
budget('发射台入口与样式', [manifest[launchpad].file, ...(manifest[launchpad].css ?? [])], 60_000);
budget('发射台及所需分块', [...new Set([...venueFiles(launchpad), ...related(liveQuery, initial)])], 80_000);

const exteriors = 'src/world/exteriors.js';
assert.ok(manifest[exteriors]?.isDynamicEntry && !initial.includes(manifest[exteriors].file),
  '地图场所外观应按需加载');
// 发射台几何与导览文案只随地图外观加载。
// 放映厅的巨屏画布、玻璃大堂、群像与屋顶灯光只随地图外观加载。
const cinemaExteriorBudget = 2_500;
// 近景装饰共用批次生成器，首包与室内预算保持独立。
const venueDetailBudget = 4_950;
// 游戏厅像素幕墙与灯光动画、金店柱廊与金冠随地图外观分块加载。
const landmarkExteriorBudget = 5_400;
// 第二批外观第二轮补充钥匙光晕、机墙格子和报刊陈列，实测外观分块为 26.748 kB gzip。
const secondLandmarkExteriorBudget = 5_700;
// 第三批 3a 第二轮增加格构龙门吊、灯冠描边与玻璃灯笼厅，外观净增约 3.2 kB gzip。
const harborMarketLandmarkBudget = 3_200;
// 第三批 3b 迁入钟楼，新增邮局拱窗、信封徽灯及事务所档案墙，外观分块净增 3.260 kB gzip。
const civicLandmarkBudget = 3_450;
// 巨屏上新海报与日期轮播约增加 0.30 kB gzip。
const cinemaScheduleExteriorBudget = 300;
// 交易所幕墙、两层四面围屏与发光楼冠仅随地图外观加载。
const exchangeExteriorBudget = 3_200;
// 议事厅铜穹顶、灯笼亭与台阶补光只随地图外观交付。
const councilExteriorBudget = 900;
budget('地图场所外观（含放映厅）', [manifest[exteriors].file], 8_300 + cinemaExteriorBudget + venueDetailBudget + landmarkExteriorBudget + secondLandmarkExteriorBudget + harborMarketLandmarkBudget + civicLandmarkBudget + cinemaScheduleExteriorBudget + exchangeExteriorBudget + councilExteriorBudget);

const cinema = 'src/venue/cinema/index.js';
const player = 'src/cinema/player.js';
const nightMode = manifest['src/world/ambient/night-mode.js'];
assert.ok(nightMode?.isDynamicEntry, '夜景模式须有独立分块');
const nightModeFiles = [nightMode.file, ...(nightMode.css ?? [])];
assert.ok(nightModeFiles.every(file => !initial.includes(file) && !mapFiles.includes(file)), '首次开启夜景时才加载巡游逻辑与样式');
// 场所字幕、巡游选点与夜景标注合计增加约 1.4 kB gzip。
budget('夜景模式按需分块', nightModeFiles, 4_300);
const streetDetail = manifest['src/world/street-detail.js'];
assert.ok(streetDetail?.isDynamicEntry && !initial.includes(streetDetail.file) && !mapFiles.includes(streetDetail.file),
  '近景街道细节须有独立分块且不可预载');
const pedestrians = manifest['src/world/pedestrians.js'];
assert.ok(pedestrians?.isDynamicEntry && !initial.includes(pedestrians.file) && !mapFiles.includes(pedestrians.file),
  '近景行人须有独立分块且不可预载');
// 过街时序与场所铺装随近景加载。
budget('近景行人分块', [pedestrians.file], 3_700);

assert.ok(interiors.includes(cinema) && manifest[player]?.isDynamicEntry, '放映厅室内与播放层应按需加载');
const cinemaShared = [...initial, ...registryFiles, ...mapFiles];
const cinemaFiles = [...new Set([...related(cinema, cinemaShared), ...facilityFiles('cinema', cinemaShared)])];
const playerFiles = related(player, [...initial, ...mapFiles]);
for (const files of [initial, mapFiles]) {
  assert.ok(!files.includes(manifest[cinema].file) && !files.includes(manifest[player].file),
    '地图与首包不能预载放映厅室内和播放层');
  assert.ok(!files.some(file => /\/(?:poster|ui)-[^/]+\.js$/.test(file)), '地图与首包不能预载放映海报');
}
budget('放映厅入场新增分块', cinemaFiles, 28_000);
budget('播放层及其按需依赖', playerFiles, 16_000);
// 查地址双语图例常驻首包，同一工具链复测首包增加约 110 B gzip。
const lookupLegendBudget = 125;
// 首屏只含预取的启动和刷新调度，请求与解码仍按需加载。
const recentInitialBudget = 275;
// 球场共享详情卡的关闭与点击穿透，首包实测增加约 50 B gzip。
const lookupDetailJsBudget = 100;
// 公共地址和哈希组件首次实测增加约 0.5 kB gzip，沿用现有余量并补 180 B。
const compactHexJsBudget = 180;
// 首帧交接回调及启动状态带来约 0.2 kB gzip。
const cityBootJsBudget = 250;
// 关注地址只有存储探测、路由与按需入口常驻应用首包。
const watchShellJsBudget = 550;
assert.ok(initialGzip - 198_412 <= 800 + lookupLegendBudget + lookupEntryShellBudget + recentInitialBudget
  + lookupDetailJsBudget + compactHexJsBudget + cityBootJsBudget + watchShellJsBudget + roamSharedThreeBudget + xmasShellBudget + matchShellTotalBudget, '放映厅路由、地址工具、十六进制组件与首屏交接使首包增量超出预算');
log('放映厅首包增量 ' + (initialGzip - 198_412) + ' B gzip');

// 计入地图加载时的全部静态 JS，并为地图专用的港湾与市集立面着色器留 2 kB。
const mapInitial = [...new Set([...mapFiles, ...related('src/venue/newsstand/map-sample.js'), ...related(exteriors)])];
const scheduler = manifest['src/place/venue-asset-prefetch.js'];
const venueAssetFile = 'venue-assets.json';
const prefetchAssets = JSON.parse(readFileSync(new URL(venueAssetFile, dist), 'utf8'));
const mapLoaded = new Set([...initial, ...mapInitial]);
assert.ok(scheduler?.isDynamicEntry && !mapLoaded.has(scheduler.file), '调度器应独立于首包和地图静态依赖');
budget('场所预取调度器与清单', [scheduler.file, venueAssetFile], 3_000);
for (const entry of interiors) {
  const id = entry.match(/^src\/venue\/([^/]+)\/index\.js$/)?.[1];
  if (!id || entry === realism) continue; // 写实层由各场所共用，进场后才下载，不参与预取
  const files = prefetchAssets[id];
  assert.ok(files?.includes(manifest[entry].file), '预取清单缺少 ' + id + ' 的入口分块');
  const expected = venueFiles(entry).filter(file => !mapLoaded.has(file));
  assert.deepEqual([...new Set(files)].sort(), expected.sort(), id + ' 只预取首次进场所需的静态依赖');
}
for (const key of ['src/ui/watch-city.js', 'src/ui/watch-lookup.js', 'src/city/watch-recap.js', 'src/chain/watch-native.js']) {
  assert.ok(manifest[key]?.isDynamicEntry && !mapInitial.includes(manifest[key].file), key + ' 应按需加载');
}
// 同时计入地图静态依赖中的立面细节。
const exteriorFacadeBudget = 1_500;
// 屋顶实例、楼冠和普通房屋屋面的暗部层次随地图静态依赖交付。
const cityRooftopBudget = 900;
// 首屏交接、关注地址入口与放映厅排期三项同时随地图静态依赖交付，合并后约多 0.65 kB。
const retentionMapBudget = 800;
// 月亮入口与一次性引导随地图加载，字幕及标注仍在夜景按需分块；夜景文字与外景统一后实际约多 0.7 kB，留出余量。
const ambientHintBudget = 1_000;
// 放映厅片目随地图静态依赖交付（地图介绍卡与巨屏排期要用），每新增一集约 160 B gzip，留出几集余量。
const cinemaCatalogBudget = 600;
// 城市入口、录制接线和现有渲染接口的适配随地图交付，面板及播放逻辑单独计算。
const rewindCityBudget = 6_000;
// 天空、路面材质和场景接线随地图交付，其余天气逻辑保留独立分块。
const weatherCityBudget = 1_450;
// 金融区地标、聚焦机位和场地细节沿地图静态图加载。
const financeLandmarkBudget = 850;
// 仅计入题图共用脚本及地图接线，图片字节单独核对；节日季 28 号题图数据与开屏暖光底图另加约 100 B。
const storyArtMapBudget = 2_500 + 100;
// 俯瞰写实层只有加载、等待首帧和释放三处接线随地图交付，实测约 160 B gzip。
const skylineWiringBudget = 300;
const mapInitialGzip = budget('地图静态 JavaScript', mapInitial.filter(file => file.endsWith('.js')),
  307_430 + 5_000 + stadiumCloseupBudget + cinemaExteriorBudget + harbourSkylineBudget + 2_000 + exteriorAtmosphereBudget + venuePrefetchWiringBudget
    + exteriorFacadeBudget + exteriorReflectionBudget + ambientTrafficBudget + cityLookBudget + cityRooftopBudget + groundAccentsBudget
    + venueDetailBudget + landmarkExteriorBudget + secondLandmarkExteriorBudget + harborMarketLandmarkBudget + civicLandmarkBudget + dockYardBudget + lookupEntryCityBudget + lookupEntryShellBudget + recentCityBudget + recentInitialBudget + lookupDetailJsBudget + retentionMapBudget + ambientHintBudget + cinemaCatalogBudget + citySpectacleBudget + exchangeFxCityBudget + exchangeExteriorBudget + venueSitesBudget + roamingRoadBudget + roamSharedThreeBudget + chaseCityBudget + rewindCityBudget + weatherCityBudget + weatherMaterialBudget + cityGuideBudget + financeLandmarkBudget + financeExteriorRoundTwoBudget + councilExteriorBudget + storyArtMapBudget + idleOrbitMapBudget + promoCaptureShellBudget + xmasMapBudget + xmasShellBudget + skylineWiringBudget + matchShellTotalBudget);
log('放映厅地图增量 ' + (mapInitialGzip - 307_430) + ' B gzip');

const bootHtml = readFileSync(new URL('index.html', dist), 'utf8');
assert.ok(!bootHtml.includes('stories/') && !bootHtml.includes(storyChunk.file), '地图首屏 HTML 不得引用题图资源');
const bootPlaceholder = /data:image\/webp;base64,([\w+/=]+)/.exec(bootHtml)?.[1];
assert.ok(bootPlaceholder && bootPlaceholder.length <= 984, '首页内联占位缺失或超过旧占位的 984 B base64');
for (const [width, budget] of [[1440, 150_000], [2560, 350_000]]) {
  const name = 'city-boot-' + width + '.webp';
  const poster = readFileSync(new URL(name, dist));
  assert.ok(bootHtml.includes(name + ' ' + width + 'w'), '首页须引用 ' + name);
  assert.ok(poster.length <= budget && poster.toString('ascii', 8, 12) === 'WEBP',
    name + ' 须为不超过 ' + budget + ' B 的 WebP');
  log('首屏插画 ' + name + ' ' + poster.length + ' B');
}
log('首屏内联占位 ' + bootPlaceholder.length + ' B base64');

const ogFile = 'og-image.jpg';
const ogImage = readFileSync(new URL(ogFile, dist));
assert.ok(ogImage.equals(readFileSync(new URL('public/' + ogFile, root))), '链接预览图应原样复制到 dist');
assert.ok(ogImage.length <= 250_000 && ogImage.readUInt16BE(0) === 0xffd8, '链接预览图须为不超过 250 kB 的 JPEG');
const ogUrl = new URL(/<meta property="og:image" content="([^"]+)">/.exec(bootHtml)?.[1]);
assert.ok(['http:', 'https:'].includes(ogUrl.protocol) && ogUrl.pathname === '/' + ogFile, '链接预览图须使用站点绝对地址');
assert.ok(bootHtml.includes('<meta name="twitter:image" content="' + ogUrl.href + '">'), 'Twitter 预览图地址须与 Open Graph 一致');
assert.ok(bootHtml.includes('<meta property="og:image:width" content="1200">') &&
  bootHtml.includes('<meta property="og:image:height" content="630">'), '链接预览图元数据须为 1200×630');
assert.ok([...initial, ...mapFiles].every(file => !/\bog-image[.-]/.test(file)) &&
  !bootHtml.replace(/<meta\b[^>]*>/g, '').includes(ogFile), '正常浏览首屏不应加载链接预览图');
log('链接预览图 ' + ogImage.length + ' B，由链接元数据引用');
