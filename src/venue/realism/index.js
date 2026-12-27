// 室内写实层：进场后按需加载，素材全部就绪再一次换上，离场时还原。
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping } from 'three';
import { bitmaps } from '../../world/bitmap.js';
import { createCars, createFleet, isCar, loadCars } from './cars.js';
import { createLight } from './light.js';
import { LOOKS } from './looks.js';
import { createCast, loadCast } from './people.js';
import { loadPlate, mountPlate } from './plate.js';
import { createSurfaces, LAYERS } from './surfaces.js';
import { loadTrees, plantTrees } from './trees.js';

const base = (import.meta.env?.BASE_URL ?? './') + 'assets/';
let strip;

/** 竖条图片读成贴图数组。图片只下载一次，显存随场所释放。 */
async function loadSurfaces(textures) {
  const { image } = await (strip ??= textures.loadAsync(base + 'venue/surfaces.webp', false).catch(error => { strip = null; throw error; }));
  const size = image.width, canvas = document.createElement('canvas');
  Object.assign(canvas, { width: size, height: size * LAYERS.length });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const map = new DataArrayTexture(new Uint8Array(context.getImageData(0, 0, size, canvas.height).data.buffer), size, size, LAYERS.length);
  Object.assign(map, { colorSpace: NoColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return map;
}

/** 只有触屏设备沿用原画面；电脑掉帧时只降清晰度，不退回。 */
export const suited = engine => engine.webgl && matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * @returns {Promise<{update: (dt: number) => void, stats: () => object, dispose: () => void} | null>}
 */
export async function dressInterior(id, { engine, interior, signal }) {
  if (!suited(engine) || !LOOKS[id]) return null;
  const { scene, camera, ambient } = interior, look = LOOKS[id], textures = bitmaps;
  // 灯塔等场所的室内挂在城市场景下，只改自己的那一组
  const root = look.shared ? interior.facilitiesRoot ?? ambient?.group : scene, groups = new Set();
  // 有的场所除主要人群外另有一组固定岗位
  for (const start of [root, ambient?.group]) start?.traverse(node => { if (node.userData.people?.some(({ worker }) => worker)) groups.add(node); });
  const traffic = [...groups].filter(group => group.userData.people.some(isCar));
  const [map, trees, cars, set, plate] = await Promise.all([loadSurfaces(textures), look.trees ? loadTrees(base, textures) : null, traffic.length || look.fleet ? loadCars(base, textures) : null, groups.size ? loadCast(id, [...groups].flatMap(group => group.userData.people), base, textures) : null,
    look.plate ? loadPlate(id, base, textures) : null]);
  const undo = [() => map.dispose(), () => set?.dispose(), () => cars?.dispose(), () => trees?.dispose()];
  const dispose = () => { for (const step of undo.splice(0).reverse()) step(); };
  if (signal.aborted) { dispose(); return null; }
  if (trees) undo.push(plantTrees(scene, trees, look.trees));
  const stage = plate && mountPlate(plate, scene, engine.renderer, look.plate);
  if (stage) undo.push(stage.dispose);
  const surfaces = createSurfaces(root, { value: map }, look);
  surfaces.scan();
  undo.push(surfaces.dispose);
  const casts = [...groups].map(group => createCast({ group, set, occlusion: group === ambient?.group ? ambient.occlusion : null, scale: look.scale, lift: look.lift }));
  if (cars) casts.push(...traffic.map(group => createCars({ group, set: cars })));
  if (cars && look.fleet) casts.push(createFleet({ root, set: cars }));
  for (const cast of casts) { cast.update(0, camera); undo.push(cast.dispose); }
  if (!look.shared) undo.push(createLight(scene, engine.renderer, look.light ?? {}).dispose);
  signal.addEventListener('abort', dispose, { once: true });
  let scanned = 0;
  return {
    update(dt) {
      if (!undo.length) return;
      stage?.update(camera);
      for (const cast of casts) cast.update(dt, camera);
      if ((scanned += dt) > 1) { scanned = 0; surfaces.scan(); }
    },
    stats: () => ({ people: casts.reduce((sum, cast) => sum + cast.count(), 0), surfaces: surfaces.count(), active: undo.length > 0, plate: stage?.hidden }),
    dispose,
  };
}

/** 换好后经 show 交出写实层；返回的承诺最多等 8 秒，供进门镜头和加载画面等待。 */
export function dressInTime(id, options, show) {
  const work = dressInterior(id, options).then(value => { if (!options.signal.aborted) show(value); })
    .catch(error => console.warn('写实层加载失败：', error)); // 超时之后才失败也要有提示
  return Promise.race([work, new Promise(done => setTimeout(done, 8000))]);
}
