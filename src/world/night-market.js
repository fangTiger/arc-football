// 夜市的写实外景：布篷摊位、钢桁架牌楼、灯串和带灯光的广场。灯光由 tools/street-kit/blender/market.py 离线烘焙。
// 桌面画质按需加载；读取完成前和失败时保留原模型。
import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, RepeatWrapping, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyHeightFog } from './atmos.js';
import { t } from './i18n-city-common.js';
import { panel, rng, signTex } from './kit.js';
import { fetchPack } from './unpack.js';

const BASE = '/assets/street/';
const FLOOR = .705; // 略高于场地原有的人行步道
const KINDS = ['fruit', 'dimsum', 'grill', 'dessert', 'table'];
const STRIDE = 12;
const noHit = () => {};

/** 按布局把一种或多种模型拼成一份几何体。places 为 [x, z, 朝向]。 */
function assemble(data, models, picks) {
  const vertices = picks.reduce((sum, [name, places]) => sum + models[name].vertices * places.length, 0);
  const indices = picks.reduce((sum, [name, places]) => sum + models[name].indices * places.length, 0);
  const position = new Float32Array(vertices * 3), uv = new Uint16Array(vertices * 2), index = new Uint32Array(indices);
  const view = new DataView(data);
  let v = 0, k = 0;
  for (const [name, places] of picks) {
    const { at, vertices: count, index: from, indices: size } = models[name], order = new Uint16Array(data, from, size);
    for (const [x, z, yaw] of places) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let i = 0; i < size; i++) index[k++] = v + order[i];
      for (let i = 0; i < count; i++, v++) {
        const o = at + i * STRIDE, px = view.getInt16(o, true) / 500, py = view.getInt16(o + 2, true) / 500, pz = view.getInt16(o + 4, true) / 500;
        position[v * 3] = x + px * c + pz * s; position[v * 3 + 1] = FLOOR + py; position[v * 3 + 2] = z - px * s + pz * c;
        uv[v * 2] = view.getUint16(o + 8, true); uv[v * 2 + 1] = view.getUint16(o + 10, true);
      }
    }
  }
  const geometry = new BufferGeometry().setIndex(new BufferAttribute(index, 1));
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2, true));
  return geometry;
}

