// 场所写实外壳：漫游时用带烘焙灯光的石材、铜框和门厅，替换汇兑所与交易所近处的简模。
// 招牌、数据屏、穹顶和塔楼沿用原楼；退出漫游后全部还原。外壳由 tools/street-kit/blender/landmarks.py 生成。
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, Vector4 } from 'three';
import { LAYOUT } from '../../catalog.js';
import { snowGLSL, snowUniforms } from '../../snow-cover.js';
import { BEAM_GLSL, STREET_GLSL } from './materials.js';
import { fetchPack } from '../../unpack.js';

// 顺序与生成脚本的材质编号一致：[颜色, 粗糙度, 金属度, 自发光, 砌缝方式]。砌缝：1 错缝石块，2 方板
const FINISH = [
  ['#b9ad96', .82, 0, 0, 1], ['#c9bda6', .8, 0, 0, 0], ['#58534d', .55, 0, 0, 2], ['#8f867a', .2, 0, 0, 2], ['#7a5833', .36, .7, 0, 0], ['#25262a', .42, .5, 0, 0],
  ['#cfc4b0', .5, 0, 0, 2], ['#74502f', .6, 0, 0, 0], ['#ffcf96', .5, 0, 2.1, 0], ['#dfeaff', .5, 0, 1.7, 0], ['#ffd6a0', .5, 0, 3.4, 0], ['#3d434b', .7, .1, 0, 0], ['#2f4a48', .8, 0, 0, 0],
];
const STRIDE = 12, QUAD = STRIDE * 4;

/**
 * 每个场所保留原楼的哪些部分。带贴图的网格（招牌、数据屏、穹顶、塔楼玻璃）始终保留；
 * 其余网格逐个三角面判断，参数为三角面中心在场所坐标系里的位置。
 */
const KEEP = {
  // 穹顶和鼓座
  fx: (x, y, z) => y >= 38.2 && z <= 12.4 && Math.hypot(x, z + 6) <= 18.7,
  // 裙房屋面以上的塔楼，以及广场上的两面旗
  exchange: (x, y, z) => y > 26.9 || (z > 30.5 && y > 8.9),
};
/** 玻璃面：[横向起点, 终点, 下沿, 上沿, 墙面位置, 朝向]。朝向 z、-z 沿 x 排列，朝向 x、-x 沿 z 排列。 */
const PANES = {
  fx: [[-20.1, -11.9, 6, 20.6, 5.86, 'z'], [-5.4, 5.4, 6, 21.6, 5.86, 'z'], [11.9, 20.1, 6, 20.6, 5.86, 'z'],
    ...[-1, 1].flatMap(side => [-4.7, 0, 4.7].map(at => [side * 37.2 + at - 1.45, side * 37.2 + at + 1.45, 9.4, 16.2, 11.4, 'z'])),
    ...[-1, 1].flatMap(side => [1, -9, -19].map(at => [at + 2.1, at + 5.4, 10, 18.3, side * 43.92, side > 0 ? 'x' : '-x']))],
  exchange: [[-7.4, 21.4, 2.8, 11.3, 22.3, 'z'], [21.6, 33, 2.8, 13.9, 22, 'z'], [17.4, 33, 13.9, 25, 22, 'z'], [-22, 22, 2.8, 25, 33, 'x'], [-33, 33, 2.8, 25, -22, '-z']],
};

const SIGN = { fx: { from: 29.32, at: [0, 29.38, 18.2] }, exchange: { from: 15.5, at: [7, 14.42, 31.7] } };

