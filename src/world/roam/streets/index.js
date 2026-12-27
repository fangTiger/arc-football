// 漫游街景：加载零件库和烘焙光照，按街景计划拼装楼面、店铺、人行道和街道设施。
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DataArrayTexture, DoubleSide, Group,
  LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace,
  PlaneGeometry, RepeatWrapping,
  SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyHeightFog } from '../../atmos.js';
import { bitmaps, uploadStrips } from '../../bitmap.js';
import { fetchPack } from '../../unpack.js';
import { districtGap, isWhole, lampPairs, loadDistricts, mergePlans, pickDistrict, splitPlan } from './districts.js';
import { groveClear } from '../../cbd.js';
import { inDark } from '../../world.js';
import { beamUniforms, createBeams } from './beams.js';
import { createMood, streetGlow } from './mood.js';
import { lightenOutput } from './output.js';
import { createLandmarks, loadLandmarks } from './landmarks.js';
import { createCrowd, loadPeople } from './people.js';
import { createGrove, createSurfaces } from './realism.js';
import { createFar, plainBuildings } from './far.js';
import { CELL, createTiles, instances, release } from './tiles.js';
import { createTraffic } from './traffic.js';
import { ROAD_GLSL, bounceLight, kitMaterial, leafLight, materialId, pavementMaterial, shopGlass, shopMaterial, streetUniforms } from './materials.js';
import { cableItems, decalMaterial, planWear } from './wear.js';
import { kerbMiles, kerbMiters, BASE, BAY, SHOP_WIDTH, SHOPS, WALLS, facadeParts } from './placement.js';

const MIRROR_RANGE = 85;          // 倒影只画车周的街景，路面倒影在 50 米外开始淡出
const PAVEMENT = .71;             // 人行道面高度，路面为 .59
const NEON = { neon_pink: '#ff2f7d', neon_cyan: '#25d8ff', neon_gold: '#ffae3a', neon_red: '#ff2b22', neon_green: '#35ff9a', neon_white: '#ffeeda', neon_violet: '#8f4dff' };
const EDGE = ['#25d8ff', '#ff2f7d', '#8f4dff', '#ffae3a'];
// 大屏画面取自项目插画：左段夜景，右段人物。[起点, 宽度占比, 屏宽]
const SCREENS = [[.41, .36, 11], [.02, .38, 11.5], [.62, .37, 11]];
const SHOP_COLOR = { shop_wall: '#cfc8bc', shop_plaster: '#b3a996', shop_floor: '#77706a', shop_wood: '#7d5a3c', shop_top: '#3b332c', metal: '#3a3d42' };
const SHOP_GLOW = { shop_glow: ['#ffcf9e', 1.5], shop_led: ['#fff0dc', 1.1], shop_globe: ['#ffd9ae', 1.9] };

/** 竖条图片读成贴图数组：第 0 层在最上方。 */
function arrayTexture(image, layers, srgb) {
  const size = image.width, canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size * layers;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const texture = new DataArrayTexture(new Uint8Array(context.getImageData(0, 0, size, size * layers).data.buffer), size, size, layers);
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export async function loadStreets(models) {
  const base = (import.meta.env?.BASE_URL ?? './') + 'assets/street/';
  const json = async name => {
    const reply = await fetch(base + name);
    if (!reply.ok) throw new Error('街景数据读取失败：' + name);
    return reply.json();
  };
  const names = ['wall-diff.webp', 'wall-nor.webp', 'pave-diff.webp', 'pave-nor.webp', 'shop-light.webp', 'leaf.webp', 'billboard.webp', 'cars.webp', 'cars-mask.webp', 'decals.webp'];
  // 行人单独容错：缺素材时街景照常显示，沿用城市原有行人
  const crowd = loadPeople(base, bitmaps).catch(error => { console.warn('写实行人加载失败，沿用原有行人：', error); return null; });
  const venues = loadLandmarks(base, bitmaps).catch(error => { console.warn('场所写实外壳加载失败，沿用原有外观：', error); return null; });
  // 地面图第一行对应 z 最小处，直接按行取样，不翻转；墙面图要画进画布切层，也不翻转
  const image = async name => {
    const texture = await bitmaps.loadAsync(base + name, !/ground-light|kerb|shop-light|cars|wall-/.test(name));
    if (name.endsWith('ground-light.webp')) texture.colorSpace = SRGBColorSpace;
    if (name.endsWith('kerb.webp')) { texture.generateMipmaps = false; texture.minFilter = LinearFilter; }
    return texture;
  };
  const [districts, kit, props, vehicles, worn, ...images] = await Promise.all([
    loadDistricts({ json, image, bytes: name => fetchPack(base + name) }),
    ...['kit', 'props', 'cars', 'wear'].map(async name => models.parseAsync(await fetchPack(base + name + '.pack'), base)),
    ...names.map(image),
  ]);
  const [wallDiff, wallNor, paveMap, paveNormal, shopLight, leaf, billboard, cars, carsMask, decals] = images;
  for (const texture of [paveMap, paveNormal]) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 8;
  }
  for (const texture of [paveMap, shopLight, leaf, billboard, cars, decals]) texture.colorSpace = SRGBColorSpace;
  const wallMap = arrayTexture(wallDiff.image, WALLS.length, true), wallNormal = arrayTexture(wallNor.image, WALLS.length, false);
  const assets = { districts, kit: kit.scene, props: props.scene, vehicles: vehicles.scene, worn: worn.scene, people: await crowd, landmarks: await venues,
    maps: { wallMap, wallNormal, paveMap, paveNormal, shopLight, leaf, billboard, cars, carsMask, decals } };
  return { create: options => createStreets({ ...options, assets }), dispose: () => disposeStreetAssets(assets) };
}

