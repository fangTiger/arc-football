// 室内表面：给平涂的标准材质补上木、灰泥、漆面、布、皮、混凝土纹理和凹凸，原有配色不变。
import { glaze, isGlass } from './windows.js';

export const LAYERS = ['wood', 'plaster', 'paint', 'linen', 'leather', 'concrete'];
export const KIND = { wood: 0, plaster: 1, paint: 2, linen: 3, leather: 4, concrete: 5, stone: 6, metal: 7 };

const lit = ({ emissive, emissiveIntensity }) => emissive && emissiveIntensity * Math.max(emissive.r, emissive.g, emissive.b) > .12;
/** 可以补纹理的材质：受光、不透明、不自发光。 */
export const plain = material => material?.isMeshStandardMaterial && !material.transparent && !material.emissiveMap && !material.normalMap
  && !material.userData.real && !lit(material) && !material.transmission;

const hsl = {};
/** 按颜色和质感归类。返回 -1 表示颜色由实例决定，留到着色器里判断。 */
export function kindOf({ color, metalness, roughness, vertexColors }, tinted) {
  if (metalness > .4) return KIND.metal;
  color.getHSL(hsl);
  if (tinted || vertexColors) return -1;
  const { h, s, l } = hsl, warm = h > .015 && h < .13;
  if (warm && s > .2 && l > .02 && l < .3) return KIND.wood;
  if (l > .3 && s < .5 && roughness < .72) return KIND.stone;
  return roughness > .82 ? KIND.plaster : KIND.paint;
}

const HEAD = `precision highp sampler2DArray; uniform sampler2DArray uRoom; uniform float uKind; uniform float uWash; varying vec3 vRoomAt, vRoomN, vRoomUnit, vRoomSize;
  float roomNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
  // 由屏幕导数求切线，把贴图凹凸转到视图空间
  vec3 roomBump(vec3 n, vec3 at, vec2 uv, vec2 relief) {
    vec3 q0 = dFdx(at), q1 = dFdy(at), a = cross(q1, n), b = cross(n, q0); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 t = a * s0.x + b * s1.x, k = a * s0.y + b * s1.y; float d = max(dot(t, t), dot(k, k));
    // 个别像素块的导数退化，直接用原法线，否则会算出坏值
    if (!(d > 1e-16)) return n;
    vec3 bent = n + (t * relief.x + k * relief.y) / sqrt(d); float size = length(bent);
    return size > .01 && size < 100. ? bent / size : n; }
`;
const COLOR = `#include <color_fragment>
  vec3 roomAxis = abs(vRoomN); bool roomFlat = roomAxis.y > max(roomAxis.x, roomAxis.z);
  vec2 roomUv = roomFlat ? vRoomAt.xz : roomAxis.x > roomAxis.z ? vRoomAt.zy : vRoomAt.xy;
  float roomKind = uKind;
  if (roomKind < 0.) {
    vec3 c = diffuseColor.rgb; float top = max(c.r, max(c.g, c.b)), sat = (top - min(c.r, min(c.g, c.b))) / max(top, .001);
    roomKind = c.r > c.g && c.g > c.b && sat > .45 && c.g > c.r * .22 && top < .35 ? 0. : 2.;
  }
  float roomGloss = 0.; vec2 roomRelief = vec2(0.);
  if (roomKind < 5.5) {
    vec2 at = roomKind < .5 ? roomUv / 1.6 : roomKind < 1.5 ? roomUv / 2.6 : roomKind < 2.5 ? roomUv / 2. : roomKind < 3.5 ? roomUv / .8 : roomKind < 4.5 ? roomUv / .9 : roomUv / 3.2;
    vec3 skin = texture(uRoom, vec3(at, roomKind)).rgb;
    float tone = skin.b * 2.;
    diffuseColor.rgb *= clamp(1. + (tone - 1.) * (roomKind < .5 ? 2.2 : 1.6), .35, 1.7);
    roomRelief = (skin.rg * 2. - 1.) * (roomKind < .5 ? 1.6 : roomKind < 2.5 ? 1.1 : .8);
    roomGloss = (tone - 1.) * .35;
  } else if (roomKind < 6.5) {
    // 石材：扭曲的细纹，深色石纹偏亮，浅色石纹偏暗
    vec2 p = roomUv * .55; vec2 bend = vec2(roomNoise(p * 1.3), roomNoise(p * 1.3 + 7.)) * 1.7;
    float vein = pow(max(0., 1. - abs(sin((p.x + p.y * .6 + bend.x) * 3.1 + bend.y * 2.))), 22.) + .5 * pow(max(0., 1. - abs(sin((p.x * .7 - p.y + bend.y) * 5.3))), 30.);
    float light = dot(diffuseColor.rgb, vec3(.333));
    diffuseColor.rgb = mix(diffuseColor.rgb, light > .12 ? diffuseColor.rgb * vec3(.5, .47, .44) : diffuseColor.rgb * 2.4 + .02, clamp(vein, 0., 1.) * .5);
    diffuseColor.rgb *= .88 + .24 * roomNoise(p * 3.);
  } else {
    // 金属：顺一个方向的拉丝
    float brush = roomNoise(vec2(roomUv.x * 3., roomUv.y * 160.)) - .5;
    diffuseColor.rgb *= 1. + brush * .1; roomGloss = brush * .14;
  }
  // 整面墙：分成护墙板，线脚一侧受光一侧背光；顶部有一排洗墙灯
  vec3 roomWash = vec3(0.);
  if (!roomFlat && uWash > 0.) {
    vec2 face = roomAxis.x > roomAxis.z ? vRoomSize.zy : vRoomSize.xy, on = (roomAxis.x > roomAxis.z ? vRoomUnit.zy : vRoomUnit.xy) + .5;
    if (face.x > 5.5 && face.y > 2.4 && max(abs(vRoomUnit.x), max(abs(vRoomUnit.y), abs(vRoomUnit.z))) < .502) {
      vec2 grid = max(vec2(1.), floor(face / vec2(1.7, 2.7) + .5)), cell = face / grid, at = fract(on * grid) * cell;
      vec2 gap = min(at, cell - at) - .17; float edge = min(gap.x, gap.y), soft = max(fwidth(on.x * face.x), fwidth(on.y * face.y));
      float band = smoothstep(-.035 - soft, -.035, edge) * (1. - smoothstep(.035, .035 + soft, edge));
      vec2 side = gap.x < gap.y ? vec2(at.x < cell.x * .5 ? 1. : -1., 0.) : vec2(0., at.y < cell.y * .5 ? 1. : -1.);
      float slope = edge > 0. ? 1. : -1.;
      diffuseColor.rgb *= 1. + band * slope * dot(side, vec2(-.25, .62)) * .8;
      diffuseColor.rgb *= 1. - .22 * smoothstep(.035, .05, edge) * (1. - smoothstep(.05, .22, edge));
      // 灯在墙顶，每两格一盏，光锥向下散开
      float drop = (1. - on.y) * face.y, lampAt = (fract(on.x * grid.x * .5) - .5) * 2. * cell.x, wide = .35 + drop * .42;
      roomWash = uWash * vec3(1., .74, .46) * exp(-lampAt * lampAt / (wide * wide)) * exp(-drop * .42) * smoothstep(0., .25, drop) / (.6 + wide);
    }
  }
  // 大面积上缓慢的深浅变化，去掉均匀平涂感
  diffuseColor.rgb *= .9 + .2 * roomNoise(roomUv * .45 + 3.);
`;