/** 数据屏：压暗底色、提亮字面，走近能看到灯珠颗粒。内容仍由原楼绘制。返回还原函数。 */
function ledScreen(material) {
  const { onBeforeCompile, customProgramCacheKey } = material, key = customProgramCacheKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 pixel = texture2D(emissiveMap, vEmissiveMapUv).rgb; float power = dot(pixel, vec3(.3, .6, .1));
      vec2 bead = vEmissiveMapUv * vec2(textureSize(emissiveMap, 0)) * .5; float dense = max(fwidth(bead.x), fwidth(bead.y));
      vec2 dot2 = fract(bead) - .5; float grains = mix(1.35 * smoothstep(.5, .28, length(dot2)), .8, smoothstep(.12, .5, dense));
      totalEmissiveRadiance = pixel * mix(.22, 2.1, smoothstep(.10, .5, power)) * grains;
      diffuseColor.rgb *= .06;`);
  };
  material.customProgramCacheKey = () => key + '-led-1';
  material.needsUpdate = true;
  return () => { Object.assign(material, { onBeforeCompile, customProgramCacheKey }); material.needsUpdate = true; };
}

/** 把压缩的块面数据还原成几何体，法线按面计算。 */
export function shellGeometry(buffer, { offset, quads }) {
  const view = new DataView(buffer, offset, quads * QUAD), count = quads * 4;
  const position = new Float32Array(count * 3), normal = new Int8Array(count * 3), uv = new Uint16Array(count * 2), look = new Uint8Array(count * 2), index = new Uint32Array(quads * 6);
  for (let i = 0; i < count; i++) {
    const at = i * STRIDE;
    for (let k = 0; k < 3; k++) position[i * 3 + k] = view.getInt16(at + k * 2, true) / 500;
    look[i * 2] = view.getUint8(at + 6);
    look[i * 2 + 1] = view.getUint8(at + 7);
    uv[i * 2] = view.getUint16(at + 8, true);
    uv[i * 2 + 1] = view.getUint16(at + 10, true);
  }
  for (let q = 0; q < quads; q++) {
    const a = q * 12, d = (i, j, k) => position[a + i * 3 + k] - position[a + j * 3 + k];
    const n = [0, 1, 2].map(k => d(2, 0, (k + 1) % 3) * d(3, 1, (k + 2) % 3) - d(2, 0, (k + 2) % 3) * d(3, 1, (k + 1) % 3)), size = Math.hypot(...n) || 1;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) normal[a + i * 3 + k] = Math.round(n[k] / size * 127);
    index.set([0, 1, 2, 0, 2, 3].map(i => q * 4 + i), q * 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3, true));
  geometry.setAttribute('aLight', new BufferAttribute(uv, 2, true));
  geometry.setAttribute('aLook', new BufferAttribute(look, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export function paneGeometry(panes) {
  const position = [], normal = [], index = [];
  panes.forEach(([a, b, low, high, at, face], i) => {
    const sign = face[0] === '-' ? -1 : 1, along = face.endsWith('z'), [from, to] = (sign > 0) === along ? [a, b] : [b, a];
    for (const [u, y] of [[from, low], [to, low], [to, high], [from, high]]) {
      position.push(...(along ? [u, y, at] : [at, y, u]));
      normal.push(...(along ? [0, 0, sign] : [sign, 0, 0]));
    }
    index.push(...[0, 1, 2, 0, 2, 3].map(k => i * 4 + k));
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setIndex(index);
  return geometry;
}

/** 按三角面中心筛选，返回共用顶点数据的新几何体。 */
export function keepTriangles(geometry, keep) {
  const { position } = geometry.attributes, { index } = geometry, total = index?.count ?? position.count, kept = [];
  for (let i = 0; i < total; i += 3) {
    const at = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k), middle = axis => (position[axis](at[0]) + position[axis](at[1]) + position[axis](at[2])) / 3;
    if (keep(middle('getX'), middle('getY'), middle('getZ'))) kept.push(...at);
  }
  const copy = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) copy.setAttribute(name, attribute);
  copy.setIndex(kept);
  copy.boundingBox = geometry.boundingBox;
  copy.boundingSphere = geometry.boundingSphere;
  return copy;
}

function shellMaterial(uniforms, { wallMap }, light, scale) {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const tone = FINISH.map(([hex, rough]) => { const { r, g, b } = new Color(hex); return new Vector4(r, g, b, rough); }), finish = FINISH.map(([, , metal, glow, joint]) => new Vector4(metal, glow, joint, 0));
  material.userData.real = true; // 已是写实画法，外墙改写时跳过
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, snowUniforms(), { uWallMap: { value: wallMap }, uShellLight: { value: light }, uShellTone: { value: tone }, uShellFinish: { value: finish } });
    shader.vertexShader = `attribute vec2 aLight, aLook; flat varying int vKind; varying float vShade; varying vec2 vLightAt; varying vec3 vSpot, vWorldAt, vFlat, vFlatWorld;
      ` + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vKind = int(aLook.x + .5); vShade = aLook.y / 200.; vLightAt = aLight; vSpot = position; vFlat = normal;
      vWorldAt = (modelMatrix * vec4(transformed, 1.)).xyz; vFlatWorld = normalize(mat3(modelMatrix) * normal);`);
    shader.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uWallMap; uniform sampler2D uShellLight; uniform vec4 uShellTone[${FINISH.length}], uShellFinish[${FINISH.length}];
      flat varying int vKind; varying float vShade; varying vec2 vLightAt; varying vec3 vSpot, vWorldAt, vFlat, vFlatWorld;
      ${STREET_GLSL} ${BEAM_GLSL} ${snowGLSL}
      ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 tone = uShellTone[vKind], finish = uShellFinish[vKind];
        vec3 side = abs(vFlat); bool level = side.y > .7;
        vec2 at = level ? vSpot.xz : vec2(side.x > side.z ? vSpot.z : vSpot.x, vSpot.y), unit = max(fwidth(at), 1e-4);
        vec3 grain = texture(uWallMap, vec3(at / 2.9, 4.)).rgb, fine = texture(uWallMap, vec3(at / 1.3 + .37, 2.)).rgb;
        diffuseColor.rgb = tone.rgb;
        bool mineral = finish.x < .05 && finish.y < .1;
        if (mineral && vKind != 7) diffuseColor.rgb *= mix(1., clamp(dot(grain, vec3(.98)), .6, 1.4), .55) * mix(1., clamp(dot(fine, vec3(2.6)), .7, 1.3), .4);
        if (vKind == 7) diffuseColor.rgb *= .78 + .5 * texture(uWallMap, vec3(at.x * 1.9, at.y * .12, 2.)).g * 2.2;
        // 石块分缝：远处按像素宽度淡出，避免闪动
        if (finish.z > .5) {
          vec2 block = finish.z < 1.5 ? vec2(1.86, .93) : vec2(1.5), cell = at / block;
          float row = floor(cell.y); if (finish.z < 1.5) cell.x += .5 * mod(row, 2.);
          vec2 gap = (.5 - abs(fract(cell) - .5)) * block; float seam = 1. - smoothstep(.006, .016 + max(unit.x, unit.y), min(gap.x, gap.y));
          float clear = 1. - smoothstep(.05, .16, max(unit.x, unit.y));
          float pick = fract(sin(dot(vec2(floor(cell.x), row), vec2(12.99, 78.23))) * 43758.5);
          diffuseColor.rgb *= (1. - .55 * seam * clear) * (.93 + .14 * pick);
        }
        // 室外石材的雨痕和贴地污渍
        if (vKind < 3) {
          float run = textureLod(uWallMap, vec3(at.x / 2.7, vSpot.y / 30., 2.), 1.5).g, low = exp(-max(0., vWorldAt.y - .7) * .9);
          diffuseColor.rgb *= (1. - (level ? 0. : .24) * smoothstep(.15, .105, run)) * (1. - .28 * low);
        }
        bool open = level && vFlat.y > 0. && (vKind < 3 || vKind == 11 || vKind == 4);
        if (open) diffuseColor.rgb *= 1. - .35 * uStreetWet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = open ? mix(tone.a, .16, uStreetWet) : tone.a;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = finish.x;')
      .replace('#include <emissivemap_fragment>', `
        vec3 lit = texture2D(uShellLight, vLightAt).rgb; lit *= ${scale.toFixed(1)};
        lit = mix(lit, vec3(dot(lit, vec3(.4, .45, .15))), .22);
        vec3 shell = lit * vShade;
        totalEmissiveRadiance += finish.y > .1 ? tone.rgb * finish.y : diffuseColor.rgb * (shell * (1. - .35 * finish.x) + beamAt(vWorldAt, normalize(vFlatWorld)));`)
      .replace('#include <opaque_fragment>', `
        if (uSnow > 0. && open) outgoingLight = mix(outgoingLight, snowTint(shell), uSnow * .8 * snowPatch(vWorldAt.xz));
        #include <opaque_fragment>`)
      // 光照已经烘焙，环境图只提供金属、磨光石和湿面的反射
      .replace('#include <lights_fragment_maps>', `
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          if (finish.x > .1 || roughnessFactor < .3) radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
        #endif`);
  };
  material.customProgramCacheKey = () => 'street-shell-1';
  return material;
}

