// 小游戏写实背景：下载素材、编译着色器后一次换上；失败、低画质和触屏保留原背景。
import { Color, WebGLRenderTarget } from 'three';
import { loadCars } from '../../../venue/realism/cars.js';
import { bitmaps } from '../../../world/bitmap.js';
import { loadGround } from './kit.js';
import { build as beat } from './avenue.js';
import { build as river } from './river.js';
import { build as blocks } from './blocks.js';
import { build as crossing } from './crossing.js';

// 四个布景各 3–4 kB，合成一个分块，免得首包登记过多依赖。
const SCENES = { beat, 'bridge-hold': river, sorter: blocks, 'orbit-blades': crossing };
const base = (import.meta.env?.BASE_URL ?? './') + 'assets/';

/** 释放一组背景物体。 */
export function release(objects) {
  for (const object of objects) {
    object.removeFromParent();
    object.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); if (node.isInstancedMesh || node.isReflector) node.dispose(); });
  }
}

export async function mountNight(id, { renderer, scene, camera, hide, alive }) {
  const jobs = await Promise.allSettled([loadGround(base), id === 'bridge-hold' ? null : loadCars(base, bitmaps)]);
  const [textures, cars] = jobs.map(({ value }) => value), broken = jobs.find(({ status }) => status === 'rejected');
  const drop = () => { textures?.dispose(); cars?.dispose(); };
  if (broken || !alive()) { drop(); if (broken) throw broken.reason; return null; }
  const night = SCENES[id]({ textures, cars });
  let shown = false, gone = false, restore = () => {};
  function dispose() { if (gone) return; gone = true; if (shown) restore(); release(night.objects); night.free(); drop(); }
  // 编译期间只交给渲染器预处理，不进入画面
  const show = on => { for (const object of night.objects) object.visible = on; };
  let failed = false;
  const { onShaderError } = renderer.debug, trial = new WebGLRenderTarget(64, 36);
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => { failed = true; console.warn('写实背景着色器编译失败', gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program)); };
  try {
    scene.add(...night.objects);
    const ready = renderer.compileAsync(scene, camera);
    show(false);
    await ready;
    if (!alive()) { dispose(); return null; }
    // 离屏试画一帧，顺带上传贴图；出错就留在原背景，不影响正在进行的一局
    show(true);
    night.update({});
    renderer.setRenderTarget(trial);
    renderer.render(scene, camera);
    if (failed) throw new Error('着色器不可用');
  } catch (error) { dispose(); throw error; } finally { renderer.setRenderTarget(null); renderer.debug.onShaderError = onShaderError; trial.dispose(); show(false); }
  const seen = hide.map(object => object.visible), { background } = scene, fog = scene.fog?.color.clone();
  for (const object of hide) object.visible = false;
  show(true);
  if (night.sky) scene.background = new Color(night.sky);
  scene.fog?.color.set(night.haze);
  shown = true;
  restore = () => { hide.forEach((object, i) => { object.visible = seen[i]; }); scene.background = background; if (fog) scene.fog.color.copy(fog); };
  return { solid: night.solid, update: night.update, dispose };
}
