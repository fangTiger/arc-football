// 从开发服务导出场所的静态几何、材质、灯光和机位，供 Blender 重建。
// 用法：node tools/venue-plate/export.mjs 端口 输出目录 场所...
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [port, out, ...ids] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

/** 在页面里运行。给每个网格一个与遍历顺序无关的编号，前端用同样的算法认出要隐藏的网格。 */
function install() {
  window.__cityE2E = {};
  localStorage.setItem('arc:city:guide', '1');
}

function snapshot(id) {
  const scene = window.__view().scene;
  scene.updateMatrixWorld(true);
  const list = [];
  scene.traverse(mesh => {
    if (!mesh.isMesh && !mesh.isLight && !mesh.isSprite && !mesh.isPoints) return;
    let seen = true, name = '', people = false;
    for (let node = mesh; node; node = node.parent) { seen &&= node.visible; name ||= node.name; people ||= !!node.userData.people; }
    const material = [mesh.material].flat()[0];
    list.push({ uuid: mesh.uuid, seen, name, people, matrix: mesh.matrixWorld.toArray(), count: mesh.isInstancedMesh ? mesh.count : 0,
      instances: mesh.isInstancedMesh ? Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16)).reduce((sum, v, i) => sum + v * (i % 97 + 1), 0) : 0,
      look: material?.color ? [material.color.getHex(), material.emissive?.getHex() ?? 0, material.emissiveIntensity ?? 0, material.opacity, material.map?.version ?? 0] : null });
  });
  return list;
}

async function dump(id) {
  const { scene } = window.__view();
  scene.updateMatrixWorld(true);
  const geometries = new Map(), textures = new Map(), materials = new Map(), meshes = [], lights = [];
  const f = (array, digits = 1e5) => Array.from(array, v => Math.round(v * digits) / digits);
  const image = texture => {
    if (!texture?.image?.width) return null;
    if (!textures.has(texture.uuid)) {
      const { width, height } = texture.image, canvas = document.createElement('canvas'), scale = Math.min(1, 2048 / Math.max(width, height));
      canvas.width = width * scale; canvas.height = height * scale;
      try { canvas.getContext('2d').drawImage(texture.image, 0, 0, canvas.width, canvas.height); } catch { return null; }
      textures.set(texture.uuid, { id: 't' + textures.size, data: canvas.toDataURL('image/png'), repeat: texture.repeat.toArray(), offset: texture.offset.toArray(), wrap: texture.wrapS !== 1001, localized: !!texture.userData.localize });
    }
    return textures.get(texture.uuid).id;
  };
  scene.traverse(mesh => {
    if (mesh.isLight) {
      const at = [mesh.matrixWorld.elements[12], mesh.matrixWorld.elements[13], mesh.matrixWorld.elements[14]];
      const goal = mesh.target ? [mesh.target.matrixWorld.elements[12], mesh.target.matrixWorld.elements[13], mesh.target.matrixWorld.elements[14]] : null;
      lights.push({ type: mesh.type, color: mesh.color.toArray(), ground: mesh.groundColor?.toArray(), intensity: mesh.intensity, at, goal, distance: mesh.distance, angle: mesh.angle, penumbra: mesh.penumbra });
      return;
    }
    if (!mesh.isMesh) return;
    let seen = true, name = '', people = false;
    for (let node = mesh; node; node = node.parent) { seen &&= node.visible; name ||= node.name; people ||= !!node.userData.people; }
    const { geometry } = mesh;
    if (!geometries.has(geometry.uuid)) geometries.set(geometry.uuid, { id: 'g' + geometries.size, type: geometry.type, position: f(geometry.attributes.position.array), normal: geometry.attributes.normal ? f(geometry.attributes.normal.array, 1e3) : null, uv: geometry.attributes.uv ? f(geometry.attributes.uv.array) : null, color: geometry.attributes.color && geometry.attributes.color.itemSize >= 3 && !geometry.attributes.color.isInterleavedBufferAttribute ? { size: geometry.attributes.color.itemSize, data: f(geometry.attributes.color.array, 1e3) } : null, index: geometry.index ? Array.from(geometry.index.array) : null, groups: geometry.groups, range: Number.isFinite(geometry.drawRange.count) ? geometry.drawRange : null });
    const mats = [mesh.material].flat().map(material => {
      if (!materials.has(material.uuid)) materials.set(material.uuid, { id: 'm' + materials.size, type: material.type, name: material.name, color: material.color?.toArray(), emissive: material.emissive?.toArray(), glow: material.emissiveIntensity, roughness: material.roughness, metalness: material.metalness, opacity: material.opacity, transparent: material.transparent, additive: material.blending === 2, visible: material.visible, side: material.side, vertexColors: material.vertexColors, map: image(material.map), emissiveMap: image(material.emissiveMap), alphaMap: image(material.alphaMap) });
      return materials.get(material.uuid).id;
    });
    meshes.push({ uuid: mesh.uuid, key: window.__key(mesh), name, seen, people, geometry: geometries.get(geometry.uuid).id, materials: mats, matrix: f(mesh.matrixWorld.elements), localized: !!mesh.material?.map?.userData?.localize,
      instances: mesh.isInstancedMesh ? f(mesh.instanceMatrix.array.slice(0, mesh.count * 16)) : null, tints: mesh.isInstancedMesh && mesh.instanceColor ? f(mesh.instanceColor.array.slice(0, mesh.count * 3), 1e3) : null });
  });
  return { id, background: scene.background?.isColor ? scene.background.toArray() : null, geometries: [...geometries.values()], textures: [...textures.values()], materials: [...materials.values()], meshes, lights };
}

