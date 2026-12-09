// 共享工具：画布贴图、霓虹材质、程序化窗户立面、静态合批（正式实现可直接复用到 src/city/kit.js）
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const C = {
  teal: '#2fb7a8', orange: '#f08a24', cyan: '#7fe3ff', gold: '#ffd166', euro: '#3d7bff',
  finance: '#e8b04a', harbor: '#3fa9f5', market: '#e0559b', lantern: '#ffcf6b', civic: '#7fd6a0',
};
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/** 发光材质：颜色乘以强度（>1 才会被泛光拾取） */
const neonCache = new Map();
const staticNeon = new WeakSet();
export function neon(color, k = 2.2, opts = {}) {
  const key = color + k + JSON.stringify(opts);
  if (!neonCache.has(key)) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...opts });
    if (Object.keys(opts).length === 0) staticNeon.add(material);
    neonCache.set(key, material);
  }
  return neonCache.get(key);
}
export const lineNeon = (color, k = 2.4, opacity = 1) => new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: opacity < 1, opacity });

/**
 * v7 补充：亮窗用假房间（interior mapping，片元里求视线与房间六面的交点，有后墙 / 地板 / 天花和家具剪影）；
 * 色温按租户块分 2700 / 3500 / 4500 K，亮度 ±40%，部分百叶 / 窗帘（亮但没有纵深），住宅少量电视蓝光；
 * 暗玻璃和幕墙按菲涅尔反射天空渐变（镀膜玻璃 F0 = 0.12，朝下反射城市暖色微光）；非玻璃墙面有材质噪声和楼层分缝；
 * 楼顶画女儿墙、设备格和砾石；楼脚按街灯投影贴图从下往上打亮、贴地一线暗；住宅首层临街处有商铺门脸和招牌色块。
 * v7.1 补充：写字楼亮灯成片拉开到 1–4 层 × 3–40 米（小到一两扇窗、大到半层楼），约 20% 的写字楼几乎全黑；
 * 金融区 LED 屏（screens.js）不透明地盖在立面上，屏下的窗灯被遮住——屏替换灯，总亮度不超过 v7。
 */
/**
 * 程序化立面（v6）
 * - 写字楼（楼型 1）是**玻璃幕墙**，不是打孔窗：层高 4 m，每层下部 0.9 m 是层间窗槛（深色），上面整片是玻璃；
 *   亮着的楼层是一整条连续的横向光带（能看到天花板灯带、每 9 m 一根室内柱子），暗着的楼层是深色玻璃、反射蓝调天空（越高越亮、掠射角更亮）；
 *   竖梃每 1.5 m 一条，很淡。每栋楼 20–45% 的楼层亮着（另有约 12% 只亮一部分），光带以冷白（4000–5000K）为主，约两成楼是暖白；
 *   楼身每 16–25 层一个设备层：一条暗带，约三分之一的楼在设备层做一圈灯带。
 * - 住宅（0）、底商住宅（3）仍是打孔窗：层高 3.1 m、开间 2.4 m，暖黄为主，亮窗 15–35%，每扇亮度 0.3–1.0 随机，
 *   约 5% 荧光绿白、约 1.5% 彩色；远处每格平铺成随机亮点、再远只剩平均微光，不出摩尔纹。
 * - 5 楼冠格栅：竖向发光鳍片（塔冠灯）；6 裙楼：首层商铺暖光 + 上面几层暖白光带；7 设备间 / 屋顶机房：深色百叶；2 仓库、4 无窗。
 * - 远处：楼层光带汇成楼体的柔和亮度，幕墙保留一点天光反射。
 * - 楼体颜色来自天光（深灰蓝），楼顶不描边。
 * 实例化时：aInfo = (楼型, 城区, 离地高度, 亮层比例覆盖 <0 表示随机)；aShp = (收分 0–1, 扭转弧度, 圆形平面 1/0, 变体参数 0–1)，
 * 收分和扭转在顶点着色器里做（几何体 y 为 0–1）。非实例化时用 uInfo / uShp（facade() 的 temp 参数即离地高度；收分扭转在 CPU 里做好）。
 */
