// 街景材质：一套标准材质覆盖墙面、框料、灯具和车漆，靠顶点上的材质编号取色；另有人行道、店内和玻璃。
import { Color, MeshBasicMaterial, MeshStandardMaterial, Vector4 } from 'three';
import { FACADE_U } from '../../facade.js';
import { snowGLSL, snowUniforms } from '../../snow-cover.js';
import { SHOPS } from './placement.js';
import { FADE, NEAR } from './tiles.js';

// 名称对应零件库的材质名：[颜色, 粗糙度, 金属度, 自发光倍数]
const PALETTE = {
  wall: ['#ffffff', .86, 0, 0], trim: ['#8e887e', .8, 0, 0], stone: ['#5b5853', .55, 0, 0], metal: ['#3a3d42', .38, .8, 0],
  frame: ['#26282b', .42, .6, 0], panel: ['#15161a', .5, .2, 0], shutter: ['#6d7074', .5, .5, 0], glass: ['#05070a', .07, 0, 0],
  awning_r: ['#a3262b', .85, 0, 0], awning_g: ['#1f5c46', .85, 0, 0], awning_w: ['#d9d2c3', .85, 0, 0],
  bark: ['#4a3d30', .95, 0, 0], lampmetal: ['#24272a', .45, .6, 0], lamp: ['#ffd3a0', .5, 0, 7],
  neon_pink: ['#ff2f7d', .5, 0, 2.6], neon_cyan: ['#25d8ff', .5, 0, 2.2], neon_gold: ['#ffae3a', .5, 0, 2.2], neon_red: ['#ff2b22', .5, 0, 2.8],
  neon_green: ['#35ff9a', .5, 0, 1.9], neon_white: ['#ffeeda', .5, 0, 1.7], neon_violet: ['#8f4dff', .5, 0, 3], tail: ['#ff1206', .5, 0, 1.1],
  car_paint: ['#ffffff', .28, .35, 0], car_glass: ['#04060a', .05, 0, 0], car_dark: ['#0b0c0e', .7, 0, 0], car_metal: ['#8b9096', .3, .9, 0],
};
const NAMES = Object.keys(PALETTE);
/** 车辆模型的原始材质名归并到上表。 */
const CAR = { car_main_paint: 'car_paint', Rims: 'car_metal', chrome: 'car_metal', non_lustrous_metal: 'car_metal', mirror: 'car_glass' };
export function materialId(name) {
  const known = PALETTE[name] ? name : CAR[name] ?? (/glass|head|indicator|light/i.test(name) ? 'car_glass' : 'car_dark');
  return NAMES.indexOf(known);
}
const id = name => NAMES.indexOf(name) + '';

export function streetUniforms({ ground, light, kerb }) {
  const [x, z, size] = ground.rect;
  return { uStreetLight: { value: light }, uStreetKerb: { value: kerb }, uStreetRect: { value: new Vector4(x, z, 1 / size, ground.scale) },
    uStreetWet: { value: 0 }, uStreetOcc: FACADE_U.uOcc };
}

/** 街面光照取样。贴图按俯视排列，第一行对应 z 最小处。 */
/** 近景与远景的交接：按到镜头的距离抖动取舍，近处为 0，远处为 1。两边用同一张噪声，正好互补。 */
export const FADE_GLSL = `
  float streetFade(vec3 p) { return smoothstep(${(NEAR - FADE).toFixed(1)}, ${(NEAR - 2).toFixed(1)}, distance(p, cameraPosition)); }
  float streetDither() { return .004 + .992 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
`;

export const STREET_GLSL = `
  uniform sampler2D uStreetLight, uStreetKerb; uniform vec4 uStreetRect; uniform float uStreetWet;
  vec2 streetUV(vec2 p) { return (p - uStreetRect.xy) * uStreetRect.z; }
  // 街景是圆形范围，边缘 25 米内渐变
  float streetIn(vec2 p) { float edge = .5 - distance(streetUV(p), vec2(.5)); return smoothstep(0., 25., edge / uStreetRect.z); }
  // 城区灯色与总览一致：金融区偏冷白，市集区偏品红，其余保持琥珀
  vec3 zoneHue(vec2 p) {
    vec2 a = (p - vec2(-900., -250.)) / 620., b = (p - vec2(1010., 260.)) / 520.;
    float block = .55 + .45 * sin(p.x * .031 + 1.3 * sin(p.y * .023));
    return mix(mix(vec3(1.), vec3(.74, .98, 1.55), .8 * exp(-dot(a, a)) * block), vec3(1.10, .80, 1.42), .75 * exp(-dot(b, b)) * block);
  }
  // 街景范围外没有烘焙数据，用一档平均街灯亮度
  vec3 streetAt(vec2 p) { return zoneHue(p) * mix(vec3(.34, .25, .18), texture2D(uStreetLight, streetUV(p)).rgb * uStreetRect.w, streetIn(p)); }
  vec3 streetKerb(vec2 p) { return (texture2D(uStreetKerb, streetUV(p)).rgb - .5) * 16.; }
`;

