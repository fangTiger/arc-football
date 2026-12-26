// 俯瞰写实层入口：改写城市材质、增补灯光，并在场景绘制后补上空气与水面反射。只在高档启用，按需加载。
import { glowTexture, glowUniforms } from './glow.js';
import { dressSurfaces, findGroves } from './surface.js';
import { createAir } from './air.js';
import { buildStreams } from './streams.js';
import { buildCanopy } from './canopy.js';
import { buildRoofs } from './roofs.js';

const CITY_SAMPLES = 2, CITY_RATIO = 1.5; // 与漫游相同，进出漫游时画布不用重建
// 引擎的降档回调无法注销，每个引擎只登记一次，指向当前这座城市，避免反复进出后留住旧场景
const current = new WeakMap();
const smooth = (value, from, to) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function createSkyline({ scene, engine, world, roaming = () => false, lent = () => false }) {
  const { roads, streetLights, shopLots, flightLots, far } = world.roamRoads();
  const glow = glowTexture(streetLights, flightLots, far.lights);
  const uniforms = { uSkyline: { value: 0 }, uSkyTimer: { value: 0 }, uNightFar: { value: 0 }, ...glowUniforms(glow) };
  const undoSurfaces = dressSurfaces({ scene, world, uniforms });
  const air = createAir({ engine, scene, uniforms });
  const streams = buildStreams([...roads, ...far.roads], uniforms), groves = findGroves(scene), canopy = buildCanopy(world, shopLots, uniforms, groves);
  const roofs = buildRoofs(shopLots, uniforms, scene.fog?.color), oldRoofs = scene.children.filter(({ name }) => name === 'roof-equipment' || name === 'roof-tanks-and-pads');
  const extras = [streams.mesh, canopy, ...roofs.meshes];
  scene.add(...extras);

  const { appearance } = world, { setEnabled } = appearance, { onBeforeRender, onAfterRender } = scene;
  // 城市用 1.5 倍像素比，球场和室内仍用引擎原值；已降档时不插手。灯塔窗外就是整座城市，也用 1.5 倍
  const { renderer, composer, sceneTarget, setView } = engine, full = renderer.getPixelRatio();
  function sharpen(ratio) {
    if (engine.stats().quality !== 'high' || renderer.getPixelRatio() === ratio) return;
    renderer.setPixelRatio(ratio);
    composer.setPixelRatio(ratio);
  }
  // 总览用 2 倍多重采样，比 4 倍省约 2 毫秒显卡时间。切换画面时引擎会先恢复原值，其他场景不受影响
  function thin() {
    if (engine.stats().quality !== 'high' || !(sceneTarget.samples > CITY_SAMPLES)) return;
    sceneTarget.samples = CITY_SAMPLES;
    sceneTarget.dispose();
  }
  engine.setView = (next, camera) => {
    sharpen(next === scene || lent() ? Math.min(full, CITY_RATIO) : full);
    setView(next, camera);
    if (next === scene) thin();
  };
  sharpen(Math.min(full, CITY_RATIO));
  if (composer.passes.some(pass => pass.scene === scene)) thin(); // 直接打开场所时，当前画面不是城市
  let enabled = true, alive = true;
  appearance.setEnabled = value => {
    enabled = value;
    setEnabled(value);
  };
  let streaks;
  scene.traverse(object => { if (object.isInstancedMesh && object.material.uniforms?.uSeaMood && object.material.uniforms.uTime) streaks = object; });
  const before = (renderer, _, camera, target) => {
    onBeforeRender.call(scene, renderer, scene, camera, target);
    if (!alive) return;
    // 漫游贴地时用街景自己的画面，升空后才渐入
    // 直接打开灯塔时，城市可能在本层载入之前就已借出，收不到关闭通知，所以每帧查一次
    const amount = !enabled || lent() ? 0 : roaming() ? smooth(camera.position.y, 45, 170) : 1;
    uniforms.uSkyline.value = amount;
    uniforms.uNightFar.value = enabled && !lent() && roaming() ? 1 - amount : 0;
    uniforms.uSkyTimer.value = performance.now() / 1000 % 3600;
    for (const object of extras) object.visible = amount > 0;
    for (const old of [...groves, ...oldRoofs]) old.visible = amount < .5;
    if (streaks) streaks.visible = amount < .5;
    streams.update(scene);
    // 与旧屋顶设备在同一高度交接，低空飞行时不会两套叠在一起
    for (const mesh of roofs.meshes) mesh.visible = amount >= .5;
    if (amount >= .5) roofs.update(camera);
  };
  const after = (renderer, _, camera) => {
    onAfterRender.call(scene, renderer, scene, camera);
    if (alive) air.draw(renderer, camera, uniforms.uSkyline.value);
  };
  Object.assign(scene, { onBeforeRender: before, onAfterRender: after });
  const debug = globalThis.window?.__debug;
  if (debug) debug.skyline = () => uniforms.uSkyline.value;

  function dispose() {
    if (!alive) return;
    alive = false;
    if (current.get(engine) === dispose) current.set(engine, null);
    appearance.setEnabled = setEnabled;
    engine.setView = setView;
    sharpen(full);
    // 漫游街景可能套在外层，这时只停用自己，由外层照常调用
    uniforms.uSkyline.value = uniforms.uNightFar.value = 0;
    if (debug) delete debug.skyline;
    if (scene.onBeforeRender === before) scene.onBeforeRender = onBeforeRender;
    if (scene.onAfterRender === after) scene.onAfterRender = onAfterRender;
    for (const old of [...groves, ...oldRoofs]) old.visible = true;
    if (streaks) streaks.visible = true;
    scene.remove(...extras);
    for (const object of extras) { object.geometry.dispose(); object.material.uniforms.uLeaf?.value.dispose(); object.material.dispose(); }
    undoSurfaces();
    streams.dispose();
    roofs.dispose();
    air.dispose();
    glow.dispose();
  }
  if (!current.has(engine)) engine.onDegrade(() => current.get(engine)?.());
  current.set(engine, dispose);
  if (engine.stats().quality !== 'high') dispose(); // 下载期间已经降档
  return { dispose, get amount() { return uniforms.uSkyline.value; } };
}