// 城区序号：0 中心 / 1 金融 / 2 港口 / 3 市集 / 4 市政
export const DISTRICT_INDEX = { center: 0, finance: 1, harbor: 2, market: 3, civic: 4 };
export const FACADE_U = {
  uOcc: { value: Array(5).fill(.4) }, // 无观测时使用正常入住率
  uGlow: { value: .22 },                     // 窗灯整体亮度（v5 起为 v4 的约 37%）
  uSkyAmb: { value: new THREE.Color('#6f82b0') }, // 天光颜色（city.js 按天空预设设置）
  uSkyHor: { value: new THREE.Color('#465472') }, uSkyTop: { value: new THREE.Color('#19304f') }, // v7：幕墙 / 暗窗反射的天空渐变
};
/**
 * 街灯投影贴图（v7）：city.js 把核心区每盏路灯在地面的暖色光斑画进一张 2D 贴图（俯视，约 1.5 米 / 像素），
 * 路面、地面、楼脚都按世界坐标 xz 取样——不用真实 PointLight，没有额外绘制。uAoMap 是建筑占地模糊后的遮蔽（楼脚、楼间的暗部）。
 */
export const LAMP_U = { uLampMap: { value: null }, uAoMap: { value: null }, uLampRect: { value: new THREE.Vector4(0, 0, 1e-9, 1e-9) } };
export const LAMP_GLSL = `uniform sampler2D uLampMap, uAoMap; uniform vec4 uLampRect;
  vec2 lmUV(vec2 xz){ return (xz - uLampRect.xy) * uLampRect.zw; }
  float lmIn(vec2 u){ return step(0., u.x) * step(0., u.y) * step(u.x, 1.) * step(u.y, 1.); }
  vec3 lampAt(vec2 xz){ vec2 u = lmUV(xz); return texture2D(uLampMap, u).rgb * lmIn(u); }
  float aoAt(vec2 xz){ vec2 u = lmUV(xz); return texture2D(uAoMap, u).r * lmIn(u); }`;