/** 草地：大片疏密、成簇的深浅和细草叶三层叠加，按像素宽度淡出。返回反照率；far 为到镜头的距离。 */
export const TURF_GLSL = `
  float turfHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float turfNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
    return mix(mix(turfHash(i), turfHash(i + vec2(1., 0.)), f.x), mix(turfHash(i + vec2(0., 1.)), turfHash(i + 1.), f.x), f.y); }
  vec3 turfAt(vec2 p, float far) {
    float broad = turfNoise(p * .16), clump = turfNoise(p * 1.7 + broad * 3.), tuft = turfNoise(p * 7.3), near = 1. - smoothstep(10., 34., far), mid = 1. - smoothstep(35., 110., far);
    // 草叶朝向随簇变化，拉成短短的细条
    float turn = 6.28 * turfNoise(p * .9 + 7.); vec2 lean = vec2(cos(turn), sin(turn)), along = vec2(dot(p, lean), dot(p, vec2(-lean.y, lean.x)));
    float blade = turfNoise(along * vec2(9., 46.)) * .6 + turfNoise(along.yx * vec2(38., 8.) + 3.) * .4;
    vec3 base = mix(vec3(.050, .066, .026), vec3(.105, .112, .046), smoothstep(.25, .8, broad * .6 + clump * .4));
    base = mix(base, vec3(.135, .115, .065), .55 * smoothstep(.66, .9, turfNoise(p * .37 + 19.)));
    base *= 1. + (clump - .5) * .45 * mid + (tuft - .5) * .8 * mix(mid * .4, 1., near);
    return base * mix(1., .42 + 1.25 * blade, near);
  }
`;

/** 座驾大灯的照明，以及路灯下人和车的地面影子。影子图由 beams.js 每帧更新。只用于片元着色器。 */
export const BEAM_GLSL = `
  uniform highp sampler2DShadow uBeamDepth; uniform sampler2D uFloorMap; uniform mat4 uBeamMatrix, uBeamCast; uniform vec4 uBeamAt, uFloorRect;
  vec3 beamAt(vec3 p, vec3 n) {
    vec3 to = uBeamAt.xyz - p; float far = length(to);
    if (uBeamAt.w < .01 || far > 60.) return vec3(0.);
    vec4 c = uBeamMatrix * vec4(p + n * (.03 + .004 * far), 1.);
    vec3 q = c.xyz / c.w;
    if (c.w < .3 || max(abs(q.x), abs(q.y)) > 1.) return vec3(0.);
    // 近光灯形：两只灯各一个光斑，近处分开、远处合拢；上缘截光，只漏少量光到高处
    float across = q.x * c.w, rise = q.y * .274 - .026, spread = .46 * c.w + .3;
    vec2 lobe = (vec2(across) + vec2(-.68, .68)) / spread;
    float shape = (exp(-lobe.x * lobe.x * 1.6) + exp(-lobe.y * lobe.y * 1.6)) * .6;
    shape *= mix(.2, 1., 1. - smoothstep(-.012, .035, rise)) * exp(-pow(max(0., -rise - .05), 2.) * 9.) * smoothstep(1., .86, abs(q.x)) * smoothstep(1., .7, q.y);
    if (shape < .004) return vec3(0.);
    // 影子图隔帧更新，用它生成时的位置取样
    vec4 cast0 = uBeamCast * vec4(p + n * (.03 + .004 * far), 1.); vec3 at = cast0.xyz / cast0.w * .5 + .5; vec2 r = vec2(.9 / 1024., .9 / 384.);
    float lit = .25 * (texture(uBeamDepth, at + vec3(r.x, r.y * .4, 0.)) + texture(uBeamDepth, at + vec3(-r.x * .4, r.y, 0.)) + texture(uBeamDepth, at + vec3(-r.x, -r.y * .4, 0.)) + texture(uBeamDepth, at + vec3(r.x * .4, -r.y, 0.)));
    float facing = dot(n, to / far);
    return vec3(1., .94, .84) * (uBeamAt.w * 11. * lit * shape * (max(facing, 0.) * .72 + .28 * smoothstep(-.02, .06, facing)) * smoothstep(60., 40., far) / (1. + far * far * .009));
  }
  float floorShade(vec2 p) {
    vec2 u = (p - uFloorRect.xy) * uFloorRect.z, e = min(u, 1. - u);
    if (uFloorRect.w < .01 || min(e.x, e.y) < 0.) return 0.;
    float r = 1.3 / 1024.;
    float dark = .28 * texture2D(uFloorMap, u).r + .18 * (texture2D(uFloorMap, u + vec2(r, r * .4)).r + texture2D(uFloorMap, u + vec2(-r * .4, r)).r + texture2D(uFloorMap, u - vec2(r, r * .4)).r + texture2D(uFloorMap, u - vec2(-r * .4, r)).r);
    return dark * uFloorRect.w * smoothstep(0., .06, min(e.x, e.y));
  }
`;