/** 改写一种材质，返回还原函数。 */
export function texture(material, surfaces, kind, glow = 1, wash = 0) {
  const { onBeforeCompile, customProgramCacheKey, roughness, emissiveIntensity } = material, key = customProgramCacheKey.call(material);
  material.userData.real = true;
  // 原画面靠均匀自发光提亮墙面，会抹平明暗，改由灯光照亮
  material.emissiveIntensity = emissiveIntensity * glow;
  if (kind === KIND.wood) material.roughness = Math.min(roughness, .52);
  if (kind === KIND.stone) material.roughness = Math.min(roughness, .3);
  if (kind === KIND.paint) material.roughness = Math.min(roughness, .62);
  if (kind === KIND.metal) material.roughness = Math.min(roughness, .42);
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, { uRoom: surfaces, uKind: { value: kind }, uWash: { value: wash } });
    shader.vertexShader = 'varying vec3 vRoomAt, vRoomN, vRoomUnit, vRoomSize;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      // 用物体自身坐标乘上缩放：门和机器转动时纹理跟着走，密度仍按米计
      mat4 roomPlace = modelMatrix;
      #ifdef USE_INSTANCING
        roomPlace = modelMatrix * instanceMatrix;
      #endif
      vec3 roomSize = vec3(length(roomPlace[0].xyz), length(roomPlace[1].xyz), length(roomPlace[2].xyz));
      vRoomAt = transformed * roomSize + roomSize.yzx * 1.37; vRoomN = normal / max(roomSize, 1e-4); vRoomUnit = position; vRoomSize = roomSize;`);
    shader.fragmentShader = HEAD + shader.fragmentShader
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor - roomGloss, .05, 1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * roomWash;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (roomRelief != vec2(0.)) normal = roomBump(normal, -vViewPosition, roomUv, roomRelief * (1. - smoothstep(12., 40., vViewPosition.z)));`);
  };
  material.customProgramCacheKey = () => key + 'venue-surface-2';
  material.needsUpdate = true;
  return () => {
    Object.assign(material, { onBeforeCompile, customProgramCacheKey, roughness, emissiveIntensity });
    delete material.userData.real;
    material.needsUpdate = true;
  };
}

/** 给场景里所有合适的材质补纹理。scan 可反复调用，后来加入的物件也会处理。 */
export function createSurfaces(root, surfaces, { pick = () => undefined, glow = .4, wash = 7 } = {}) {
  const done = new Map();
  return {
    scan() {
      root.traverse(mesh => {
        if (!mesh.isMesh) return;
        for (const material of [mesh.material].flat()) {
          if (done.has(material)) continue;
          if (isGlass(material)) { done.set(material, glaze(material)); continue; }
          if (!plain(material) || material.map) continue;
          const kind = pick(material, mesh) ?? kindOf(material, Boolean(mesh.instanceColor));
          if (kind !== null) done.set(material, texture(material, surfaces, kind, glow, wash));
        }
      });
    },
    count: () => done.size,
    dispose() { for (const undo of done.values()) undo(); done.clear(); },
  };
}