export function facade({ base = '#161c27', metal = .4, rough = .55, style = 0, district = 0, temp = 0, occ = -1, size = null, seed = Math.random(), shp = [0, 0, 0, Math.random()], flood = [0, 0, 0, 0] } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: rough, metalness: metal });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FACADE_U, LAMP_U, { uFlood: { value: new THREE.Vector4(...flood) }, uSize: { value: new THREE.Vector3(...(size || [1, 1, 1])) }, uInfo: { value: new THREE.Vector4(style, district, temp, occ) }, uSeed: { value: seed }, uShp: { value: new THREE.Vector4(...shp) } });
    sh.vertexShader = `varying vec3 vLoc; varying vec3 vSz; varying vec3 vNl; varying vec4 vInf; varying vec4 vShp; varying float vSeed; varying vec3 vWP;
      uniform vec3 uSize; uniform vec4 uInfo; uniform vec4 uShp; uniform float uSeed;
      #ifdef USE_INSTANCING
        attribute vec4 aInfo; attribute vec4 aShp;
      #endif
      float hsv(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
` + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      #ifdef USE_INSTANCING
        vShp = aShp; objectNormal.xz = rot2(objectNormal.xz, aShp.y * position.y);
      #else
        vShp = uShp;
      #endif
      vNl = objectNormal;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        transformed.xz = rot2(transformed.xz * (1. - aShp.x * position.y), aShp.y * position.y);
        vSz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLoc = (transformed + vec3(.5, 0., .5)) * vSz; vInf = aInfo; vSeed = hsv(instanceMatrix[3].xz * .0137 + 3.1);
      #else
        vSz = uSize; vLoc = position + uSize * .5; vInf = uInfo; vSeed = uSeed;
      #endif`).replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
      #else
        vWP = (modelMatrix * vec4(transformed, 1.)).xyz;
      #endif`);
    sh.fragmentShader = `varying vec3 vLoc; varying vec3 vSz; varying vec3 vNl; varying vec4 vInf; varying vec4 vShp; varying float vSeed; varying vec3 vWP;
      uniform float uOcc[5]; uniform float uGlow; uniform vec3 uSkyAmb; uniform vec3 uSkyHor, uSkyTop; uniform vec4 uFlood;
      ${LAMP_GLSL}
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float box1(float a, float b, float x, float w){ return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }
      float line1(float x, float w, float fw){ float d = min(fract(x), 1. - fract(x)); return 1. - smoothstep(w, w + fw * 1.5, d); }
      vec3 kTemp(float t){ return t < .38 ? vec3(1., .69, .42) : t < .82 ? vec3(1., .8, .6) : vec3(1., .9, .78); }
      vec3 skyR(vec3 R){ float e = R.y; return e > 0. ? mix(uSkyHor, uSkyTop, sqrt(clamp(e * 1.6, 0., 1.))) : mix(vec3(.05, .036, .026), uSkyHor * .5, smoothstep(-.35, 0., e)); }
      vec3 room(vec2 p, vec3 rd, vec3 dim, float s){
        rd.z = max(rd.z, 1e-3); vec3 iv = 1. / rd;
        float tx = ((rd.x > 0. ? dim.x : 0.) - p.x) * iv.x, ty = ((rd.y > 0. ? dim.y : 0.) - p.y) * iv.y, tz = dim.z * iv.z;
        float t = min(min(tx, ty), tz); vec3 q = vec3(p, 0.) + rd * t; float dz = clamp(q.z / dim.z, 0., 1.);
        vec3 c;
        if (t == tz) { c = vec3(.5) * (.55 + .45 * smoothstep(.2, dim.y, q.y)); c *= 1. - .5 * step(q.y, .85) * step(.3, fract(q.x / 2.3 + s)); }
        else if (t == ty) c = rd.y > 0. ? vec3(1.2) * (.7 + .3 * step(.55, fract(q.z / 1.8 + s * 3.))) : vec3(.28) * (1. - .4 * step(.6, fract(q.x / 1.6 + q.z / 2.1 + s)));
        else c = vec3(.42) * (1.05 - .4 * dz);
        return c * (1. - .4 * dz);
      }
` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        int st = int(vInf.x + .5), di = int(vInf.y + .5);
        float y0 = vInf.z, hY = vLoc.y + y0;
        float fr = pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);
        float hg = .5 + .5 * clamp(hY / 300., 0., 1.);
        vec3 rdV = normalize(-vViewPosition), Nv = normalize(normal), Uv = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
        vec3 Rw = (vec4(reflect(rdV, Nv), 0.) * viewMatrix).xyz, Nw = (vec4(Nv, 0.) * viewMatrix).xyz;
        float F = .04 + .96 * pow(1. - clamp(dot(-rdV, Nv), 0., 1.), 5.);
        vec3 lamp = lampAt(vWP.xz + Nw.xz * 3.);
        float up = smoothstep(.15, 1.4, hY) * exp(-hY / 10.), foot = .45 + .55 * smoothstep(0., 10., hY);
        if (vNl.y > .5) {
          vec2 q = vLoc.xz, sz = vSz.xz;
          float e = min(min(q.x, sz.x - q.x), min(q.y, sz.y - q.y)), we = fwidth(e) + 1e-3;
          float para = 1. - smoothstep(.3, .3 + max(we, .35), e), inner = smoothstep(.7, 1.1, e) * (1. - smoothstep(1.1, 2.4, e));
          vec2 gc = floor(q / 5.5), gf = fract(q / 5.5), gw = fwidth(q / 5.5) + 1e-3;
          float hv = step(.6, hh(gc + vSeed * 3.)) * box1(.15, .8, gf.x, gw.x) * box1(.2, .72, gf.y, gw.y) * step(3., e);
          float grav = .85 + .3 * hh(floor(q * 1.3) + vSeed);
          diffuseColor.rgb *= .27 * grav * (1. + .6 * para - .35 * inner + .5 * hv);
          totalEmissiveRadiance += uSkyAmb * (.012 + .022 * para + .016 * hv) * grav * .45;
        } else if (abs(vNl.y) < .6) {
          float along, face;
          if (vShp.z > .5) { vec2 c = vLoc.xz - vSz.xz * .5; along = (atan(c.y, c.x) + 3.1416) * (vSz.x + vSz.z) * .25 + 4096.; face = 0.; }
          else { vec2 tn = normalize(vec2(-vNl.z, vNl.x) + 1e-5); along = dot(vLoc.xz, tn) + 4096.; face = floor((atan(vNl.z, vNl.x) + 3.1416) / .7854 + .5); }
          vec3 Tv = normalize(cross(Uv, Nv));
          float aX = dFdx(along), aY = dFdy(along), bX = -dot(dFdx(vViewPosition), Tv), bY = -dot(dFdy(vViewPosition), Tv);
          Tv *= (abs(bX) > abs(bY) ? aX * bX : aY * bY) < 0. ? -1. : 1.;
          vec3 rdL = vec3(dot(rdV, Tv), dot(rdV, Uv), -dot(rdV, Nv));
          float pn = .86 + .28 * hh(floor(vec2(along / 1.5, hY / 1.5)) + vSeed * 7.);
          float tier = hh(vec2(vSeed, 3.1));
          float typical = tier < .1 ? 0. : tier > .85 ? min(.9, 2.2 * uOcc[di]) : uOcc[di];
          float occ = vInf.w >= 0. ? vInf.w : typical;
          if (st == 2 || st == 4) {
            float seam = line1(hY / 4., .02, fwidth(hY / 4.)) * (1. - smoothstep(.3, 1., fwidth(hY / 4.)));
            diffuseColor.rgb *= pn * (1. - .3 * seam) * foot;
            totalEmissiveRadiance += lamp * up * .45 * pn + uSkyAmb * (.008 + .02 * fr) * hg * foot;
          } else if (st == 1 || st == 6) {
            bool pod = st == 6;
            float flH = pod ? 4.5 : 4., gy = hY / flH, fi = floor(gy), fy = fract(gy), wy = fwidth(gy), rowPx = 1. / max(wy, 1e-4);
            float top = step(vLoc.y, vSz.y - 1.3);
            float glass = box1(.23, 1.02, fy, wy);
            occ *= .88;
            float tq = hh(vec2(vSeed, 13.)); vec3 tint = tq < .45 ? vec3(1.) : tq < .65 ? vec3(.82, 1.05, 1.) : tq < .85 ? vec3(1.2, .95, .78) : vec3(1.15);
            float mN = 16. + floor(hh(vec2(vSeed, 5.)) * 10.), mO = floor(hh(vec2(vSeed, 6.)) * mN);
            float mech = pod ? 0. : step(mod(fi + mO, mN), .5) * step(4., fi);
            float mechLit = step(.75, hh(vec2(vSeed, 7.)));
            float tenH = 1. + floor(hh(vec2(vSeed, 16.)) * 4.), ten = floor((fi + floor(hh(vec2(vSeed, 17.)) * tenH)) / tenH);
            float segL = 3. + 37. * pow(hh(vec2(vSeed, ten * .7 + 1.)), 1.6), segO = hh(vec2(vSeed * 1.7, ten)) * segL;
            float seg = floor((along + face * 37. + segO) / segL);
            float cl = hh(vec2(seg * .71 + vSeed * 3.3, ten * 1.37 + 2.));
            float flOn = step(.2, hh(vec2(fi * 1.31 + seg * .17, vSeed * 2.1)));
            float bayOn = step(.1, hh(vec2(floor(along / 4.5) + face * 13., fi + vSeed)));
            float lit = step(cl, occ) * flOn * bayOn * (1. - mech);
            float blk = hh(vec2(seg * 1.7 + vSeed, ten * 2.3));
            vec3 lc = pod ? vec3(1., .82, .6) : kTemp(hh(vec2(seg * .37 + vSeed * 5., ten + 7.)));
            float bright = (.6 + .8 * blk) * (.9 + .2 * hh(vec2(floor(along / 4.5), fi + vSeed)));
            float blind = step(.85, hh(vec2(seg * 2.1 + vSeed, ten * 1.3 + 5.)));
            float ax = along / 1.5, wa = fwidth(ax);
            float mull = line1(ax, .02, wa) * (1. - smoothstep(.6, 2., wa));
            float det = smoothstep(2.5, 7., rowPx);
            vec3 inr = room(vec2(mod(along + face * 37., 9.), fy * flH), rdL, vec3(9., flH - .35, 9.), vSeed + seg);
            inr = mix(inr * 1.55, vec3(.6 + .25 * fy), blind);
            vec3 litE = lc * lit * bright * mix(vec3(.8), inr, det) * glass * (1. - mull * .6);
            float Fg = .12 + .88 * pow(1. - clamp(dot(-rdV, Nv), 0., 1.), 5.);
            vec3 refl = skyR(Rw) * Fg * tint * glass * (1. - lit * .6) * (.85 + .3 * hh(vec2(fi, vSeed))) * 2. + uSkyAmb * .012 * mull;
            vec3 mechE = lc * mech * mechLit * .45 * box1(.45, .62, fy, wy);
            vec3 avgE = lc * occ * .72 * .85 * .77 * .82;
            float sRow = smoothstep(.7, 1.6, rowPx);
            totalEmissiveRadiance += (mix(avgE, litE + mechE, sRow) * uGlow * 1.05 + refl) * top;
            totalEmissiveRadiance += lamp * up * .35 * (1. - glass * .6);
            if (uFlood.w > 0.) { float fh = hY - 23.; float fl = smoothstep(-1., 3., fh) * exp(-max(fh, 0.) / uFlood.w) * (.62 + .38 * pow(abs(cos(along / 5.5 * 3.1416)), 2.)); totalEmissiveRadiance += uFlood.rgb * fl * (1. - .35 * glass); }
            diffuseColor.rgb *= mix(pn, .55, glass * top) * foot;
            if (pod) {
              float shopW = 6. + 2. * hh(vec2(vSeed, 9.)), sx = floor(along / shopW), sf = fract(along / shopW);
              float shopOn = step(.25, hh(vec2(sx, vSeed * 5.)));
              float win = box1(.08, .92, sf, fwidth(along / shopW)) * box1(.4, 4.2, hY, fwidth(hY));
              vec3 sc = hh(vec2(sx, 3.)) > .88 ? vec3(1., .45, .6) : vec3(1., .72, .42);
              totalEmissiveRadiance += sc * win * shopOn * uGlow * 3.2 * (1. - .4 * (1. - smoothstep(1., 3., 1. / max(fwidth(along / shopW), 1e-4))));
              totalEmissiveRadiance += vec3(1., .8, .55) * box1(4.6, 5.1, hY, fwidth(hY)) * uGlow * 1.6;
            }
          } else if (st == 5) {
            float k = vShp.w;
            vec3 cc = k < .4 ? vec3(.85, .92, 1.) : k < .75 ? vec3(1., .82, .55) : vec3(.6, .85, 1.);
            float fwY = fwidth(vLoc.y);
            float waist = box1(.5, .85, vLoc.y, fwY), rim = box1(vSz.y - .9, vSz.y - .55, vLoc.y, fwY);
            float px = 1. / max(fwY, 1e-4);
            float lines = (waist + rim * .7) * min(1., px * .5 + .35);
            totalEmissiveRadiance += cc * lines * .32 + uSkyAmb * (.02 + .03 * fr) * hg + skyR(Rw) * F * .5;
            diffuseColor.rgb *= .6;
          } else if (st == 7) {
            float lv = line1(hY / .35, .12, fwidth(hY / .35)) * (1. - smoothstep(.3, 1., fwidth(hY / .35)));
            totalEmissiveRadiance += uSkyAmb * (.012 + .03 * fr + .015 * lv) * hg;
            diffuseColor.rgb *= .7;
          } else {
            float bay = 2.4, flH = 3.1, g0 = y0 > .5 ? .6 : (st == 3 ? 4.8 : 3.4);
            float gx = along / bay, gy = (vLoc.y - g0) / flH;
            vec2 cell = floor(vec2(gx, gy)), f = fract(vec2(gx, gy));
            float nf = floor((vSz.y - g0 - 1.4) / flH);
            float inside = step(0., gy) * step(cell.y, nf - 1.);
            vec4 R = vec4(.24, .76, .3, .78);
            float wx = fwidth(gx), wy = fwidth(gy);
            float m = box1(R.x, R.y, f.x, wx) * box1(R.z, R.w, f.y, wy), area = (R.y - R.x) * (R.w - R.z);
            float occR = occ;
            vec2 pq = vWP.xz / 650.; vec2 pi = floor(pq), pf = fract(pq); pf = pf * pf * (3. - 2. * pf);
            float pn2 = mix(mix(hh(pi), hh(pi + vec2(1, 0)), pf.x), mix(hh(pi + vec2(0, 1)), hh(pi + 1.), pf.x), pf.y);
            float sleepy = smoothstep(.5, .68, pn2) * smoothstep(900., 1300., length(vWP.xz - vec2(-860., -430.)));
            occR *= 1. - .62 * sleepy;
            float fs = hh(vec2(vSeed * 7.3, cell.y * 1.37 + floor(y0 / flH) * 1.37 + 2.));
            float floorK = fs < .07 ? 0. : (fs > .95 ? 2. : 1.);
            float run = floor((cell.x + face * 53.) / 2.);
            float onRun = step(hh(vec2(run * .731 + vSeed * 13., cell.y + 4.)), occR * 1.12);
            float onWin = step(.12, hh(cell * vec2(1.31, 2.17) + face * 7. + vSeed * 31.));
            float on = floorK > 0. ? onRun * onWin : 0.;
            float b = (.6 + .8 * hh(cell * vec2(2.9, 1.7) + vSeed * 5.)) * .62;
            float tc = hh(cell * vec2(.37, 1.9) + vSeed * 17.);
            vec3 wc = kTemp(tc * mix(.85, .3, sleepy));
            float curtain = step(.6, hh(cell * vec2(3.1, .7) + vSeed * 11.));
            float tv = (1. - curtain) * step(.93, hh(cell * vec2(.9, 5.3) + vSeed * 2.));
            vec3 inr = room(vec2(f.x * bay, f.y * flH), rdL, vec3(bay, flH - .25, 4.2), hh(cell + vSeed));
            vec3 nearC = mix(inr * 1.7, vec3(.62 + .3 * smoothstep(R.z, R.w, f.y)), curtain);
            nearC = mix(nearC, vec3(.32, .48, 1.) * 1.2 / max(wc, vec3(.4)), tv * .7);
            vec3 avgC = vec3(1., .7, .44);
            float cpx = min(1. / max(wx, 1e-4), 1. / max(wy, 1e-4)), rowPx = 1. / max(wy, 1e-4);
            float sShape = smoothstep(1.6, 3.2, cpx), sRow = smoothstep(.5, 1.2, rowPx);
            vec3 near = wc * on * b * m * nearC;
            vec3 mid = wc * on * b * area * 1.5;
            vec3 far = avgC * occR * .64 * area * 1.5;
            totalEmissiveRadiance += mix(mix(far, mid, sRow), near, sShape) * uGlow * inside;
            totalEmissiveRadiance += skyR(Rw) * F * m * (1. - on) * inside * sShape * .9;
            float seam = line1(gy, .025, wy) * (1. - smoothstep(.3, 1., wy));
            float wall = pn * (1. - .3 * seam);
            diffuseColor.rgb *= (1. - m * sShape * .25 * inside) * wall * foot;
            totalEmissiveRadiance += uSkyAmb * (.006 + .03 * fr) * hg * .8 * wall * foot + lamp * up * .5 * wall;
            if (y0 < .5 && hY < 4.8) {
              float street = smoothstep(.06, .22, dot(lamp, vec3(.33)));
              float shopW = 5. + 3. * hh(vec2(vSeed, 9.)), sx = floor(along / shopW), sf = fract(along / shopW), sw = fwidth(along / shopW);
              float shopOn = step(.35, hh(vec2(sx, vSeed * 5.))) * street;
              float win = box1(.06, .94, sf, sw) * box1(.3, 3.3, hY, fwidth(hY));
              float sg = box1(3.65, 4.35, hY, fwidth(hY)) * box1(.12, .88, sf, sw) * step(.45, hh(vec2(sx, 7.)));
              float sk = hh(vec2(sx, 8.));
              vec3 signC = sk < .3 ? vec3(1., .25, .2) : sk < .55 ? vec3(.2, .85, .8) : sk < .8 ? vec3(1., .66, .2) : vec3(.95, .95, 1.);
              totalEmissiveRadiance += (kTemp(.2 + .5 * hh(vec2(sx, 4.))) * win * (.7 + .3 * smoothstep(.3, 3.3, hY)) + signC * sg * .7) * shopOn * uGlow * 2.4;
            }
          }
        }
      }`);
  };
  return m;
}
/** 带窗立面的盒子（非实例化）：不参与静态合批，保持局部坐标 */
export function fbox(w, h, d, opts, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facade({ ...opts, size: [w, h, d] }));
  m.position.set(x, y + h / 2, z); m.userData.dynamic = true; return m;
}

/** 文字/标牌贴图 */
export function signTex(lines, { w = 1024, h = 256, bg = 'rgba(6,10,20,.92)', border = '#7fe3ff', font = '700 120px -apple-system,"PingFang SC",sans-serif', glow = 18, align = 'center' } = {}) {
  const [c, g] = canvas(w, h);
  const texture = tex(c);
  const L = (Array.isArray(lines) ? lines : [lines]).map(line => typeof line === 'string' ? { text: line } : line);
  function paint() {
    g.clearRect(0, 0, w, h);
    g.shadowBlur = 0;
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border) { g.strokeStyle = border; g.lineWidth = h * 0.04; g.shadowColor = border; g.shadowBlur = glow; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); }
    L.forEach((o, i) => {
      g.font = o.font || font; g.fillStyle = o.color || '#f2f5fb'; g.textAlign = o.align || align; g.textBaseline = 'middle';
      g.shadowColor = o.glow || o.color || '#ffffff'; g.shadowBlur = o.blur ?? glow;
      const text = typeof o.text === 'function' ? o.text() : o.text;
      if (text) g.fillText(text, o.x ?? (align === 'center' ? w / 2 : h * .25), o.y ?? (h * (i + 1) / (L.length + 1)), w - h * .2);
    });
    texture.needsUpdate = true;
  }
  paint();
  if (L.some(line => typeof line.text === 'function')) texture.userData.localize = paint;
  return texture;
}

export function panel(t, w, h, k = 1.3) {
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setScalar(k), transparent: true }));
  sign.userData.sign = k;
  sign.userData.dynamic = true;
  return sign;
}

/** 径向光斑（地面光池、灯笼、烟花粒子） */
let glowT;
export function glowTex() {
  if (glowT) return glowT;
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (glowT = tex(c, false));
}

/** 在一次绘制中提交一组静态光晕。每张贴图仍面向相机，并按世界尺寸透视缩放。 */
export function glowBillboards(lights) {
  const material = new THREE.MeshBasicMaterial({
    map: glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      mat3 basis = mat3(modelMatrix * instanceMatrix);
      mvPosition.xy += position.xy * vec2(length(basis[0]), length(basis[1]));
      gl_Position = projectionMatrix * mvPosition;
    `);
  };
  const batch = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, lights.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  lights.forEach(([tint, size, x, y, z, strength], i) => {
    batch.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y, z));
    batch.setColorAt(i, color.set(tint).multiplyScalar(strength));
  });
  return batch;
}