/** 插入湿路面着色器的片段：路缘范围、街面光照和拉长的倒影。 */
export const ROAD_GLSL = {
  head: STREET_GLSL + BEAM_GLSL + 'uniform vec3 uStreetHaze;\n',
  // 路面原本遇雾只变暗，暖雾里远处的路会成黑带：灯光衰减得慢一些，并染上雾色
  fog: 'gl_FragColor = vec4(c * pow(vD, .7) + uStreetHaze * vec3(1.3, 1.01, .74) * (1. - vD), 1.);',
  mask: 'if (deck < .5 && decal < .5 && streetIn(vW.xz) > .5) { float off = streetKerb(vW.xz).x; surface = max(surface, 1. - smoothstep(.25, .4, off));' +
    // 旧路面的路肩伸进场所用地时会盖住门前铺地，路缘以外不画
    ' if (off > .55 && streetIn(vW.xz) > .95) discard; }\n' +
    // 城区以外的旧步道是平涂浅黄石板：压暗去黄，叠上颗粒和深浅不一的旧痕
    'if (deck < .5 && decal < .5 && surface < .98) { vec2 at = vW.xz; float grain = texture2D(uR4Asphalt, at / 2.6).g, worn = .5 + .5 * sin(at.x * .37 + sin(at.y * .29) * 2.);' +
    ' c = mix(c, mix(vec3(dot(c, vec3(.33))), c, .45) * (.26 + 1.5 * grain) * (.8 + .25 * worn), (1. - surface) * (1. - streetIn(at))); }\n',
  light: `
      // 街景范围内改用烘焙的街面光照，路缘处积水更深。
      float inside = streetIn(p);
      if (inside > 0.) {
        vec3 street = max(streetAt(p), vec3(.30, .23, .165)) * (1. - .7 * floorShade(p)); // 没有路灯的大路口留一点城市余光
        paved = mix(paved, albedo * (vec3(.035, .037, .05) + .60 * mix(vec3(dot(street, vec3(.33))), street, .8)), inside);
        // 晴天只在路缘和低洼处留少量积水，下雨时整条路都湿
        float puddle = max(smoothstep(.62, .95, wet) * .75, smoothstep(-.9, -.15, streetKerb(p).x) * .8);
        wet = mix(wet, mix(.12 + .68 * puddle, max(.35 + .6 * wet, puddle), uStreetWet), inside);
      }
      paved += (albedo * 1.9 + .03) * beamAt(worldPoint, vec3(0., 1., 0.));`,
  mirror: `
            // 粗糙路面把倒影沿纵向拉长：五次抖动取样，越远越散。
            vec3 mirror = vec3(0.);
            float smear = mix((.05 + .13 * roughness) * (1. - wet * .6) * smoothstep(-8., 24., range), (.012 + .09 * roughness * (1. - wet * .5)) * smoothstep(1., 30., range), uStreetWet);
            float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5;
            // 横向也略微散开，否则招牌边框会被拉成一道道硬细线
            float spread = (fract(sin(dot(gl_FragCoord.xy, vec2(39.35, 11.14))) * 24634.63) - .5) * smear * .3;
            for (int i = -2; i <= 2; i++) mirror += min(texture2D(uRoamMirror, uv + vec2(spread * (float(i) * .8 + (i == 0 ? .5 : 0.)), (float(i) + jitter) * smear)).rgb, vec3(4.)) * (i == 0 ? .3 : abs(i) == 1 ? .22 : .13);
            mirror *= mix(1., mix(.30 + .55 * wet, 1.45, uStreetWet), streetIn(worldPoint.xz));`,
};

/**
 * 环境反射只留给需要的像素：砖墙、石材这类粗糙面改用固定的环境亮度，省去多次环境图取样。
 * @param {string} shiny 判断当前像素是否需要反射的表达式
 */
const cheapAmbient = (shiny, mirror = 1) => `
  #if defined(USE_ENVMAP) && defined(RE_IndirectDiffuse)
    if (${shiny}) {
      iblIrradiance += getIBLIrradiance(geometryNormal);
      radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness)${mirror < 1 ? ` * vec3(1., .82, .62) * ${mirror}` : ''};
    } else iblIrradiance += vec3(.105, .082, .066);
  #endif`;