/** 把一个零件的各材质分片合成一个几何体，材质编号写进顶点。 */
function partGeometry(root, keep = () => true) {
  const pieces = [];
  root.updateWorldMatrix(true, true);
  root.traverse(mesh => {
    if (!mesh.isMesh || !keep(mesh.material.name)) return;
    const source = mesh.geometry, count = source.attributes.position.count, piece = new BufferGeometry();
    for (const name of ['position', 'normal']) piece.setAttribute(name, source.attributes[name].clone());
    const uv = new Float32Array(count * 2), pane = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      if (source.attributes.uv) uv.set([source.attributes.uv.getX(i), 1 - source.attributes.uv.getY(i)], i * 2);
      // 第二套坐标在导出时翻转过纵轴，这里还原成窗高；店内零件保留原值取光照图。
      if (source.attributes.uv1) pane.set([source.attributes.uv1.getX(i), mesh.material.name === 'glass' ? 1 - source.attributes.uv1.getY(i) : source.attributes.uv1.getY(i)], i * 2);
    }
    piece.setAttribute('uv', new BufferAttribute(uv, 2));
    piece.setAttribute('aPane', new BufferAttribute(pane, 2));
    piece.setAttribute('aMat', new BufferAttribute(new Float32Array(count).fill(materialId(mesh.material.name)), 1));
    piece.setIndex(source.index.clone());
    piece.applyMatrix4(mesh.matrixWorld);
    piece.userData.name = mesh.material.name;
    pieces.push(piece);
  });
  return pieces;
}
const merged = (root, keep) => mergeGeometries(partGeometry(root, keep));

/** 把细窗棂和窄侧棱排到索引末尾，远处只画前面的大面。 */
function coarseFirst(geometry) {
  const { index, attributes: { position } } = geometry, large = [], small = [];
  const [a, b, c, ab, ac, bc, face] = Array.from({ length: 7 }, () => new Vector3());
  for (let i = 0; i < index.count; i += 3) {
    const at = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    [a, b, c].forEach((point, k) => point.fromBufferAttribute(position, at[k]));
    ab.subVectors(b, a); ac.subVectors(c, a); bc.subVectors(c, b);
    const area = face.crossVectors(ab, ac).length(), thin = area / Math.max(ab.length(), ac.length(), bc.length());
    (thin < .05 || (thin < .1 && Math.abs(face.z) < .7 * area) ? small : large).push(...at);
  }
  geometry.setIndex([...large, ...small]);
  geometry.userData.coarse = large.length;
  return geometry;
}

/** 横招的字原本只有 0.31 米高，按牌面放大：中文 0.75 米，英文略小。 */
function signGeometry(root) {
  const geometry = merged(root), { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), zh = x < 0;
    position.setXY(i, zh ? -1.45 + (x + 1.25) * 2.4 : 1.95 + (x - 1.9) * 1.35, 3.88 + (y - (zh ? 3.86 : 3.84)) * (zh ? 2.4 : 1.35));
  }
  return geometry;
}

/** 竖招的字原本只占牌宽的四分之一，逐字放大到接近满幅。 */
function bladeGeometry(root) {
  const geometry = merged(root), { position } = geometry.attributes;
  geometry.computeBoundingBox();
  const top = geometry.boundingBox.max.y - .25;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i), z = position.getZ(i);
    if (y < .7 || y > top || Math.abs(z - 1.05) > .25) continue;
    const middle = 1.19 + .98 * Math.round((y - 1.19) / .98);
    position.setY(i, middle + .12 + (y - middle) * 2.7);
    position.setZ(i, 1.05 + (z - 1.05) * 2.7);
  }
  return geometry;
}

function shopGeometry(root) {
  const color = new Color(), pieces = partGeometry(root);
  for (const piece of pieces) {
    const { name } = piece.userData, count = piece.attributes.position.count, [hex, glow] = SHOP_GLOW[name] ?? [SHOP_COLOR[name] ?? '#808080', 0];
    color.set(hex);
    piece.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: count }, () => color.toArray()).flat()), 3));
    // 负值标出墙面，着色时换成各店自己的主色
    piece.setAttribute('aGlow', new BufferAttribute(new Float32Array(count).fill(name === 'shop_wall' ? -1 : glow), 1));
    piece.deleteAttribute('aMat');
  }
  return mergeGeometries(pieces);
}