/** 地面光池：加色混合的贴地圆片，模拟场所灯光洒在地面 */
export function lightPool(color, r, k = 0.9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.15; m.renderOrder = 1; m.userData.dynamic = true; m.userData.groundGlow = true; return m;
}

export function keepsExteriorDetail({ userData }) {
  return userData.groundGlow || userData.bigGlow || userData.lodKeep;
}

/** 静态合批：按材质合并，场所的纯色霓虹用顶点色保留各自的亮度。 */
export function bake(group, neonMaterial) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map(), drop = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dynamic || o.userData.sign || keepsExteriorDetail(o) ||
        !o.visible || Array.isArray(o.material)) return;
    for (let p = o.parent; p && p !== group; p = p.parent) {
      if (p.userData.dynamic || keepsExteriorDetail(p) || !p.visible) return;
    }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    let material = o.material;
    if (neonMaterial && staticNeon.has(material)) {
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) material.color.toArray(colors, i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      material = neonMaterial;
    }
    if (!buckets.has(material)) buckets.set(material, []);
    buckets.get(material).push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const [mat, geos] of buckets) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.userData.baked = true;
    group.add(m);
  }
  return group;
}

/** 便捷构件 */
export function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); return m; }
export function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 16) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y + h / 2, z); return m; }
export function boxOutline(w, h, d) {
  const corners = [];
  for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) for (const z of [-d / 2, d / 2]) corners.push([x, y, z]);
  const positions = [];
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) positions.push(...corners[i], ...corners[i | bit]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
}