const worldVertex = `
  mat4 streetMatrix = modelMatrix;
  #ifdef USE_INSTANCING
    streetMatrix = streetMatrix * instanceMatrix;
  #endif
  vStreetPos = (streetMatrix * vec4(transformed, 1.)).xyz;
`;

/** 给普通标准材质补上街面反光，用于树叶和街边道具。 */
export function bounceLight(material, uniforms, gain = .5) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vStreetPos;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + worldVertex);
    shader.fragmentShader = 'varying vec3 vStreetPos;\n' + STREET_GLSL + BEAM_GLSL + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 turned = normalize((vec4(normal, 0.) * viewMatrix).xyz), around = streetAt(vStreetPos.xz);
      around = mix(around, vec3(dot(around, vec3(.4, .45, .15))), .3) * (.62 + .3 * turned.y + .22 * dot(turned.xz, vec2(.6, .8)));
      totalEmissiveRadiance += diffuseColor.rgb * ((around * ${gain.toFixed(2)} + .02) * exp(-max(0., vStreetPos.y - 1.) * .12) + beamAt(vStreetPos, turned));`);
  };
  material.customProgramCacheKey = () => 'street-bounce-4-' + gain;
  return material;
}

/** 树叶：叶片朝向杂乱，不按法线算明暗，改由路灯从旁照亮、透光，树冠内侧和背灯一侧更暗。 */
export function leafLight(material, uniforms) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vStreetPos, vLeafAt;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + worldVertex + `
      vLeafAt = position;`);
    shader.fragmentShader = 'varying vec3 vStreetPos, vLeafAt;\n' + STREET_GLSL + BEAM_GLSL + TURF_GLSL + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 around = streetAt(vStreetPos.xz);
      // 朝灯的一侧：街灯图往哪边更亮，那边的叶子就更亮
      float level = dot(around, vec3(.333)), wider = .5 * (dot(streetAt(vStreetPos.xz + vec2(2.6, 0.)), vec3(.333)) + dot(streetAt(vStreetPos.xz + vec2(0., 2.6)), vec3(.333)));
      float sprig = turfNoise(vStreetPos.xz * 2.6 + vStreetPos.y * 1.9), leafy = turfHash(floor(vStreetPos.xz * 9.) + floor(vStreetPos.y * 9.));
      float shell = smoothstep(.05, .42, length(vLeafAt.xz)), low = exp(-max(0., vStreetPos.y - 3.) * .10);
      vec3 hue = mix(vec3(.78, .95, .42), vec3(1.15, 1.02, .46), leafy) * (.55 + .9 * sprig);
      totalEmissiveRadiance += diffuseColor.rgb * hue * ((around * (1.5 + clamp((level - wider) * 2.2, -.7, 1.4)) + vec3(.60, .50, .38) + vec3(.95, .80, .56) * (1. - smoothstep(.08, .5, level))) * max(low, .5) * mix(.45, 1.15, shell) + beamAt(vStreetPos, normalize(uBeamAt.xyz - vStreetPos)) * .8);`);
  };
  material.customProgramCacheKey = () => 'street-leaf-2';
  return material;
}

/**
 * 楼面零件材质。
 * @param {boolean} distant 远景版：不算假室内、砖缝和反射，窗户只给一个平均亮度
 * @param {boolean} fading 交接版：在远景版上逐点淡出。舍弃像素有开销，只给跨在交接带上的批次用
 */