/** 路缘石和铺装：一整块铺装面由着色器裁形，路缘石按轮廓线挤出，并按方格分开以便剔除。 */
function pavementGeometry(line, [x0, z0, size]) {
  const points = new Uint16Array(line), scale = size / 65535, BLOCK = 180, blocks = new Map();
  // aStone：铺装面为 0；路缘石为 1 加上沿线里程，用来画石块接缝
  const quad = (key, corners, n, stones) => {
    if (!blocks.has(key)) blocks.set(key, { position: [], normal: [], stone: [], index: [] });
    const { position, normal, stone, index } = blocks.get(key), at = position.length / 3;
    for (let i = 0; i < 4; i++) {
      const corner = corners[i];
      position.push(corner[0], corner[1], corner[2]); normal.push(n[0], n[1], n[2]); stone.push(stones ? stones[i] : 0);
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  quad('floor', [[x0, PAVEMENT, z0], [x0, PAVEMENT, z0 + size], [x0 + size, PAVEMENT, z0 + size], [x0 + size, PAVEMENT, z0]], [0, 1, 0]);
  const miles = kerbMiles(points, scale), inward = kerbMiters(points);
  for (let i = 0; i < points.length; i += 4) {
    const ax = x0 + points[i] * scale, az = z0 + points[i + 1] * scale, bx = x0 + points[i + 2] * scale, bz = z0 + points[i + 3] * scale;
    const length = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / length, nz = (bx - ax) / length, key = Math.floor(ax / BLOCK) + ',' + Math.floor(az / BLOCK);
    const from = 1 + miles[i / 4], to = from + length, run = [from, to, to, from];
    const top = PAVEMENT + .012, [[ux, uz], [vx, vz]] = inward[i / 4];
    quad(key, [[ax, .56, az], [bx, .56, bz], [bx, top, bz], [ax, top, az]], [nx, 0, nz], run);
    quad(key, [[ax, top, az], [bx, top, bz], [bx - vx * .2, top, bz - vz * .2], [ax - ux * .2, top, az - uz * .2]], [0, 1, 0], run);
  }
  return [...blocks.values()].map(({ position, normal, stone, index }) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    geometry.setAttribute('aStone', new BufferAttribute(new Float32Array(stone), 1));
    geometry.setIndex(index);
    return geometry;
  });
}

const at = new Vector3();

/** 按坐标找楼。实例坐标是单精度，不能比较取整后的文字，所以按 2 米方格查相邻格里的距离。 */
function lotFinder(buildings) {
  const cells = new Map(), key = (i, k) => i * 1e5 + k;
  for (const { x, z } of buildings) { const at = key(Math.floor(x / 2), Math.floor(z / 2)); cells.has(at) ? cells.get(at).push([x, z]) : cells.set(at, [[x, z]]); }
  return (x, z) => {
    const i = Math.floor(x / 2), k = Math.floor(z / 2);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (cells.get(key(i + a, k + b))?.some(([px, pz]) => Math.abs(px - x) < .1 && Math.abs(pz - z) < .1)) return true;
    return false;
  };
}

/** 隐去被街景替换的原楼体。返回恢复函数。 */
function hideOriginals(scene, buildings) {
  const taken = lotFinder(buildings);
  const undo = [], zero = new Matrix4().makeScale(0, 0, 0), old = new Matrix4();
  scene.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material.userData?.cityFacade) return;
    if (!mesh.isInstancedMesh) {
      // 地标塔的裙楼是单独的网格，底面落在地上
      const { x, y, z } = mesh.position, high = mesh.geometry.parameters?.height ?? 22.5;
      if (Math.abs(y - high / 2) > .1 || !taken(x, z) || !mesh.visible) return;
      mesh.visible = false;
      undo.push(() => { mesh.visible = true; });
      return;
    }
    const { array } = mesh.instanceMatrix;
    for (let i = 0; i < mesh.count; i++) {
      const [x, y, z] = array.subarray(i * 16 + 12, i * 16 + 15);
      if (y > 1 || !taken(x, z)) continue;
      mesh.getMatrixAt(i, old);
      const saved = old.clone();
      mesh.setMatrixAt(i, zero.setPosition(x, -50, z));
      undo.push(() => { mesh.setMatrixAt(i, saved); mesh.instanceMatrix.needsUpdate = true; });
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return { count: undo.length, restore() { for (const step of undo) step(); } };
}

const BLOCKS = /^street-(front|front-closed|core|base|podium|shop-(counter|plinth|shelf|lounge)|lamps|tree-bark-\d|(hydrant|bin|bench)-\d+)$/; // 挡得住车灯的零件
const SMALL = /-(cone|tree|hydrant|bin|bench|wear|decal)/; // 倒影里略去的细碎零件
const KERB_RANGE = 420;           // 更远的路缘石看不清，不画
const ROAM_RATIO = 1.5;
const CITY = { x: 0, z: 300, r: 2400 };   // 夜色和暖雾覆盖全城，出城后渐弱

function createStreets({ scene, camera, engine, lots = [], assets }) {
  const { districts, maps } = assets, plan = mergePlans(districts.map(district => district.plan)), { areas } = plan, whole = areas.findIndex(isWhole);
  // 着色器一次只读一个城区的光照图，area 与 uniforms 随镜头所在城区切换
  // 地面图还没补到的城区先由外城的图顶替
  const arrived = districts.map(({ light }) => Boolean(light));
  const choose = (current, { x, z }, slack) => { const next = pickDistrict(areas, current, x, z, slack); return arrived[next] ? next : whole; };
  let active = choose(0, camera.position, 0);
  const area = { ...areas[active] }, uniforms = { ...streetUniforms(districts[active]), ...beamUniforms(), uStreetHaze: { value: scene.fog.color } };
  const solid = kitMaterial(uniforms, maps), distant = kitMaterial(uniforms, maps, true), shopInside = shopMaterial(maps.shopLight, districts[0].ground.shopScale), glass = shopGlass();
  const levels = { solid, distant, fading: kitMaterial(uniforms, maps, true, true) };
  const group = new Group(), flat = new Group();
  group.name = 'roam-streets';
  flat.name = 'roam-street-pavement';
  const part = name => assets.kit.getObjectByName(name);
  let beams;
  const tiles = createTiles({ levels, compose, onBuild: mesh => { if (BLOCKS.test(mesh.name)) beams?.block(mesh); }, onDrop: mesh => beams?.unblock(mesh) });
  // 零件都交给分块管理：远处与镜头外的整批跳过。这里只登记种类，位置在镜头靠近时由 compose 算出
  const spread = (geometry, material, name, options) => tiles.put(name, geometry, material, options);

  const place = ({ x, z, yaw, width, wall, name }) => [x, BASE, z, yaw, width / SHOP_WIDTH, 1, 1, [wall, 0, 0, name + 1]];
  const bladeScale = (name, h) => Math.min(1.55, (h - 6.4) / (SHOPS[name].zh.length * .98 + 1));
  /** 算出一格街景里各种零件的位置。 */
  function compose({ buildings, lamps, trees, props, lines, cables, seed: spin }) {
    const lists = {}, push = (name, item) => (lists[name] ??= []).push(item), parts = new Map();
    const partsOf = building => parts.get(building) ?? parts.set(building, facadeParts(building)).get(building);
    for (const building of buildings) {
      const { x, z, w, d, h, rot, wall, wash, seed, kind } = building;
      for (const [name, list] of Object.entries(partsOf(building))) {
        for (const [px, py, pz, yaw, sx, sy, number] of list) push(name, [px, py, pz, yaw, sx * 1.002, sy, 1, [wall, kind === 'curtain' ? 0 : wash, number + seed, 0]]);
      }
      // 楼芯：填住窗后的空隙，也是屋面
      push('core', [x, BASE + 4.65, z, rot, w - .7, h - BASE - 5, d - .7, [wall, 0, seed, 0]]);
      for (const shop of building.shops) {
        const item = place({ ...shop, wall }), { name, blade, awning, width, yaw } = shop;
        if (name < 0) { push('front-closed', item); continue; }
        push('front', item);
        push('shop-glass', item);
        push('shop-' + SHOPS[name].style, item);
        if (awning) push(awning === 1 ? 'awning_r' : 'awning_g', item);
        const s = Math.min(1.05, width / SHOP_WIDTH);
        push('sign_' + name, [shop.x, BASE, shop.z, yaw, s, s, s]);
        if (!blade) continue;
        const k = bladeScale(name, h);
        push('blade_' + name, [shop.x - Math.cos(yaw) * width / 2, BASE + 5, shop.z + Math.sin(yaw) * width / 2, yaw, k, k, k]);
      }
    }
    for (const [name, items] of Object.entries(planWear({ buildings, lamps, trees, lines }, partsOf, spin))) if (items.length) lists[name === 'decal' ? name : 'wear-' + name] = items;
    if (cables.length) lists['wear-cable'] = cables;
    for (const { x, z, yaw } of lamps) {
      push('lamps', [x, PAVEMENT, z, yaw, 1, 1, 1]);
      push('cone', [x + Math.sin(yaw) * 2.65, BASE + 8.75, z + Math.cos(yaw) * 2.65, 0, 1, 1, 1]);
    }
    trees.forEach(({ x, z, yaw, size: s }, i) => { for (const kind of ['bark', 'leaf']) push('tree-' + kind + '-' + i % 2, [x, PAVEMENT, z, yaw, s, s, s]); });
    for (const { x, z, yaw, kind } of props) for (const name of propParts[kind] ?? []) push(name, [x, PAVEMENT, z, yaw, 1, 1, 1]);
    return lists;
  }

  // 楼面
  const geometries = Object.fromEntries(['punched', 'balcony', 'curtain', 'podium', 'base', 'cap'].map(name => [name, coarseFirst(merged(part(name)))]));
  const core = new BoxGeometry().translate(0, .5, 0);
  const vertices = core.attributes.position.count;
  core.setAttribute('aPane', new BufferAttribute(new Float32Array(vertices * 2), 2));
  core.setAttribute('aMat', new BufferAttribute(new Float32Array(vertices).fill(materialId('panel')), 1));
  geometries.core = core;
  for (const [name, geometry] of Object.entries(geometries)) spread(geometry, solid, name, { order: name === 'core' ? 1 : 0 });

  // 店铺：门面、玻璃、室内、雨棚
  const front = part('front');
  spread(coarseFirst(merged(front, name => name !== 'shopglass')), solid, 'front');
  spread(coarseFirst(merged(part('front_closed'))), solid, 'front-closed');
  spread(merged(front, name => name === 'shopglass'), glass, 'shop-glass', { range: 110 });
  for (const style of ['counter', 'plinth', 'shelf', 'lounge']) spread(shopGeometry(part('shop_' + style)), shopInside, 'shop-' + style);
  for (const name of ['awning_r', 'awning_g']) spread(merged(part(name)), solid, name);

  // 招牌：每个店名一批。不用 BatchedMesh，它会被打进首屏共用包。
  const neon = [], hues = SHOPS.map((_, name) => NEON[part('blade_' + name).children.map(({ material }) => material.name).find(key => NEON[key] && key !== 'neon_white') ?? 'neon_white']);
  for (const name of SHOPS.keys()) {
    spread(signGeometry(part('sign_' + name)), solid, 'sign_' + name);
    spread(bladeGeometry(part('blade_' + name)), solid, 'blade_' + name);
  }
  let open = 0;
  for (const { h, shops } of plan.buildings) for (const { name, blade, x, z, yaw, width } of shops) {
    if (name < 0) continue;
    open++;
    if (!blade) continue;
    const k = bladeScale(name, h);
    neon.push({ x: x - Math.cos(yaw) * width / 2 + Math.sin(yaw) * 1.6 * k, y: BASE + 5 + SHOPS[name].zh.length * .5 * k, z: z + Math.sin(yaw) * width / 2 + Math.cos(yaw) * 1.6 * k, hue: hues[name] });
  }

  // 做旧零件和贴花
  const decals = decalMaterial(maps.decals, uniforms);
  for (const name of ['ac', 'escape', 'pipe', 'cable']) spread(merged(assets.worn.getObjectByName(name)), solid, 'wear-' + name, { range: name === 'pipe' || name === 'escape' ? 130 : 80 });
  spread(new PlaneGeometry(), decals, 'decal', { range: 90, order: 3 });

  // 高楼的霓虹边线和临街大屏
  const lines = [], screens = [];
  for (const { x, z, w, d, h, rot, faces, seed, infill, kind } of plan.buildings) {
    if (h > 80 && !infill) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const u = sx * (w / 2 + .12), v = sz * (d / 2 + .12), c = Math.cos(rot), s = Math.sin(rot);
      lines.push([x + u * c + v * s, 12, z - u * s + v * c, rot, 1, h - 13, 1, new Color(EDGE[seed % EDGE.length]).multiplyScalar(1.7)]);
    }
    const wall = h > 24 && kind !== 'balcony' && seed % 5 < 3 && faces.find(face => face.street && !face.hidden && face.width > 14);
    if (wall) screens.push([wall.x + wall.nx * .5, BASE + 14.5, wall.z + wall.nz * .5, wall.yaw, seed % SCREENS.length]);
  }
  const lineMaterial = new MeshBasicMaterial(), screenMaterial = new MeshBasicMaterial({ map: maps.billboard, color: new Color(1.25, 1.25, 1.25) });
  if (lines.length) {
    const mesh = instances(new BoxGeometry(.16, 1, .16).translate(0, .5, 0), lineMaterial, lines.map(item => item.slice(0, 7)), 'edge');
    mesh.frustumCulled = false;
    lines.forEach((item, i) => mesh.setColorAt(i, item[7]));
    group.add(mesh);
  }
  for (const [i, [from, span, width]] of SCREENS.entries()) {
    const face = new PlaneGeometry(width, width / (span * 3)), { uv } = face.attributes;
    for (let k = 0; k < uv.count; k++) uv.setX(k, from + uv.getX(k) * span);
    const items = screens.filter(item => item[4] === i).map(([x, y, z, yaw]) => [x, y, z, yaw, 1, 1, 1]);
    if (items.length) group.add(instances(face, screenMaterial, items, 'screen'));
  }

  // 路灯、行道树、街边道具和停放车辆
  spread(merged(part('lamp')), solid, 'lamps', { range: 260 });
  const leaf = leafLight(new MeshStandardMaterial({ map: maps.leaf, alphaTest: .45, side: DoubleSide, roughness: .8, color: '#a9ad8c' }), uniforms);
  for (const i of [0, 1]) {
    spread(merged(part('tree_' + i), name => name === 'bark'), solid, 'tree-bark-' + i, { range: 260 });
    spread(merged(part('tree_' + i), name => name === 'leaf'), leaf, 'tree-leaf-' + i, { range: 260 });
  }
  const propMaterials = [], propParts = {};
  for (const kind of ['hydrant', 'bin', 'bench']) {
    assets.props.getObjectByName(kind).traverse(mesh => {
      if (!mesh.isMesh) return;
      const material = bounceLight(mesh.material.clone(), uniforms, .8);
      // 原素材是红漆长椅和锈桶，换成素木色与深灰金属
      if (kind !== 'hydrant') { material.map = null; material.color.set(kind === 'bench' ? '#514a43' : '#43484c'); }
      propMaterials.push(material);
      (propParts[kind] ??= []).push(kind + '-' + propMaterials.length);
      spread(mesh.geometry, material, kind + '-' + propMaterials.length, { range: 100 });
    });
  }
  const boxes = scene.getObjectByName('ambient-traffic-bodies');
  // 与城市车流同一时钟，减少动态效果时一起静止
  const clock = () => boxes ? boxes.material.uniforms.uTime.value : performance.now() / 1000;
  const traffic = createTraffic(boxes, plan, assets.vehicles, uniforms, maps);
  group.add(...traffic.meshes);
  const glow = new Group();
  const { halo, cone, shaft } = streetGlow(plan.lamps, neon);
  glow.add(halo);
  spread(cone, shaft, 'cone', { order: 4 });
  tiles.fill(splitPlan(plan, cableItems(lampPairs(plan.lamps)), CELL));

  // 每个城区的铺地固定用自己的光照图和路缘。外城的铺地覆盖全城，在当前城区的圆内让位给更细的那一块
  const hole = { value: new Vector3() };
  const own = districts.map(district => streetUniforms(district.light ? district : districts[whole]));
  const paving = districts.map(({ plan: { grounds } }, i) => pavementMaterial({ ...uniforms, ...own[i], uStreetWet: uniforms.uStreetWet, uStreetHole: i === whole ? hole : { value: new Vector3() } }, maps, grounds));
  const floors = [], kerbs = [];
  districts.forEach(({ kerbLine, ground }, i) => pavementGeometry(kerbLine, ground.rect).forEach((geometry, k) => {
    const pavement = new Mesh(geometry, paving[i]);
    pavement.name = 'street-pavement';
    pavement.renderOrder = 2; // 人行道和楼芯大多被楼面挡住，放在后面画
    geometry.computeBoundingSphere();
    flat.add(pavement);
    if (k) kerbs.push({ mesh: pavement, i, ...geometry.boundingSphere.center, reach: geometry.boundingSphere.radius + KERB_RANGE });
    else floors[i] = pavement;
  }));
  /** 显示当前城区与外城的铺地；路缘石只画附近的。 */
  function lay({ x, z }) {
    floors.forEach((mesh, i) => { mesh.visible = i === active || i === whole; });
    for (const kerb of kerbs) kerb.mesh.visible = (whole >= 0 || kerb.i === active) && (kerb.x - x) ** 2 + (kerb.z - z) ** 2 < kerb.reach ** 2;
    if (whole >= 0 && active !== whole) hole.value.set(areas[active].x, areas[active].z, areas[active].r + 7.9);
    else hole.value.z = 0;
    // 外城铺开后，原有的树由 createGrove 逐棵收起
    if (whole >= 0) groveClear.value.z = 0;
    else groveClear.value.set(area.x, area.z, area.r + 6);
  }
  /** 换到镜头所在的城区：光照图、路缘、铺地、氛围中心和树木范围一起换。 */
  function follow(point) {
    const next = choose(active, point);
    if (next === active) return;
    active = next;
    Object.assign(area, areas[active]);
    const { ground: { rect, scale }, light, kerb } = districts[active];
    uniforms.uStreetLight.value = light;
    uniforms.uStreetKerb.value = kerb;
    uniforms.uStreetRect.value.set(rect[0], rect[1], 1 / rect[2], scale);
  }
  // 其余城区的普通楼只换楼面，位置和尺寸不变
  const known = lotFinder(plan.buildings.filter(({ infill }) => !infill)), rest = plainBuildings(lots.filter(({ x, z }) => !known(x, z)));
  const far = createFar([...plan.buildings, ...rest], uniforms, maps);
  group.add(far.mesh);
  const people = assets.people && createCrowd({ scene, set: assets.people, crowd: plan.crowd, lamps: plan.lamps, uniforms, ground: PAVEMENT });
  if (people) group.add(...people.meshes);
  const landmarks = assets.landmarks && createLandmarks({ scene, set: assets.landmarks, uniforms, maps, glass });
  // 平涂的场所外墙和圆球树
  const blank = count => Array.from({ length: count }, () => [0, 0, 0, 0, 1, 1, 1]);
  const surfaces = createSurfaces({ scene, uniforms, maps, skip: mesh => { for (let at = mesh; at; at = at.parent) if (/^roam-(street|car)/.test(at.name)) return true; return false; } });
  // 外城铺开后只保留公园、河岸和铁路旁的树
  const kept = (x, z) => whole >= 0 && inDark(x, z, 12) || areas.every(item => Math.hypot(x - item.x, z - item.z) >= item.r + 6);
  const grove = createGrove({ scene, kept, always: whole >= 0, build: count => [0, 1].map(i => [['bark', solid], ['leaf', leaf]].map(([kind, material]) => {
    const mesh = instances(merged(part('tree_' + i), name => name === kind), material, blank(count), 'grove-' + kind);
    mesh.frustumCulled = false;
    return mesh;
  })) });
  group.add(...grove.meshes);
  let scanned = -Infinity, mirrored = false;
  const refresh = view => {
    const now = performance.now();
    if (now - scanned > 900) { scanned = now; surfaces.scan(); grove.scan(); }
    grove.update(view.position);
  };
  // 样品只用来接入高度雾和预编译，之后生成的分块沿用同一批材质
  const samples = new Group(), sample = tiles.samples();
  samples.add(...sample, ...[levels.distant, levels.fading].map(material => { const mesh = instances(geometries.punched, material, [[0, -900, 0, 0]], 'sample'); sample.push(mesh); return mesh; }));
  for (const root of [group, flat, samples]) applyHeightFog(root);
  group.add(tiles.group); // 倒影场景只认这一个组
  scene.add(group, flat, glow, samples);
  for (const mesh of landmarks?.meshes ?? []) { applyHeightFog(mesh); mesh.updateMatrixWorld(); }
  for (const root of [group, flat, glow]) root.traverse(object => { object.updateMatrixWorld(); object.matrixAutoUpdate = false; });
  const standing = [...plan.buildings.filter(({ infill }) => !infill), ...rest], originals = hideOriginals(scene, standing);
  lay(camera.position);

  beams = createBeams({ scene, renderer: engine.renderer, uniforms, people: people?.bodies ?? [], cars: traffic.bodies });
  const mood = createMood(scene, CITY), { onBeforeRender, onAfterRender } = scene;
  scene.onBeforeRender = (renderer, _, view, target) => {
    onBeforeRender.call(scene, renderer, scene, view, target); // 俯瞰写实层按镜头高度调整强度
    follow(view.position); lay(view.position); mood.enter(view.position); traffic.update(view); people?.update(view, clock()); refresh(view); tiles.stream(view.position); tiles.dress(view.position); far.update(view.position); beams.render(view, mood.amount(), mirrored); mirrored = false;
  };
  scene.onAfterRender = (renderer, _, view) => {
    mood.leave();
    onAfterRender.call(scene, renderer, scene, view);
  };

  // 多重采样换成输出时的一次画面级抗锯齿，密集的楼面零件上省下的时间最多
  const { renderer, composer, sceneTarget } = engine, fullSamples = sceneTarget.samples, fullRatio = renderer.getPixelRatio();
  const sharpness = ratio => { renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); };
  const sampling = count => { sceneTarget.samples = count; sceneTarget.dispose(); };
  const restoreOutput = lightenOutput(engine);
  if (restoreOutput && fullSamples) sampling(0);
  // 镜头周围的分块一次生成好，再预先编译，避免第一次看到街景时停顿。
  tiles.stream(camera.position, Infinity);
  const target = renderer.getRenderTarget();
  renderer.setRenderTarget(sceneTarget);
  try {
    for (const { light, kerb } of districts) if (light) { renderer.initTexture(light); renderer.initTexture(kerb); }
    for (const mesh of flat.children) mesh.visible = true;
    renderer.compile(scene, camera);
    lay(camera.position);
    samples.removeFromParent();
    for (const mesh of sample) release(mesh);
    const lamp = plan.lamps.reduce((best, item) => Math.hypot(item.x - area.x, item.z - area.z) < Math.hypot(best.x - area.x, best.z - area.z) ? item : best);
    // 环境图当作无穷远处理，近处的灯头会在玻璃上映成大光斑，拍摄时收起
    // 来往的车和人只是碰巧经过，也不该留在环境图里
    const passing = [glow, ...tiles.group.children.filter(({ name }) => /^street-(lamps|cone)$/.test(name)), ...traffic.meshes, ...people?.bodies.map(({ mesh }) => mesh) ?? [], scene.getObjectByName('ambient-traffic-lights')]
      .filter(object => object?.visible);
    for (const object of passing) object.visible = false;
    mood.capture(renderer, [lamp.x + Math.sin(lamp.yaw) * 5, 3.2, lamp.z + Math.cos(lamp.yaw) * 5]);
    for (const object of passing) object.visible = true;
    mood.dress(traffic.material);
  } finally { renderer.setRenderTarget(target); }
  // 漫游期间像素比降到 1.5，换取稳定帧率
  if (fullRatio > ROAM_RATIO) sharpness(ROAM_RATIO);

  let live = true;
  /** 逐个补上其余城区的地面图，补好前由外城的图顶替。 */
  async function finish() {
    for (const [i, district] of districts.entries()) {
      if (district.light) continue;
      try {
        await district.finish();
        for (const texture of [district.light, district.kerb]) for (const _ of uploadStrips(renderer, texture)) {
          await new Promise(done => requestAnimationFrame(done));
          if (!live) break;
        }
      } catch (error) { console.warn('街区地面图加载失败，沿用外城的图：', error); continue; }
      if (!live) { district.light.dispose(); district.kerb.dispose(); return; }
      for (const [name, { value }] of Object.entries(streetUniforms(district))) if (name !== 'uStreetWet') own[i][name].value = value;
      arrived[i] = true;
    }
  }
  void finish();
  const infill = plan.buildings.filter(({ infill: added }) => added).map(({ x, z, w, d, h, rot }) => ({ x, z, w, d, h, rot }));
  /** 收起街景并还原城市原貌，可重复调用。 */
  function retire() {
    if (!live) return;
    live = false;
    Object.assign(scene, { onBeforeRender, onAfterRender });
    // 自动降档会自行关闭多重采样，这里只在仍是高画质时还原
    if (restoreOutput && fullSamples && engine.stats().quality === 'high') sampling(fullSamples);
    // 期间若已自动降档，保留降档后的值
    if (fullRatio > ROAM_RATIO && renderer.getPixelRatio() === ROAM_RATIO) sharpness(fullRatio);
    restoreOutput?.();
    mood.dispose();
    traffic.dispose();
    people?.dispose();
    beams.dispose();
    surfaces.dispose();
    landmarks?.dispose();
    grove.dispose();
    originals.restore();
    groveClear.value.z = 0;
    tiles.dispose();
    far.dispose();
    group.removeFromParent();
    flat.removeFromParent();
    glow.removeFromParent();
    for (const root of [group, flat, glow]) root.traverse(object => { object.dispose?.(); object.geometry?.dispose(); });
    for (const material of [...Object.values(levels), decals, shopInside, glass, leaf, shaft, lineMaterial, screenMaterial, ...paving, ...glow.children.map(item => item.material), ...propMaterials]) material.dispose();
    // 路面着色器仍引用这组参数，把范围移到城外即恢复原来的路面
    uniforms.uStreetRect.value.x = 1e6;
    uniforms.uBeamAt.value.w = uniforms.uFloorRect.value.w = 0;
    for (const lot of infill) lot.gone = true;
  }

  return {
    group, uniforms, road: ROAD_GLSL,
    /** 街区内的氛围强度，漫游据此压低跟车镜头。 */
    near: () => live ? mood.amount() : 0,
    lots: infill,
    covers: ({ x, z }) => areas.some(item => districtGap(item, x, z) < 12),
    /** 绘制倒影前收起远处楼面和细碎设施，传入空值恢复。 */
    mirrorNear(point) {
      if (!live) return;
      if (point) { mood.enter({ x: point[0], y: 0, z: point[1] }); tiles.dress(at.set(point[0], 3, point[1]), { detail: 15, reach: MIRROR_RANGE, hide: SMALL }); }
      else { mood.leave(); mirrored = true; tiles.dress(camera.position); }
      for (const mesh of group.children) {
        if (!mesh.isMesh) continue;
        const { center, radius } = mesh.boundingSphere;
        mesh.visible = !point || (!/-(shadow|far)/.test(mesh.name)
          && Math.hypot(center.x - point[0], center.z - point[1]) - radius < MIRROR_RANGE);
      }
    },
    weather(wetness) { uniforms.uStreetWet.value = Math.max(0, Math.min(1, wetness)); },
    stats: () => ({ ready: live, district: districts[active].id, districts: districts.length, detailed: arrived.filter(Boolean).length, buildings: plan.buildings.length, replaced: originals.count, expected: standing.length, shops: open, traffic: traffic.count(), people: people?.count(), landmarks: landmarks?.count ?? 0, batches: group.children.length - 1 + tiles.stats().batches, tiles: tiles.stats() }),
    dispose: retire,
  };
}

function disposeStreetAssets({ districts, kit, props, vehicles, worn, people, landmarks, maps }) {
  landmarks?.dispose();
  people?.dispose();
  for (const root of [kit, props, vehicles, worn]) root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const value of Object.values(mesh.material)) if (value?.isTexture) value.dispose();
    mesh.material.dispose();
  });
  for (const texture of [...Object.values(maps), ...districts.flatMap(({ light, kerb }) => [light, kerb])]) texture?.dispose();
}