async function capture(id) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN' });
  await context.addInitScript(install);
  await context.addInitScript(`window.__key = ${(await import('../../src/venue/realism/mesh-key.js')).meshKey.toString()}`);
  const page = await context.newPage();
  // 拦下写实层，导出原始场景
  await page.route('**/realism/index.js*', route => route.fulfill({ contentType: 'text/javascript', body: 'export const suited=()=>false;export const dressInterior=async()=>null;' }));
  try {
    await page.goto(`http://127.0.0.1:${port}/?place=${id}&lang=zh&xmas=0`);
    await page.locator('.venue-shell').first().waitFor({ timeout: 40000 });
    // 取引擎当前渲染的场景与镜头
    await page.evaluate(async () => { const { getEngine } = await import('/src/render/engine.js'); window.__view = () => getEngine().composer.passes.find(pass => pass.camera?.isPerspectiveCamera); });
    await page.waitForTimeout(5000);
    // 网格与镜头同时取样
    const sample = async () => { const frames = []; for (let i = 0; i < 6; i++) { frames.push(await page.evaluate(snapshot, id)); await page.waitForTimeout(1500); } return frames; };
    const watch = () => page.evaluate(async () => { const { getEngine } = await import('/src/render/engine.js'); const pass = window.__view(), seen = []; for (let i = 0; i < 40; i++) { const { camera } = pass; camera.updateMatrixWorld(); seen.push({ matrix: camera.matrixWorld.toArray(), fov: camera.fov, aspect: camera.aspect }); await new Promise(done => setTimeout(done, 200)); } return { seen, exposure: getEngine().renderer.toneMappingExposure }; });
    const [frames, cameras] = await Promise.all([sample(), watch()]);
    const data = await page.evaluate(dump, id);
    // 位置、外观或显隐在取样期间变过的都算会动
    const moved = new Set(), first = new Map(frames[0].map(item => [item.uuid, item]));
    for (const frame of frames.slice(1)) for (const item of frame) {
      const before = first.get(item.uuid);
      if (!before || JSON.stringify(before) !== JSON.stringify(item)) moved.add(item.uuid);
    }
    for (const mesh of data.meshes) { mesh.moved = moved.has(mesh.uuid); delete mesh.uuid; }
    data.cameras = cameras.seen; data.exposure = cameras.exposure;
    await mkdir(out, { recursive: true });
    await writeFile(`${out}/${id}.json`, JSON.stringify(data));
    const keys = data.meshes.map(mesh => mesh.key);
    console.log(id, '网格', data.meshes.length, '会动', data.meshes.filter(mesh => mesh.moved).length, '编号重复', keys.length - new Set(keys).size, '材质', data.materials.length, '贴图', data.textures.length);
  } catch (error) { console.log(id, '失败', String(error).slice(0, 400)); }
  await context.close();
}
// 三个场所同时导出，再多会互相抢显卡，影响“是否会动”的判断
const queue = [...ids];
await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await capture(queue.shift()); }));
await browser.close();