export function kitMaterial(uniforms, { wallMap, wallNormal }, distant = false, fading = false) {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const palette = NAMES.map(name => { const c = new Color(PALETTE[name][0]); return new Vector4(c.r, c.g, c.b, PALETTE[name][1]); });
  const finish = NAMES.map(name => new Vector4(PALETTE[name][2], PALETTE[name][3], 0, 0));
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { uWallMap: { value: wallMap }, uWallNormal: { value: wallNormal }, uFascia: { value: SHOPS.map(({ wall }) => new Color(wall)) }, uPalette: { value: palette }, uFinish: { value: finish } });
    shader.vertexShader = `attribute float aMat; attribute vec2 aPane;
      #ifdef USE_INSTANCING
        attribute vec4 aStreet;
      #endif
      flat varying int vMat; flat varying vec4 vInfo; flat varying vec2 vPaneInfo;
      varying vec2 vPane, vWall; varying vec3 vStreetPos, vFaceN, vFaceT, vFaceF; varying float vDepth;
      ` + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      ${worldVertex}
      vMat = int(aMat + .5); vPane = uv; vPaneInfo = aPane; vDepth = position.z;
      #ifdef USE_INSTANCING
        vInfo = aStreet;
      #else
        vInfo = vec4(0.);
      #endif
      vec3 mx = streetMatrix[0].xyz, my = streetMatrix[1].xyz, mz = streetMatrix[2].xyz;
      vFaceT = normalize(mx); vFaceF = normalize(mz);
      vFaceN = normalize(mx * normal.x / dot(mx, mx) + my * normal.y / dot(my, my) + mz * normal.z / dot(mz, mz));
      vWall = vec2(abs(normal.x) > .7 ? dot(vStreetPos, vFaceF) : dot(vStreetPos, vFaceT), abs(normal.y) > .7 ? dot(vStreetPos, vFaceF) : vStreetPos.y);`);
    shader.fragmentShader = `precision highp sampler2DArray;
      uniform sampler2DArray uWallMap, uWallNormal; uniform vec4 uPalette[${NAMES.length}], uFinish[${NAMES.length}]; uniform float uStreetOcc[5]; uniform vec3 uFascia[14];
      flat varying int vMat; flat varying vec4 vInfo; flat varying vec2 vPaneInfo;
      varying vec2 vPane, vWall; varying vec3 vStreetPos, vFaceN, vFaceT, vFaceF; varying float vDepth;
      ${STREET_GLSL} ${BEAM_GLSL} ${snowGLSL} ${fading ? FADE_GLSL : ''}
      float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      // 假室内：从窗面沿视线走进一个长方体房间，取先碰到的那一面着色。
      vec3 roomAt(vec2 pane, vec2 size, vec3 ray, float seed) {
        float depth = 3.4 + 2. * hash21(vec2(seed, 4.));
        vec2 room = vec2(size.x * 1.5 + .6, size.y + .5);
        vec3 p = vec3((pane.x - .5) * size.x, (pane.y - .5) * size.y, 0.);
        vec3 t = (vec3(sign(ray.xy) * room * .5, depth) - p) / (abs(ray) * sign(vec3(ray.xy, 1.)) + vec3(1e-4));
        t = vec3(abs(t.x), abs(t.y), abs(t.z));
        float hit = min(t.x, min(t.y, t.z));
        vec3 q = p + ray * hit;
        float near = 1. - .55 * q.z / depth;
        vec3 wall = mix(vec3(.62, .55, .46), vec3(.5, .54, .58), hash21(vec2(seed, 9.)));
        if (hit == t.y) return ray.y > 0. ? wall * (1.1 + 2.6 * step(abs(q.x), .55) * step(abs(q.z - depth * .5), .8)) : wall * vec3(.34, .28, .22);
        vec3 c = wall * near * (.7 + .4 * smoothstep(-room.y * .5, room.y * .5, q.y));
        // 后墙上一件矮柜剪影，保持室内干净
        if (hit == t.z) c *= 1. - .6 * step(q.y, -room.y * .5 + .95) * step(abs(q.x - room.x * (.3 * hash21(vec2(seed, 2.)) - .15)), .8);
        return c;
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        ${fading ? 'if (streetFade(vStreetPos) > streetDither()) discard;' : ''}
        vec4 tone = uPalette[vMat]; vec4 finish = uFinish[vMat];
        int layer = int(vInfo.x + .5);
        float tile = layer == 0 ? 1.7 : layer == 1 ? 1.5 : 3.2;
        vec3 brick = texture(uWallMap, vec3(vWall / tile, float(layer))).rgb;
        bool isWall = vMat == ${id('wall')}, isGlass = vMat == ${id('glass')};
        // 导数在分支外求，避免贴图层级在边界处跳变
        vec2 wallX = dFdx(vWall) / tile, wallY = dFdy(vWall) / tile;
        bool closeUp = ${!distant} && isWall && dot(vStreetPos - cameraPosition, vStreetPos - cameraPosition) < 4900.;
        vec3 bump = closeUp ? textureGrad(uWallNormal, vec3(vWall / tile, float(layer)), wallX, wallY).xyz * 2. - 1. : vec3(0., 0., 1.);
        diffuseColor.rgb = isWall ? brick * mix(vec3(.78, .74, .7), vec3(1.05), fract(vInfo.z * .37)) : tone.rgb;
        // 每家店的门头底板取自己的主色，压暗后不抢招牌
        if (vMat == ${id('panel')} && vInfo.w > .5) diffuseColor.rgb = uFascia[int(vInfo.w - .5)] * .16 + .004;
        if (vMat == ${id('trim')}) diffuseColor.rgb *= .75 + .5 * brick.g;
        ${distant ? '' : `// 做旧：大片色差、檐口往下的雨痕、贴地的泥水渍
        if (isWall || vMat == ${id('trim')} || vMat == ${id('shutter')} || vMat == ${id('awning_w')}) {
          float blotch = textureLod(uWallMap, vec3(vWall / 13. + vInfo.z * .13, 2.), 2.).g, run = textureLod(uWallMap, vec3(vWall.x / 2.3, vWall.y / 26. + vInfo.z * .07, 2.), 1.5).g;
          float soil = smoothstep(.165, .115, blotch), rain = smoothstep(.15, .105, run);
          float low = exp(-max(0., vStreetPos.y - .7) * 1.5);
          diffuseColor.rgb *= (1. - .30 * soil) * (1. - .34 * rain) * (1. - .42 * low * (.6 + .4 * rain));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, .94, .78), .6 * rain);
        }`}
        if (vMat == ${id('car_paint')}) diffuseColor.rgb = vInfo.xyz;
        // 屋面：防水卷材和碎石，一块块深浅不同，靠女儿墙处积灰
        bool isRoof = vMat == ${id('panel')} && vFaceN.y > .5 && vStreetPos.y > 6.;
        if (isRoof) { vec2 sheet = vStreetPos.xz / vec2(3., 7.); diffuseColor.rgb = vec3(.105, .10, .10) * (.62 + .30 * hash21(floor(sheet)) + 1.9 * texture(uWallMap, vec3(vStreetPos.xz / 5., 2.)).g) * (1. - .35 * step(.965, max(fract(sheet.x), fract(sheet.y)))); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tone.a;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = finish.x;')
      .replace('#include <normal_fragment_maps>', `
        vec3 faceN = normalize(vFaceN);
        if (isWall) {
          vec3 side = abs(dot(faceN, vFaceT)) > .7 ? vFaceF : vFaceT, up = abs(faceN.y) > .7 ? vFaceF : vec3(0., 1., 0.);
          faceN = normalize(faceN * bump.z + side * bump.x * .8 + up * bump.y * .8);
          normal = normalize((viewMatrix * vec4(faceN, 0.)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', `
        vec3 lit = vec3(0.);
        float above = max(0., vStreetPos.y - .7);
        // 街面反光：取墙前的地面亮度，随高度减弱，朝下的面更亮
        vec3 bounce = streetAt(vStreetPos.xz + normalize(vFaceF.xz + 1e-5) * 1.6);
        if (isRoof) lit += vec3(.20, .165, .15); // 屋顶上方的城市夜光
        lit += bounce * (.68 - .3 * faceN.y) * exp(-above * .085) + vec3(.030, .026, .034) + beamAt(vStreetPos, faceN);
        // 首层上沿的洗墙灯：每 3.6 米一盏，离墙 0.95 米向上照
        if (vInfo.y > .5 && vStreetPos.y > 5.2 && vStreetPos.y < 17.) {
          float along = dot(vStreetPos, vFaceT);
          vec3 n = vec3(dot(faceN, vFaceT), faceN.y, dot(faceN, vFaceF));
          vec3 warm = vInfo.y > 1.5 ? vec3(1., .78, .58) : vec3(1., .6, .3);
          for (int i = -1; i <= 1; i++) {
            float du = (floor(along / 3.6) + .5 + float(i)) * 3.6 - along;
            vec3 l = vec3(du, 5.1 - vStreetPos.y, .95 - vDepth);
            float d2 = dot(l, l); vec3 dir = l / sqrt(d2);
            lit += warm * max(dot(n, dir), 0.) * smoothstep(.45, .9, -dir.y) * 11. / (d2 + .8);
          }
        }
        totalEmissiveRadiance += diffuseColor.rgb * lit * (1. - finish.x * .5) + tone.rgb * finish.y;
        if (isGlass) {
          vec2 size = vec2(fract(vPaneInfo.x) * 16., vPaneInfo.y);
          float seed = vInfo.z * .173 + floor(vPaneInfo.x);
          ${distant ? '' : `vec3 look = normalize(vStreetPos - cameraPosition);
          vec3 ray = vec3(dot(look, vFaceT), look.y, max(.02, -dot(look, vFaceF)));`}
          float roll = hash21(vec2(seed, 1.3)), dim = .22 + 1.15 * pow(hash21(vec2(seed, 7.1)), 2.2);
          vec3 tint = hash21(vec2(seed, 3.7)) < .72 ? vec3(1., .74, .46) : vec3(.86, .93, 1.);
          vec3 room = ${distant ? 'vec3(.5, .45, .38) * (.65 + .6 * vPane.y)' : 'roomAt(vPane, size, ray, seed)'};
          // 约四分之一的亮窗拉着薄帘，只透出均匀的光
          if (hash21(vec2(seed, 5.9)) < .26) room = vec3(.62, .56, .48) * (.82 + .18 * sin(vPane.x * size.x * 34.));
          float open = step(roll, clamp(uStreetOcc[1] * 1.05, .12, .42) * (.4 + 1.2 * hash21(vec2(vInfo.z, floor(vStreetPos.y / 3.6))))); // 每层疏密不同
          totalEmissiveRadiance += room * mix(vec3(.012, .016, .026), tint * dim, open);
        }`)
      .replace('#include <opaque_fragment>', `
        if (uSnow > 0. && faceN.y > .6 && finish.y < .1) outgoingLight = mix(outgoingLight, snowTint(bounce), uSnow * .8 * snowPatch(vStreetPos.xz));
        #include <opaque_fragment>`)
      .replace('#include <lights_fragment_maps>', cheapAmbient(distant ? 'false' : 'finish.x > .1 || tone.a < .3'));
    Object.assign(shader.uniforms, snowUniforms());
  };
  material.customProgramCacheKey = () => 'street-kit-10' + (distant ? '-far' : '') + (fading ? '-fade' : '');
  return material;
}

/** 店内：颜色乘烘焙光照，发光件直接出亮度。 */
export function shopMaterial(light, scale) {
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uShopLight: { value: light }, uShopWall: { value: SHOPS.map(item => new Color(item.wall)) }, uShopTint: { value: SHOPS.map(item => new Color(item.light)) } });
    shader.vertexShader = 'uniform vec3 uShopWall[14], uShopTint[14]; attribute vec4 aStreet; attribute vec2 aPane; attribute float aGlow; varying vec2 vLightUv; varying float vGlow; varying vec3 vShop;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLightUv = aPane; vGlow = max(aGlow, 0.); int shop = int(aStreet.w - .5); vShop = uShopTint[shop] * (aGlow < 0. ? mix(vec3(1.), uShopWall[shop] * 1.5 / max(vColor.rgb, .01), abs(normal.z) > .7 ? .72 : .22) : vec3(1.));');
    shader.fragmentShader = 'varying vec3 vShop; uniform sampler2D uShopLight; varying vec2 vLightUv; varying float vGlow;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vShop;
        diffuseColor.rgb *= vGlow > 0. ? vec3(vGlow) : texture2D(uShopLight, vLightUv).rgb * ${scale.toFixed(1)};`);
  };
  material.customProgramCacheKey = () => 'street-shop-3';
  return material;
}

export const shopGlass = () => new MeshStandardMaterial({ color: '#0a0d12', roughness: .04, metalness: 0, transparent: true, opacity: .13, depthWrite: false });

/** 人行道：路缘图决定铺到哪里，光照取自地面烘焙。 */
export function pavementMaterial(uniforms, { paveMap, paveNormal }, grounds) {
  // 场所用地按真实矩形裁切：距离图精度只有 6 厘米，直接用会让边缘发毛
  // 着色器数组不能为空，没有场所的城区放一块远在城外的占位用地
  if (!grounds.length) grounds = [{ x: 1e5, z: 1e5, cos: 1, sin: 0, left: 0, right: 0, back: 0, front: 0 }];
  const place = grounds.map(({ x, z, cos, sin }) => new Vector4(x, z, cos, sin));
  const size = grounds.map(({ left, right, back, front }) => new Vector4(left, right, back, front));
  const material = new MeshStandardMaterial({ roughness: .82, metalness: 0 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, snowUniforms(), { uPave: { value: paveMap }, uPaveNormal: { value: paveNormal },
      uGroundPlace: { value: place }, uGroundSize: { value: size } });
    shader.vertexShader = 'attribute float aStone; varying vec3 vStreetPos; varying float vStone;\n' +
      shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vStreetPos = (modelMatrix * vec4(transformed, 1.)).xyz; vStone = aStone;');
    shader.fragmentShader = 'uniform sampler2D uPave, uPaveNormal; varying vec3 vStreetPos; varying float vStone;\n' + `
      uniform vec3 uStreetHole;
      uniform vec4 uGroundPlace[${place.length}], uGroundSize[${place.length}];
      float groundGap(vec2 p) {
        float gap = 99.;
        for (int i = 0; i < ${place.length}; i++) {
          vec4 a = uGroundPlace[i], b = uGroundSize[i]; vec2 d = p - a.xy;
          vec2 q = vec2(d.x * a.z + d.y * a.w, -d.x * a.w + d.y * a.z);
          gap = min(gap, max(max(b.x - q.x, q.x - b.y), max(b.z - q.y, q.y - b.w)));
        }
        return gap;
      }
    ` + STREET_GLSL + BEAM_GLSL + TURF_GLSL + snowGLSL + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 p = vStreetPos.xz; vec3 edge = streetKerb(p);
        // 导数要在裁剪之前求；路面上的像素最多，先裁掉再比对场所边界
        vec2 q = mat2(.978, .2085, -.2085, .978) * p / 2.4, qx = dFdx(q), qy = dFdy(q);
        float lawn = min(edge.x - 6.6, edge.z - 4.), aa = max(fwidth(lawn), .01);
        if ((vStone < .5 && (edge.x < .12 || distance(p, uStreetHole.xy) < uStreetHole.z)) || distance(streetUV(p), vec2(.5)) > .5 - 4. * uStreetRect.z) discard;
        edge.y = groundGap(p);
        if (vStone < .5 && edge.y < 0.) discard;
        // 场所和路缘之间不足一米的窄条用石面，不铺碎砖
        float stone = max(step(.5, vStone), 1. - smoothstep(.9, 1., edge.x + edge.y));
        // 离路 6.6 米以内或离楼 4 米以内铺装，其余是草地，交界处留一道窄石边
        float grass = (1. - stone) * smoothstep(-aa, aa, lawn), border = grass * (1. - smoothstep(.16, .16 + aa, lawn));
        vec3 brick = textureGrad(uPave, q, qx, qy).rgb, bump = textureGrad(uPaveNormal, q, qx, qy).xyz * 2. - 1.;
        diffuseColor.rgb = mix(mix(vec3(dot(brick, vec3(.333))), brick, .35) * 1.25, vec3(.235, .21, .18) * (.55 + 1.1 * brick.g), stone);
        float reach = length(cameraPosition - vStreetPos);
        if (grass > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, turfAt(p, reach), grass);
        if (vStone > .5) {
          // 路缘石：九十厘米一块的花岗岩，接缝、棱边磨白、立面下半截积灰和轮胎擦痕
          float along = vStone - 1., wide = max(fwidth(along), .002), tone = turfHash(vec2(floor(along / .9), 3.7)), fine = 1. - smoothstep(18., 60., reach);
          float top = step(.5, abs(normalize(vNormal * mat3(viewMatrix)).y)), rise = clamp((vStreetPos.y - .56) / .16, 0., 1.);
          float seam = 1. - smoothstep(.008, .008 + wide, abs(fract(along / .9 + .5) - .5) * .9);
          float speck = turfNoise(vec2(along, top > .5 ? edge.x : vStreetPos.y) * 62.);
          vec3 rock = mix(vec3(.30, .285, .265), vec3(.40, .385, .36), tone) * mix(1., .72 + .56 * speck, fine);
          rock *= top > .5 ? 1.05 : mix(.42, .95, smoothstep(.0, .85, rise)) + .35 * smoothstep(.86, 1., rise);
          rock *= 1. - .5 * (1. - top) * smoothstep(.62, .8, turfNoise(vec2(along * .8, rise * 3.)));
          diffuseColor.rgb = rock * (1. - .75 * seam * fine);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .235, .22), border);
        bump = mix(bump, vec3(0., 0., 1.), max(grass, stone));`)
      .replace('#include <roughnessmap_fragment>', `// 低洼处积水：近乎镜面，颜色更深
        float pool = smoothstep(.56, .72, .5 + .25 * sin(p.x * .31 + sin(p.y * .23) * 2.) + .25 * sin(p.y * .37 + p.x * .11)) * (1. - max(grass, stone)) * (.15 + .85 * uStreetWet);
        diffuseColor.rgb *= 1. - .45 * pool;
        float roughnessFactor = mix(mix(mix(.72, .32, uStreetWet), .06, pool), .95, grass);`)
      .replace('#include <normal_fragment_maps>', 'if (vStone < .5) normal = normalize((viewMatrix * vec4(normalize(vec3(bump.x * .7, bump.z, -bump.y * .7)), 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', `
        vec3 street = streetAt(p) * (1. - .72 * floorShade(p));
        if (stone > .5) street = max(street, vec3(.34, .26, .185));
        totalEmissiveRadiance += diffuseColor.rgb * (street * (1.15 + .5 * bump.y) + beamAt(vStreetPos, normalize(vec3(bump.x * .5, 1., -bump.y * .5))));`)
      .replace('#include <opaque_fragment>', `
        if (uSnow > 0.) outgoingLight = mix(outgoingLight, snowTint(street), uSnow * .75 * snowPatch(p));
        #include <opaque_fragment>`)
      .replace('#include <lights_fragment_maps>', cheapAmbient('pool > .01', .22));
  };
  material.customProgramCacheKey = () => 'street-pave-11-' + place.length;
  return material;
}