export function torus(radius, thickness, sides, segments) {
  const profile = Array.from({ length: sides + 1 }, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    return new THREE.Vector2(radius + thickness * Math.cos(angle), thickness * Math.sin(angle));
  });
  return new THREE.LatheGeometry(profile.reverse(), segments).rotateX(Math.PI / 2);
}

export function disk(radius, segments) {
  const positions = [0, 0, 0], indices = [];
  for (let i = 0; i < segments; i++) {
    const angle = i * 2 * Math.PI / segments;
    positions.push(radius * Math.cos(angle), radius * Math.sin(angle), 0);
    indices.push(0, i + 1, (i + 1) % segments + 1);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}


// 凸多边形外壳用于船体和三角檐口。逐面法线保留船舷折线。
export function prism(profile, depth) {
  const vertices = [];
  const point = (i, z) => [...profile[i], z];
  const face = (...points) => vertices.push(...points.flat());
  for (let i = 1; i < profile.length - 1; i++) {
    face(point(0, 0), point(i + 1, 0), point(i, 0));
    face(point(0, depth), point(i, depth), point(i + 1, depth));
  }
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    face(point(i, 0), point(j, 0), point(j, depth));
    face(point(i, 0), point(j, depth), point(i, depth));
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length / 3 * 2), 2));
  return geometry;
}

export function hullGeometry(length, halfWidth, depth) {
  const stern = -length / 2, bow = -stern, shoulder = bow - Math.max(10, length * .12);
  return prism([[stern, -halfWidth], [shoulder, -halfWidth], [bow - 2, -halfWidth * .42],
    [bow, 0], [bow - 2, halfWidth * .42], [shoulder, halfWidth], [stern, halfWidth]], depth);
}