/** 广场铺地：石板花纹乘以烘焙灯光。中间一条浅石步道通向摊位，两侧为深色方石。 */
function floorMesh({ area: [left, right, back, front], scale }, light, stone, aisle) {
  const geometry = new PlaneGeometry(right - left, front - back).rotateX(-Math.PI / 2).translate((left + right) / 2, FLOOR, (back + front) / 2);
  const material = new MeshBasicMaterial({ map: light, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); // 压过场地原有的步道
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uStone: { value: stone } });
    shader.vertexShader = 'varying vec2 vSpot; varying vec3 vFloorAt;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vSpot = position.xz; vFloorAt = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = 'uniform sampler2D uStone; varying vec2 vSpot; varying vec3 vFloorAt;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 light = texture2D(map, vMapUv).rgb * ${scale.toFixed(1)};
      vec2 at = vSpot - vec2(${aisle.toFixed(2)}, 0.); float side = abs(at.x), wide = length(fwidth(vSpot));
      bool lane = side < 4.6; float rim = 1. - smoothstep(.16, .16 + wide, abs(side - 4.6));
      vec2 size = lane ? vec2(1.15, .575) : vec2(1.6), cell = at / size; if (lane) cell.x += .5 * mod(floor(cell.y), 2.);
      vec2 edge = (.5 - abs(fract(cell) - .5)) * size;
      float fine = 1. - smoothstep(.05, .30, wide), joint = (1. - smoothstep(.006, .014 + wide * .6, min(edge.x, edge.y))) * fine;
      float tone = fract(sin(dot(floor(cell), vec2(19.13, 73.9))) * 1472.17);
      vec3 grain = texture2D(uStone, vSpot / 2.6).rgb; float speck = mix(1., dot(grain, vec3(.333)) * 2.6, .75);
      vec3 base = lane ? vec3(.40, .345, .285) : vec3(.235, .205, .185);
      base = mix(base, vec3(.50, .42, .33), rim);
      // 每四块方石一道浅色嵌线，俯瞰时分出格子
      vec2 band = abs(fract(at / 6.4 + .5) - .5) * 6.4;
      if (!lane) base = mix(base, vec3(.33, .285, .24), (1. - smoothstep(.13, .15 + wide, min(band.x, band.y))) * (.35 + .65 * fine));
      base *= (.86 + .28 * tone * fine) * speck * (1. - .62 * joint);
      // 俯瞰时整座城市提亮，广场跟着亮；贴地漫游时收回来，明暗更分明
      float low = 1. - smoothstep(35., 130., cameraPosition.y);
      vec3 lit = light * mix(7.5, 3.6, low); lit = mix(lit, vec3(dot(lit, vec3(.35, .5, .15))) * vec3(1.12, .97, .80), .45 * low);
      diffuseColor.rgb = base * (lit + mix(vec3(.19, .135, .115), vec3(.055, .045, .050), low));`);
  };
  material.customProgramCacheKey = () => 'market-floor-1';
  const mesh = new Mesh(geometry, material);
  mesh.name = 'market-floor';
  return mesh;
}

/** 灯串：小灯泡加细电线，线两端固定、中间自然下垂。 */
function festoons(strings, poles) {
  const roll = rng(77), spots = [], lines = [], point = new Vector3(), next = new Vector3();
  const hang = ([ax, ay, az], [bx, by, bz], sag, u, out) => out.set(ax + (bx - ax) * u, ay + (by - ay) * u - 4 * sag * u * (1 - u) + FLOOR, az + (bz - az) * u);
  const segment = new Object3D(), wire = new CylinderGeometry(1, 1, 1, 3, 1, true);
  const stick = (from, to, radius) => {
    segment.position.copy(from).add(to).multiplyScalar(.5);
    segment.scale.set(radius, from.distanceTo(to), radius);
    segment.quaternion.setFromUnitVectors(Object3D.DEFAULT_UP, to.clone().sub(from).normalize());
    segment.updateMatrix();
    lines.push(wire.clone().applyMatrix4(segment.matrix));
  };
  for (const [a, b, sag] of strings) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), count = Math.round(long / .85), steps = Math.max(4, Math.round(long / 2.6));
    for (let i = 1; i < count; i++) { hang(a, b, sag, i / count, point); spots.push(point.x, point.y - .1, point.z, roll()); }
    for (let i = 0; i < steps; i++) stick(hang(a, b, sag, i / steps, point), hang(a, b, sag, (i + 1) / steps, next), .014);
  }
  for (const [x, z, high] of poles) stick(point.set(x, FLOOR, z), next.set(x, FLOOR + high, z), .075);
  const group = new Group(), bulbs = new InstancedMesh(new IcosahedronGeometry(.14, 1), new MeshBasicMaterial(), spots.length / 4), color = new Color(), pose = new Object3D();
  for (let i = 0; i < bulbs.count; i++) {
    const pick = spots[i * 4 + 3];
    pose.position.fromArray(spots, i * 4); pose.updateMatrix(); bulbs.setMatrixAt(i, pose.matrix);
    bulbs.setColorAt(i, color.set(pick < .86 ? '#ffc684' : pick < .94 ? '#ff8f6a' : '#ffe9c8').multiplyScalar(2.3 + roll() * .7));
  }
  group.add(new Mesh(mergeGeometries(lines), new MeshBasicMaterial({ color: '#1d1917' })), bulbs);
  return { group, bulbs };
}

/** 顾客：远看是小人，漫游走近后由街景人群系统换成真人。 */
function visitors(crowd) {
  const roll = rng(52), tints = ['#5b4a42', '#3f4b5c', '#7a4038', '#6d6455', '#2f3338', '#8a7a63'];
  const people = crowd.map(([x, z, yaw]) => ({ x, y: FLOOR, z, yaw }));
  const body = mergeGeometries([new CylinderGeometry(.2, .15, .74, 7).translate(0, 1.13, 0), new CylinderGeometry(.16, .12, .8, 6).translate(0, .4, 0), new SphereGeometry(.125, 7, 5).translate(0, 1.65, 0)]);
  const mesh = new InstancedMesh(body, new MeshBasicMaterial(), people.length), pose = new Object3D(), color = new Color();
  people.forEach(({ x, y, z, yaw }, i) => {
    pose.position.set(x, y, z); pose.rotation.y = yaw; pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, color.set(tints[Math.floor(roll() * tints.length)]).multiplyScalar(.8));
  });
  mesh.userData.crowd = { bodies: [mesh], people: () => people };
  return mesh;
}

/**
 * 读取素材并替换夜市外景。
 * @returns {Promise<{sign: Mesh, dispose: () => void} | null>} 场景在读取期间已释放时返回 null
 */
export async function dressNightMarket({ place, renderer, alive = () => true }) {
  const textures = new TextureLoader(), read = async (name, as) => { const reply = await fetch(BASE + name); if (!reply.ok) throw new Error('夜市素材读取失败：' + name); return reply[as](); };
  const [info, data, ...maps] = await Promise.all([read('market.json', 'json'), fetchPack(BASE + 'market.pack'),
    ...['market-stalls.webp', 'market-gate.webp', 'market-ground.webp', 'pave-diff.webp'].map(name => textures.loadAsync(BASE + name))]);
  if (!alive()) { for (const map of maps) map.dispose(); return null; }
  const [stallMap, gateMap, light, stone] = maps;
  for (const map of maps) { map.colorSpace = SRGBColorSpace; map.anisotropy = 8; map.minFilter = LinearMipmapLinearFilter; map.magFilter = LinearFilter; }
  stone.wrapS = stone.wrapT = RepeatWrapping;
  const { layout, models, scale } = info, [gateX, gateZ] = layout.gate, group = new Group(), inner = new Group();
  const where = kind => layout.stalls.filter(([k]) => k === kind).map(([, x, z, yaw]) => [x, z, yaw]);
  const picks = KINDS.map((name, kind) => [name, where(kind)]);
  for (const [name, kind] of [['fruit-goods', 0], ['grill-goods', 2]]) picks.push([name, where(kind)]);
  const glowing = map => new MeshBasicMaterial({ map, color: new Color().setScalar(scale) });
  const stalls = new Mesh(assemble(data, models, picks), glowing(stallMap)), gate = new Mesh(assemble(data, models, [['gate', [[gateX, gateZ, 0]]]]), glowing(gateMap));
  const lines = festoons(layout.strings, layout.poles), floor = floorMesh(info.ground, light, stone, layout.aisle);
  // 招牌只有发光的字，底板和灯管边框在牌楼模型上
  const sign = panel(signTex([{ text: () => t('citySignBazaar'), color: '#ffe6ef', glow: '#ff4f9a', blur: 34, font: '800 205px system-ui,"PingFang SC",sans-serif' }], { w: 1400, h: 300, bg: '', border: '' }), 23.4, 5, 1.7);
  sign.position.set(gateX, FLOOR + 14, gateZ + 1.74);
  inner.add(floor, stalls, gate, lines.group, sign, visitors(layout.crowd));
  inner.rotation.y = -place.site.angle;
  inner.traverse(object => { object.raycast = noHit; });
  group.name = 'night-market';
  group.userData.dynamic = group.userData.lodKeep = true;
  group.add(inner);
  applyHeightFog(group);
  for (const map of maps) renderer.initTexture(map);
  renderer.initTexture(sign.material.map);
  place.group.add(group);
  group.updateMatrixWorld(true);
  place.useRealistic(group, level => { lines.bulbs.material.color.setScalar(.55 + .45 * level); stalls.material.color.setScalar(scale * (.86 + .14 * level)); });
  return {
    sign,
    dispose() {
      place.useRealistic(null);
      group.removeFromParent();
      group.traverse(({ geometry, material }) => { geometry?.dispose(); material?.map?.dispose(); material?.dispose(); });
      stone.dispose();
    },
  };
}
