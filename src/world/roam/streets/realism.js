// 漫游时把城市里的平涂部分换成写实画法：场所外墙补上石材纹理与污迹，圆球树换成真树。退出漫游后全部还原。
import { Matrix4, Vector3 } from 'three';
import { snowGLSL, snowUniforms } from '../../snow-cover.js';
import { BEAM_GLSL, STREET_GLSL, TURF_GLSL } from './materials.js';

// 带自发光贴图的是亮着的窗和屏，保持原样
const plain = material => material?.isMeshStandardMaterial && !material.map && !material.emissiveMap && !material.transparent && !material.userData.cityFacade
  && !material.userData.real && !material.clearcoat;

/** 场所门前的街道家具：名字在父级组上。 */
const isSite = mesh => /^site-furniture-/.test(mesh.parent?.name ?? '');

/** 给一种纯色材质加上纹理、凹凸、雨渍和街灯照明。返回还原函数。 */
function weather(material, uniforms, { wallMap, wallNormal }) {
  const { onBeforeCompile, customProgramCacheKey } = material, key = customProgramCacheKey.call(material);
  const metal = material.metalness > .45, smooth = material.roughness < .36;
  material.userData.real = true;
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uWallMap: { value: wallMap }, uWallNormal: { value: wallNormal } });
    shader.vertexShader = 'varying vec3 vRealPos;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 realPos = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        realPos = instanceMatrix * realPos;
      #endif
      vRealPos = (modelMatrix * realPos).xyz;`);
    const snowy = shader.fragmentShader.includes('uniform float uSnow'); // 有些材质自己已经声明过积雪
    if (!snowy) Object.assign(shader.uniforms, snowUniforms());
    shader.fragmentShader = `${snowy ? '' : snowGLSL} precision highp sampler2DArray; uniform sampler2DArray uWallMap, uWallNormal; varying vec3 vRealPos;
      ${STREET_GLSL} ${BEAM_GLSL} ${TURF_GLSL}
      float realNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
        vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5);
        return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 realN = normalize(cross(dFdx(vRealPos), dFdy(vRealPos))), axis = abs(realN);
        bool level = axis.y > .7, planted = diffuseColor.g > diffuseColor.r * 1.12 && diffuseColor.g > diffuseColor.b * 1.12; // 偏绿的是花坛和树池里的植被
        vec2 wallAt = level ? vRealPos.xz : vec2(axis.x > axis.z ? vRealPos.z : vRealPos.x, vRealPos.y);
        float realFar = smoothstep(60., 160., distance(vRealPos, cameraPosition));
        vec3 grain = texture(uWallMap, vec3(wallAt / ${metal ? '2.4' : '3.4'}, ${metal ? '2.' : '4.'})).rgb;
        float tone = dot(grain, vec3(.333)) / ${metal ? '.42' : '.34'};
        float streak = realNoise(vec2(wallAt.x * 1.7, wallAt.y * .16)), patches = realNoise(wallAt * .23);
        float soot = exp(-max(0., vRealPos.y - .8) * .9) * (level ? 0. : 1.);
        diffuseColor.rgb *= mix(1., clamp(tone, .45, 1.5), ${metal ? '.35' : '.85'} * (1. - .5 * realFar));
        diffuseColor.rgb *= (.74 + .36 * patches) * (1. - .26 * smoothstep(.5, .85, streak)) * (1. - .45 * soot);
        if (planted) diffuseColor.rgb = turfAt(wallAt * 1.6, distance(vRealPos, cameraPosition)) * vec3(.52, .66, .48);
        if (planted && level && uSnow > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .54, .60), uSnow * .85 * snowPatch(vRealPos.xz));
        // 场所自带的深色地坪（如钟楼的圆形广场）近看是一片黑：换成石板
        if (level && !planted && vRealPos.y < .85 && dot(diffuseColor.rgb, vec3(.333)) < .07) {
          vec2 slab = wallAt / vec2(1.6, .8); slab.x += .5 * mod(floor(slab.y), 2.); vec2 rim = (.5 - abs(fract(slab) - .5)) * vec2(1.6, .8), wide = max(fwidth(wallAt), 1e-4);
          float pixel = max(wide.x, wide.y), gap = 1. - smoothstep(.008, .016 + pixel, min(rim.x, rim.y));
          diffuseColor.rgb = vec3(.20, .175, .15) * clamp(tone, .5, 1.6) * (.8 + .4 * realNoise(floor(slab) * 7.3)) * (1. - .55 * gap * (1. - smoothstep(.05, .2, pixel)));
        }
        ${metal || smooth ? '' : `// 街景范围内的石墙画出错缝石块，远处按像素宽度淡出
        if (!level && !planted && streetIn(vRealPos.xz) > .5) {
          vec2 block = vec2(1.7, .85), cell = wallAt / block, wide = max(fwidth(wallAt), 1e-4); float row = floor(cell.y); cell.x += .5 * mod(row, 2.);
          vec2 joint = (.5 - abs(fract(cell) - .5)) * block; float pixel = max(wide.x, wide.y);
          diffuseColor.rgb *= (1. - .5 * (1. - smoothstep(.006, .016 + pixel, min(joint.x, joint.y))) * (1. - smoothstep(.05, .16, pixel))) * (.9 + .2 * realNoise(vec2(floor(cell.x), row) * 7.3));
        }`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${metal || smooth ? '' : `if (realFar < 1.) {
          vec3 relief = (texture(uWallNormal, vec3(wallAt / 3.4, 4.)).xyz * 2. - 1.) * (1. - realFar);
          vec3 side = level ? vec3(1., 0., 0.) : axis.x > axis.z ? vec3(0., 0., 1.) : vec3(1., 0., 0.), rise = level ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
          normal = normalize(normal + (viewMatrix * vec4(side * relief.x + rise * relief.y, 0.)).xyz * .75);
        }`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * beamAt(vRealPos, normalize((vec4(normal, 0.) * viewMatrix).xyz));
        // 街区内：均匀的自发光换成从街面往上衰减的灯光，高处只留一点余光
        float inStreet = streetIn(vRealPos.xz);
        if (inStreet > 0.) {
          vec3 turned = normalize((vec4(normal, 0.) * viewMatrix).xyz);
          float above = max(0., vRealPos.y - .7);
          vec3 fromStreet = max(streetAt(vRealPos.xz + turned.xz * 2.2), vec3(.30, .23, .17));
          fromStreet = mix(fromStreet, vec3(dot(fromStreet, vec3(.4, .45, .15))), .4);
          vec3 glow = fromStreet * (.75 - .3 * turned.y) * exp(-above * .075) + vec3(.95, .70, .48) * .34 * exp(-above * .055) * max(0., .75 - .35 * turned.y) + vec3(.050, .046, .056);
          // 贴墙的上照灯：每 5.2 米一盏，光束往上散开减弱
          float wall = 1. - smoothstep(.3, .7, abs(turned.y)), spread = exp(-above * .12) * smoothstep(0., 1.2, above);
          glow += vec3(1., .70, .42) * wall * spread * (.35 + 1.5 * pow(.5 + .5 * cos((axis.x > axis.z ? vRealPos.z : vRealPos.x) * 1.208), 2. + 5. * exp(-above * .25)));
          totalEmissiveRadiance = mix(totalEmissiveRadiance, totalEmissiveRadiance * .22 * (.6 + .5 * tone) + diffuseColor.rgb * glow, inStreet);
        }`);
  };
  material.customProgramCacheKey = () => key + '-real-6' + (metal ? 'm' : '') + (smooth ? 's' : '');
  material.needsUpdate = true;
  return () => {
    Object.assign(material, { onBeforeCompile, customProgramCacheKey });
    delete material.userData.real;
    material.needsUpdate = true;
  };
}

/** 场所门前的铺地：原来是平涂大板，改成带石纹、接缝、水渍和掠射反光的石板。 */
function pave(material, uniforms, { wallMap }) {
  const { fragmentShader } = material, extra = { ...snowUniforms(), uWallMap: { value: wallMap }, ...Object.fromEntries(Object.entries(uniforms).filter(([name]) => /Beam|Floor|StreetWet/.test(name))) };
  const added = Object.keys(extra).filter(name => !material.uniforms[name]);
  for (const name of added) material.uniforms[name] = extra[name];
  material.userData.real = true;
  material.fragmentShader = ('precision highp sampler2DArray; uniform sampler2DArray uWallMap; uniform float uStreetWet;\n' + BEAM_GLSL + TURF_GLSL + snowGLSL + fragmentShader)
    .replace('vec2 tile = vTile / vFinish.xy;', 'vec2 tile = vTile / vFinish.xy * (vFinish.z < 0. ? 1. : 2.);')
    .replace('vec2 aa = fwidth(vTile / vFinish.xy);', 'vec2 aa = fwidth(vTile / vFinish.xy * 2.);')
    .replace('gl_FragColor = vec4((tint', `if (vFinish.z >= 0.) {
        vec3 stone = texture(uWallMap, vec3(vWorld.xz / 2.7 + floor(tile) * .37, 2.)).rgb;
        vec2 spot = vWorld.xz * .21; float pool = .5 + .5 * sin(spot.x + 1.7 * sin(spot.y * 1.3)) * cos(spot.y * 1.1 + sin(spot.x * .7));
        float damp = smoothstep(.45, .8, pool) * (.15 + .85 * uStreetWet);
        vec3 albedo = stone * mix(vec3(.62, .60, .58), vTint * 3.4, .35) * (.86 + grain * .38) * (1. - .62 * joint * detail) * (1. - .42 * damp);
        // 以灯脚下的光斑为主，只留很淡的环境暖光，广场才有明暗
        vec3 lamp = lampAt(vWorld.xz) * 2.1 + vec3(.21, .165, .13);
        lamp = lamp * (1. - .7 * floorShade(vWorld.xz)) + beamAt(vWorld, vec3(0., 1., 0.)) * .8;
        vec3 eyeTo = normalize(cameraPosition - vWorld);
        float graze = pow(1. - clamp(eyeTo.y, 0., 1.), 5.);
        vec3 color = albedo * (lamp * 1.5 + vec3(.060, .055, .066)) + (lamp * .30 + vec3(.020, .018, .026)) * graze * (.25 + .9 * damp);
        if (uSnow > 0.) color = mix(color, snowTint(lamp * .8), uSnow * .9 * snowPatch(vWorld.xz));
        gl_FragColor = vec4(color * vFog, 1.);
      } else {
        // 草坪：真草色，受街灯照亮，掠射角略亮
        vec3 lamp = lampAt(vWorld.xz) * 2.1 + vec3(.20, .165, .135), eyeTo = cameraPosition - vWorld; float far = length(eyeTo);
        lamp = lamp * (1. - .7 * floorShade(vWorld.xz)) + beamAt(vWorld, vec3(0., 1., 0.)) * .8;
        vec3 color = turfAt(vWorld.xz, far) * (lamp * 1.7 + vec3(.05, .055, .075)) * (1. + .5 * pow(1. - clamp(eyeTo.y / far, 0., 1.), 4.));
        if (uSnow > 0.) color = mix(color, snowTint(lamp * .8), uSnow * .9 * snowPatch(vWorld.xz));
        gl_FragColor = vec4(color * vFog, 1.);
      }
      if (false) gl_FragColor = vec4((tint`);
  material.needsUpdate = true;
  return () => {
    for (const name of added) delete material.uniforms[name];
    delete material.userData.real;
    material.fragmentShader = fragmentShader;
    material.needsUpdate = true;
  };
}

/** 夜市广场：漫游时接上车灯和人、车的地面影子。返回还原函数。 */
function lightMarket(material, uniforms) {
  const { onBeforeCompile, customProgramCacheKey } = material, added = Object.fromEntries(Object.entries(uniforms).filter(([name]) => /Beam|Floor/.test(name)));
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, added);
    shader.fragmentShader = BEAM_GLSL + shader.fragmentShader.replace('diffuseColor.rgb = base * (lit', 'lit = lit * (1. - .6 * floorShade(vFloorAt.xz)) + beamAt(vFloorAt, vec3(0., 1., 0.)) * 1.3;\n      diffuseColor.rgb = base * (lit');
  };
  material.customProgramCacheKey = () => 'market-floor-roam-1';
  material.needsUpdate = true;
  return () => { Object.assign(material, { onBeforeCompile, customProgramCacheKey }); material.needsUpdate = true; };
}

/** 城区以外的路边铺地：浅黄石板换成砖石贴图，方块草地换成细草。返回还原函数。 */
export function repave(material, { paveMap }) {
  const { onBeforeCompile, customProgramCacheKey } = material;
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    shader.uniforms.uPave = { value: paveMap };
    shader.fragmentShader = 'uniform sampler2D uPave;\n' + TURF_GLSL + shader.fragmentShader
      .replace('diffuseColor.rgb *= (.42+variation*.095) * (1.-seam*.26);', `vec3 brick = texture2D(uPave, p / 2.4).rgb;
        diffuseColor.rgb = mix(stone < 1. ? turfAt(p, distance(cameraPosition, vec3(p.x, .7, p.y))) : vec3(0.), mix(vec3(dot(brick, vec3(.333))), brick, .35) * 1.1, stone);`)
      .replace('diffuseColor.rgb += lampAt(p) * (.42-seam*.075);', 'diffuseColor.rgb *= vec3(.42, .33, .26) + lampAt(p) * 1.6;');
  };
  material.customProgramCacheKey = () => 'street-repave-2';
  material.needsUpdate = true;
  return () => { Object.assign(material, { onBeforeCompile, customProgramCacheKey }); material.needsUpdate = true; };
}

/** 城市底层地面近乎全黑，车旁露出时像空洞：近处补一层暗草地。返回还原函数。 */
export function turf(material) {
  const { fragmentShader } = material;
  material.fragmentShader = TURF_GLSL + fragmentShader.replace('if (dist < 290.) {', `if (dist < 290.) {
          col += turfAt(vW.xz, dist) * (vec3(.30, .24, .19) + streetLamp * 1.5) * (1. - smoothstep(120., 290., dist));`);
  material.needsUpdate = true;
  return () => { material.fragmentShader = fragmentShader; material.needsUpdate = true; };
}

/** 压暗一种自发光的纯色材质。返回还原函数。 */
function dim(material, amount) {
  const before = material.color.clone();
  material.color.multiplyScalar(amount);
  return () => { material.color.copy(before); };
}

/** 管理场所外墙。近景细节随距离装卸，scan 可反复调用。 */
export function createSurfaces({ scene, uniforms, maps, skip }) {
  const done = new Map(), size = new Vector3();
  return {
    scan() {
      scene.traverse(mesh => {
        const { material } = mesh;
        if (!mesh.isMesh || done.has(material)) return;
        if (mesh.name === 'roam-street-paving') { done.set(material, repave(material, maps)); return; }
        if (mesh.name === 'roam-street-props') { done.set(material, dim(material, .3)); return; }
        if (material.isShaderMaterial && material.uniforms.uT && material.fragmentShader.includes('portInset')) { done.set(material, turf(material)); return; }
        if (mesh.name === 'market-floor') { done.set(material, lightMarket(material, uniforms)); return; }
        if (/^site-paving-/.test(mesh.name)) { done.set(material, pave(material, uniforms, maps)); return; }
        if (!plain(material) || skip(mesh)) return;
        const { geometry } = mesh;
        if (!mesh.isInstancedMesh) {
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          if (geometry.boundingBox.getSize(size).length() > 420) return; // 山体、地面等大片背景
        } else if (!isSite(mesh)) return;
        done.set(mesh.material, weather(mesh.material, uniforms, maps));
      });
    },
    count: () => done.size,
    dispose() { for (const undo of done.values()) undo(); done.clear(); },
  };
}

const NEAR = 170, CAPACITY = 90, MOVE = 9;

/**
 * 圆球树：找出城市里的树冠实例，把镜头周围的换成真树。
 * @param {(x: number, z: number) => boolean} kept 这个位置的树是否保留，其余由街景行道树代替
 * @param {boolean} always 不保留的树是否由这里收起；否则由树冠着色器按范围隐去
 * @param {(count: number) => import('three').InstancedMesh[][]} build 建立两种真树，各含树干与树叶
 */
export function createGrove({ scene, kept, always = false, build }) {
  const trees = [], seen = new Set(), models = build(CAPACITY), matrix = new Matrix4(), zero = new Matrix4().makeScale(0, 0, 0);
  let atX = Infinity, atZ = Infinity;
  function scan() {
    scene.traverse(mesh => {
      if (!mesh.isInstancedMesh || seen.has(mesh)) return;
      const kind = mesh.geometry.type === 'IcosahedronGeometry' && mesh.material.flatShading ? 'grove' : isSite(mesh) && mesh.geometry.type === 'SphereGeometry' ? 'site' : null;
      if (!kind) return;
      seen.add(mesh);
      mesh.updateWorldMatrix(true, false);
      const { array } = mesh.instanceMatrix, { elements: m } = mesh.matrixWorld;
      for (let i = 0; i < mesh.count; i++) {
        const k = i * 16, tall = array[k + 5] || Math.hypot(array[k + 4], array[k + 5], array[k + 6]);
        const lx = array[k + 12], ly = array[k + 13], lz = array[k + 14];
        const x = m[0] * lx + m[8] * lz + m[12], y = ly + m[13], z = m[2] * lx + m[10] * lz + m[14];
        const tree = { mesh, i, x, z, saved: new Matrix4().fromArray(array, k), hidden: false, yaw: (x * 12.9 + z * 7.3) % 6.283, model: Math.abs(Math.round(x * 3 + z)) % 2 };
        if (kind === 'grove') { tree.y = y; tree.size = Math.min(9, Math.max(3.4, tall * 2.5)); tree.covered = y < 1.5 && !kept(x, z); }
        else { tree.y = y - tall * .92; tree.size = Math.min(9, tall * 1.45); tree.extra = trees.some(other => other.mesh === mesh && !other.extra && Math.hypot(other.x - x, other.z - z) < 1.6); }
        trees.push(tree);
      }
      atX = Infinity;
    });
    for (let i = trees.length - 1; i >= 0; i--) if (!trees[i].mesh.parent) { seen.delete(trees[i].mesh); trees.splice(i, 1); }
  }
  const hide = (tree, hidden) => {
    if (tree.hidden === hidden) return;
    tree.hidden = hidden;
    tree.mesh.setMatrixAt(tree.i, hidden ? zero.setPosition(tree.saved.elements[12], tree.saved.elements[13], tree.saved.elements[14]) : tree.saved);
    tree.mesh.instanceMatrix.needsUpdate = true;
  };
  function update({ x, y, z }) {
    if ((x - atX) ** 2 + (z - atZ) ** 2 < MOVE * MOVE) return;
    atX = x; atZ = z;
    for (const parts of models) for (const mesh of parts) mesh.count = 0;
    const near = y > 160 ? [] : trees.filter(tree => !tree.covered && (tree.far = (tree.x - x) ** 2 + (tree.z - z) ** 2) < NEAR * NEAR).sort((a, b) => a.far - b.far);
    const chosen = new Set();
    for (const tree of near) {
      const parts = models[tree.model], slot = parts[0].count;
      if (tree.extra) { chosen.add(tree); continue; }
      if (slot >= CAPACITY) continue;
      matrix.makeRotationY(tree.yaw).scale(new Vector3(tree.size, tree.size, tree.size)).setPosition(tree.x, tree.y, tree.z);
      for (const mesh of parts) { mesh.setMatrixAt(slot, matrix); mesh.count = slot + 1; }
      chosen.add(tree);
    }
    for (const tree of trees) hide(tree, chosen.has(tree) || (always && Boolean(tree.covered)));
    for (const parts of models) for (const mesh of parts) { mesh.instanceMatrix.needsUpdate = true; mesh.boundingSphere.center.set(x, 0, z); mesh.boundingSphere.radius = NEAR; }
  }
  return {
    meshes: models.flat(), scan, update,
    dispose() { for (const tree of trees) if (tree.mesh.parent) hide(tree, false); trees.length = 0; seen.clear(); },
  };
}