export async function loadLandmarks(base, textures) {
  const read = async (name, as) => { const reply = await fetch(base + name); if (!reply.ok) throw new Error('场所外壳读取失败：' + name); return reply[as](); };
  const [info, data] = await Promise.all([read('landmarks.json', 'json'), fetchPack(base + 'landmarks.pack')]);
  const names = Object.keys(info.models), lights = await Promise.all(names.map(name => textures.loadAsync(base + 'landmark-' + name + '.webp')));
  for (const light of lights) { light.flipY = true; light.colorSpace = 'srgb'; light.anisotropy = 4; }
  return { info, data, lights: Object.fromEntries(names.map((name, i) => [name, lights[i]])), dispose() { for (const light of lights) light.dispose(); } };
}

/** 找到场所外观的根节点：位置与城市目录一致，且带有近景组。 */
function findRoot(scene, id) {
  const [x, z] = LAYOUT.find(place => place.id === id).pos;
  return scene.children.find(({ name, position, children }) => !name && Math.hypot(position.x - x, position.z - z) < 1 && children.some(child => child.name === 'near'));
}

/** 换上写实外壳。返回新增的网格和还原函数。 */
export function createLandmarks({ scene, set, uniforms, maps, glass }) {
  const undo = [], meshes = [];
  for (const [id, model] of Object.entries(set.info.models)) {
    const root = findRoot(scene, id), near = root?.children.find(child => child.name === 'near');
    if (!near) { console.warn('没有找到场所外观，跳过写实外壳：', id); continue; }
    const hide = mesh => { const { visible } = mesh; mesh.visible = false; undo.push(() => { mesh.visible = visible; }); };
    for (const mesh of root.children) if (mesh.isMesh) hide(mesh); // 玻璃方盒、地面光斑和柱脚灯
    for (const mesh of near.children) {
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material.map) continue;
      const { geometry } = mesh, less = keepTriangles(geometry, KEEP[id]);
      mesh.geometry = less;
      // 只释放新索引；顶点数据与原几何体共用，由原场所负责
      undo.push(() => { mesh.geometry = geometry; for (const name of Object.keys(less.attributes)) less.deleteAttribute(name); less.dispose(); });
    }
    // 招牌：汇兑所的收进檐壁，交易所的立到雨棚前沿，走近时不再被雨棚挡住
    const sign = near.children.find(({ userData, position }) => userData.sign && Math.abs(position.y - SIGN[id].from) < .1);
    if (sign) {
      const { position, scale } = sign, saved = [position.clone(), scale.clone()];
      position.set(...SIGN[id].at);
      scale.multiplyScalar(.8);
      sign.updateMatrix();
      undo.push(() => { position.copy(saved[0]); scale.copy(saved[1]); sign.updateMatrix(); });
    }
    if (id === 'exchange') for (const { material } of near.children) if (material?.isMeshStandardMaterial && material.emissiveMap && material.roughness > .5) undo.push(ledScreen(material));
    const shell = new Mesh(shellGeometry(set.data, model), shellMaterial(uniforms, maps, set.lights[id], set.info.scale)), panes = new Mesh(paneGeometry(PANES[id]), glass);
    shell.name = 'street-landmark-' + id;
    panes.name = 'street-landmark-glass';
    near.add(shell, panes);
    meshes.push(shell, panes);
    undo.push(() => { shell.removeFromParent(); panes.removeFromParent(); shell.geometry.dispose(); panes.geometry.dispose(); shell.material.dispose(); });
  }
  return { meshes, count: meshes.length / 2, dispose() { for (const step of undo.reverse()) step(); undo.length = 0; } };
}
