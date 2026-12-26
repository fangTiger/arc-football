import * as THREE from 'three';
import { snowGLSL, snowUniforms } from './snow-cover.js';

/**
 * 亮窗用室内映射（片元里求视线与房间六面的交点，有后墙 / 地板 / 天花和家具剪影）；
 * 色温按租户块分 2700 / 3500 / 4500 K，亮度 ±40%，部分百叶 / 窗帘（亮但没有纵深），住宅少量电视蓝光；
 * 暗玻璃和幕墙按菲涅尔反射天空渐变（镀膜玻璃 F0 = 0.12，朝下反射城市暖色微光）；非玻璃墙面有材质噪声和楼层分缝；
 * 楼顶画女儿墙、设备格和砾石；楼脚按街灯投影贴图从下往上打亮、贴地一线暗；住宅首层临街处有商铺门脸和招牌色块。
 * 写字楼成片亮灯的范围为 1–4 层 × 3–40 米（小到一两扇窗、大到半层楼），约 20% 的写字楼几乎全黑；
 * 金融区 LED 屏（screens.js）不透明地盖在立面上，屏下的窗灯被遮住——以屏幕光替换原有窗光。
 */
/**
 * 程序化立面
 * - 写字楼（楼型 1）是**玻璃幕墙**，不是打孔窗：层高 4 m，每层下部 0.9 m 是层间窗槛（深色），上面整片是玻璃；
 *   亮着的楼层是一整条连续的横向光带（能看到天花板灯带、每 9 m 一根室内柱子），暗着的楼层是深色玻璃、反射蓝调天空（越高越亮、掠射角更亮）；
 *   竖梃每 1.5 m 一条，层间加细分缝。亮窗以租户为单位分冷暖色，接近时可见室内柱子和窗帘；
 *   楼身每 16–25 层一个设备层：一条暗带，约三分之一的楼在设备层做一圈灯带。
 * - 住宅（0）、底商住宅（3）仍是打孔窗：层高 3.1 m、开间 2.4 m，暖黄为主，亮窗 15–35%，每扇亮度 0.3–1.0 随机，
 *   约 5% 荧光绿白、约 1.5% 彩色；远处每格平铺成随机亮点、再远只剩平均微光，不出摩尔纹。
 * - 8 唐楼、9 屋邨：窄长窗列，檐口、窗机和晾衣随距离淡出。
 * - 5 楼冠格栅：暖白檐口与暗部竖肋；6 裙楼：首层商铺暖光 + 上面几层暖白光带；7 设备间 / 屋顶机房：深色百叶；2 仓库、4 无窗。
 * - 远处：楼层光带汇成楼体的柔和亮度，幕墙保留一点天光反射。
 * - 楼体颜色来自深灰蓝天光，高塔设备层压暗，少量楼冠有细暖光收边。
 * 实例化时：aInfo = (楼型, 城区, 离地高度, 亮层比例覆盖 <0 表示随机)；aShp = (收分 0–1, 扭转弧度, 圆形平面 1/0, 变体参数，负值标记斜切冠)，
 * 收分和扭转在顶点着色器里做（几何体 y 为 0–1）。非实例化时用 uInfo / uShp（facade() 的 temp 参数即离地高度；收分扭转在 CPU 里做好）。
 */
// 城区序号：0 中心 / 1 金融 / 2 港口 / 3 市集 / 4 市政
export const DISTRICT_INDEX = { center: 0, finance: 1, harbor: 2, market: 3, civic: 4 };
export const FACADE_U = {
  uOcc: { value: Array(5).fill(.4) }, // 无观测时使用正常入住率
  uGlow: { value: .22 },                     // 窗灯整体亮度
  uSkyAmb: { value: new THREE.Color('#6f82b0') }, // 天光颜色（city.js 按天空预设设置）
  uSkyHor: { value: new THREE.Color('#465472') }, uSkyTop: { value: new THREE.Color('#19304f') }, // 幕墙 / 暗窗反射的天空渐变
};
/**
 * 街灯投影贴图：city.js 把核心区每盏路灯在地面的暖色光斑画进一张 2D 贴图（俯视，约 1.5 米 / 像素），
 * 路面、地面、楼脚都按世界坐标 xz 取样——不用真实 PointLight，没有额外绘制。uAoMap 是建筑占地模糊后的遮蔽（楼脚、楼间的暗部）。
 */
export const LAMP_U = { uLampMap: { value: null }, uAoMap: { value: null }, uLampRect: { value: new THREE.Vector4(0, 0, 1e-9, 1e-9) } };
// 多盏灯叠加处压住亮度、只把偏暖的灯归到琥珀色：青、蓝、冷白保持原色，全城冷暖分明
export const LAMP_GLSL = `uniform sampler2D uLampMap, uAoMap; uniform vec4 uLampRect;
  vec2 lmUV(vec2 xz){ return (xz - uLampRect.xy) * uLampRect.zw; }
  float lmIn(vec2 u){ return step(0., u.x) * step(0., u.y) * step(u.x, 1.) * step(u.y, 1.); }
  vec3 lampAt(vec2 xz){ vec2 u = lmUV(xz); vec3 l = texture2D(uLampMap, u).rgb * lmIn(u); l = mix(l, dot(l, vec3(.3, .5, .2)) * vec3(1.24, .88, .44), .40 * smoothstep(-.02, .10, l.r - l.b)); return l / (1. + 1.25 * max(l.r, max(l.g, l.b))); }
  float aoAt(vec2 xz){ vec2 u = lmUV(xz); return texture2D(uAoMap, u).r * lmIn(u); }`;
export function facade({ base = '#161c27', metal = .4, rough = .55, style = 0, district = 0, temp = 0, occ = -1, size = null, seed = Math.random(), shp = [0, 0, 0, Math.random()], flood = [0, 0, 0, 0], harbour = false, windowTime = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: rough, metalness: metal });
  m.userData.cityFacade = true;
  if (harbour) {
    m.defines = { ...m.defines, HARBOUR_WINDOWS: 1 };
    if (windowTime) m.defines.HARBOUR_TWINKLE = 1;
  }
  m.onBeforeCompile = (sh) => {
    if (windowTime) sh.uniforms.uWindowTime = windowTime;
    Object.assign(sh.uniforms, FACADE_U, LAMP_U, snowUniforms(), { uFlood: { value: new THREE.Vector4(...flood) }, uSize: { value: new THREE.Vector3(...(size || [1, 1, 1])) }, uInfo: { value: new THREE.Vector4(style, district, temp, occ) }, uSeed: { value: seed }, uShp: { value: new THREE.Vector4(...shp) } });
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
    sh.fragmentShader = snowGLSL + `varying vec3 vLoc; varying vec3 vSz; varying vec3 vNl; varying vec4 vInf; varying vec4 vShp; varying float vSeed; varying vec3 vWP;
      uniform float uOcc[5]; uniform float uGlow; uniform vec3 uSkyAmb; uniform vec3 uSkyHor, uSkyTop; uniform vec4 uFlood;
      ${LAMP_GLSL}
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float box1(float a, float b, float x, float w){ return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }
      float line1(float x, float w, float fw){ float d = min(fract(x), 1. - fract(x)); return 1. - smoothstep(w, w + fw * 1.5, d); }
      // 窄线按像素覆盖率变细，低于半像素的格栅逐渐融进底色。
      float joint(float x, float halfWidth, float footprint) {
        float d = abs(fract(x + .5) - .5);
        float aa = max(footprint * .5, .001);
        return (smoothstep(-aa, aa, halfWidth - d) - smoothstep(-aa, aa, -halfWidth - d))
          * (1. - smoothstep(.22, .65, footprint));
      }
      vec3 kTemp(float t){ return t < .38 ? vec3(1., .69, .42) : t < .82 ? vec3(1., .8, .6) : vec3(1., .9, .78); }
      #ifdef HARBOUR_TWINKLE
        uniform float uWindowTime;
        float windowTwinkle(vec2 cell) {
          if (uWindowTime < 0.) return 1.;
          float phase = hh(cell + vec2(vSeed * 17., vSeed * 9.));
          float cycle = sin(uWindowTime * (.55 + 1.6 * phase) + phase * 41.);
          float dim = step(.88, phase) * smoothstep(.38, .96, cycle);
          return 1. + .10 * cycle - .42 * dim;
        }
      #endif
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
        #ifdef HARBOUR_WINDOWS
          float style = vInf.x;
          float haze = clamp(vShp.w, 0., 1.);
          if (abs(vNl.y) < .5 && abs(style - 5.) > .5 && abs(style - 7.) > .5) {
            bool tower = style > 9.5;
            bool glass = style == 1. || style == 6.;
            bool front = abs(vNl.z) > .5;
            float along = front ? vLoc.x : vLoc.z;
            float width = front ? vSz.x : vSz.z;
            // 窗格对齐整面墙和楼层。远岸窗格合并相邻小窗，避免缩成散点。
            float columns = max(1., floor(width / (tower ? 24. : glass ? 13. : 11.) + .5));
            vec2 grid = vec2(along / width * columns, (vLoc.y - 1.5) / (tower ? 12. : glass ? 11.6 : 10.8));
            vec2 footprint = fwidth(grid);
            vec2 cell = floor(grid);
            vec2 uv = fract(grid);
            float face = dot(vNl, vec3(5., 0., 9.));
            float row = hh(vec2(cell.y + face, vSeed * 19.));
            float occupancy = vInf.w + mix(.09, .28, row);
            float lit = step(hh(cell + vSeed * 31. + face), occupancy);
            float bay = box1(tower ? .24 : .13, tower ? .76 : .87, uv.x, max(.012, footprint.x));
            float floorBand = box1(tower ? .05 : .17, tower ? .95 : .79, uv.y, max(.012, footprint.y));
            float detail = 1. - smoothstep(.32, .93, max(footprint.x, footprint.y));
            float mullion = joint(grid.x - .5, .022, footprint.x);
            float slab = joint(grid.y, .06, footprint.y);
            float window = bay * lit;
            // 地标的亮窗在同一竖向开间内连续，层间留细缝。
            if (tower) window = bay * mix(.70, 1., lit);
            float coverage = tower ? .42 : .46 * occupancy;
            float energy = mix(coverage, window * floorBand * (1. - mullion * .35), detail) * (tower ? .245 : .167);
            #ifdef HARBOUR_TWINKLE
              energy *= mix(1., windowTwinkle(cell + face), detail);
            #endif
            float trim = step(1.5, vLoc.y) * step(vLoc.y, vSz.y - 1.8);
            float tint = hh(vec2(tower ? cell.x : floor(cell.x / 2.), tower ? 0. : floor(cell.y / 4.)) + vSeed * 7. + face);
            vec3 colour = tint > .93 ? vec3(.76, .86, 1.) : mix(vec3(1., .61, .34), vec3(1., .84, .63), tint);
            colour = mix(vec3(1., .73, .49), colour, detail);
            colour = mix(colour, vec3(.70, .77, 1.), haze * .27);
            totalEmissiveRadiance += colour * energy * mix(1., .43, haze) * trim;
            totalEmissiveRadiance += vec3(.030, .025, .021) * slab * detail * (1. - .55 * haze);
          }
        #else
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
          float para = 1. - smoothstep(.55, .55 + max(we, .35), e), inner = smoothstep(.7, 1.1, e) * (1. - smoothstep(1.1, 2.4, e));
          vec2 gc = floor(q / 5.5), gf = fract(q / 5.5), gw = fwidth(q / 5.5) + 1e-3;
          float hv = step(.6, hh(gc + vSeed * 3.)) * box1(.15, .8, gf.x, gw.x) * box1(.2, .72, gf.y, gw.y) * step(3., e);
          float roofPx = max(fwidth(q.x), fwidth(q.y));
          float grav = 1. + (.3 * hh(floor(q * 1.3) + vSeed) - .15) * (1. - smoothstep(.3, .8, roofPx));
          hv *= 1. - smoothstep(.2, .48, max(gw.x, gw.y));
          diffuseColor.rgb *= .27 * grav * (1. + .6 * para - .35 * inner + .5 * hv);
          float roofDetail = 1. - smoothstep(.9, 3., roofPx);
          totalEmissiveRadiance += uSkyAmb * vec3(1.16, 1.08, .76) * (.006 + roofDetail * .074 * para + .056 * hv) * grav;
        } else if (abs(vNl.y) < .6) {
          float along, face;
          if (vShp.z > .5) { vec2 c = vLoc.xz - vSz.xz * .5; along = (atan(c.y, c.x) + 3.1416) * (vSz.x + vSz.z) * .25 + 4096.; face = 0.; }
          else { vec2 tn = normalize(vec2(-vNl.z, vNl.x) + 1e-5); along = dot(vLoc.xz, tn) + 4096.; face = floor((atan(vNl.z, vNl.x) + 3.1416) / .7854 + .5); }
          vec3 Tv = normalize(cross(Uv, Nv));
          float aX = dFdx(along), aY = dFdy(along), bX = -dot(dFdx(vViewPosition), Tv), bY = -dot(dFdy(vViewPosition), Tv);
          Tv *= (abs(bX) > abs(bY) ? aX * bX : aY * bY) < 0. ? -1. : 1.;
          vec3 rdL = vec3(dot(rdV, Tv), dot(rdV, Uv), -dot(rdV, Nv));
          float floorFootprint = max(fwidth(hY), .01);
          float surface = 1. - smoothstep(.45, 1.45, max(fwidth(along), floorFootprint));
          float pn = 1. + (.28 * hh(floor(vec2(along / 1.5, hY / 1.5)) + vSeed * 7.) - .14) * surface;
          float head = vSz.y - vLoc.y;
          float edgeDetail = 1. - smoothstep(.7, 2.7, floorFootprint);
          float street = smoothstep(.06, .22, dot(lamp, vec3(.33)));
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
            float top = box1(1.3, vSz.y + 2., head, floorFootprint);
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
            float temperature = hh(vec2(seg * .37 + vSeed * 5., ten + 7.));
            vec3 lc = pod ? vec3(1., .82, .6) : mix(vec3(1.16, .79, .48), vec3(.80, 1.02, 1.20), smoothstep(.48, .86, temperature));
            float bright = (.6 + .8 * blk) * (.9 + .2 * hh(vec2(floor(along / 4.5), fi + vSeed)));
            float blind = step(.85, hh(vec2(seg * 2.1 + vSeed, ten * 1.3 + 5.)));
            float ax = along / 1.5, wa = fwidth(ax);
            float mull = joint(ax, .075, wa);
            float slab = joint(gy - .19, .055, wy);
            float det = smoothstep(2.5, 7., rowPx);
            vec3 inr = room(vec2(mod(along + face * 37., 9.), fy * flH), rdL, vec3(9., flH - .35, 9.), vSeed + seg);
            float curtain = blind * box1(.10, .58, fract(ax), wa);
            inr = mix(inr * 1.28 + .36, vec3(.63 + .22 * fy), curtain);
            vec3 litE = lc * lit * bright * mix(vec3(.88), inr, det) * glass * (1. - mull * .52);
            float Fg = .12 + .88 * pow(1. - clamp(dot(-rdV, Nv), 0., 1.), 5.);
            vec3 refl = skyR(Rw) * Fg * tint * glass * (1. - lit * .6) * (.85 + .3 * hh(vec2(fi, vSeed))) * 2. + uSkyAmb * .012 * mull;
            float grille = joint(along / 2.8, .12, fwidth(along / 2.8));
            vec3 mechE = mech * box1(.29, .72, fy, wy) * (uSkyAmb * (.06 + .15 * grille) + lc * mechLit * .34);
            vec3 avgE = (pod ? vec3(1., .82, .6) : vec3(.96, .8, .66)) * occ * .72 * .85 * .77 * .82;
            float sRow = smoothstep(.7, 1.6, rowPx);
            vec3 blurredReflection = skyR(Rw) * Fg * tint * .76 * (1. - occ * .6) * 2.;
            totalEmissiveRadiance += (mix(avgE, litE + mechE, sRow) * uGlow * 1.05 + mix(blurredReflection, refl, sRow)) * top;
            totalEmissiveRadiance += lamp * up * .35 * (1. - glass * .6);
            if (uFlood.w > 0.) { float fh = hY - 23.; float fl = smoothstep(-1., 3., fh) * exp(-max(fh, 0.) / uFlood.w) * (.62 + .38 * pow(abs(cos(along / 5.5 * 3.1416)), 2.)); totalEmissiveRadiance += uFlood.rgb * fl * (1. - .35 * glass); }
            diffuseColor.rgb *= mix(pn, .55, glass * top) * foot * (1. - max(slab * .35, mech * sRow * .38));
            totalEmissiveRadiance += uSkyAmb * (.071 * slab + .065 * mull * glass) * top;
            float trim = box1(.18, .93, head, floorFootprint);
            totalEmissiveRadiance += trim * edgeDetail * (uSkyAmb * .094 + vec3(.09, .068, .04) * step(.76, vSeed));
            if (y0 < .5 && hY < 6.) {
              float canopy = box1(3.85, 4.58, hY, floorFootprint);
              totalEmissiveRadiance += vec3(1., .61, .28) * canopy * (pod ? 1. : street) * uGlow * 1.7 * edgeDetail;
            }
            if (pod) {
              float shopW = 6. + 2. * hh(vec2(vSeed, 9.)), sx = floor(along / shopW), sf = fract(along / shopW);
              float shopOn = step(.25, hh(vec2(sx, vSeed * 5.)));
              float win = box1(.08, .92, sf, fwidth(along / shopW)) * box1(.4, 4.2, hY, fwidth(hY));
              vec3 sc = hh(vec2(sx, 3.)) > .88 ? vec3(1., .45, .6) : vec3(1., .72, .42);
              totalEmissiveRadiance += sc * win * shopOn * uGlow * 3.2 * (1. - .4 * (1. - smoothstep(1., 3., 1. / max(fwidth(along / shopW), 1e-4))));
            }
          } else if (st == 5) {
            // 斜切冠的侧面边线沿实际顶面走，普通楼冠沿水平檐口走。
            float crownTop = vShp.w < 0. ? vSz.y * (.3 + .7 * vLoc.x / vSz.x) : vSz.y;
            float crownEdge = crownTop - vLoc.y;
            float fwY = max(fwidth(crownEdge), .01);
            float rim = box1(.15, 1.2, crownEdge, fwY) * (1. - smoothstep(2., 8., fwY));
            float fins = joint(along / 3.6, .11, fwidth(along / 3.6)) * edgeDetail;
            totalEmissiveRadiance += vec3(1., .85, .69) * (rim * .37 + fins * .028)
              + uSkyAmb * (.018 + .025 * fr) * hg + skyR(Rw) * F * .38;
            diffuseColor.rgb *= .6;
          } else if (st == 7) {
            float lv = line1(hY / .35, .12, fwidth(hY / .35)) * (1. - smoothstep(.3, 1., fwidth(hY / .35)));
            float rim = box1(.15, .72, head, floorFootprint) * edgeDetail;
            totalEmissiveRadiance += uSkyAmb * ((.021 + .03 * fr + .056 * lv) * hg + rim * .065);
            diffuseColor.rgb *= .7;
          } else {
            bool tong = st == 8, estate = st == 9;
            float bay = tong ? 1.85 : estate ? 2.65 : 2.4;
            float flH = estate ? 2.9 : 3.1, g0 = y0 > .5 ? .6 : (st == 3 || tong ? 4.8 : 3.4);
            float gx = along / bay, gy = (vLoc.y - g0) / flH;
            vec2 cell = floor(vec2(gx, gy)), f = fract(vec2(gx, gy));
            float nf = floor((vSz.y - g0 - 1.4) / flH);
            float inside = step(0., gy) * step(cell.y, nf - 1.);
            vec4 R = tong || estate ? vec4(.30, .68, .19, .87) : vec4(.24, .76, .3, .78);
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
            vec3 wc = mix(kTemp(tc * mix(.85, .3, sleepy)), vec3(.79, .97, 1.17), smoothstep(.74, .98, tc) * (1. - sleepy));
            if (estate && di == 2 && tc > .58) wc = mix(wc, vec3(.63, .82, 1.), .82);
            float curtain = step(.6, hh(cell * vec2(3.1, .7) + vSeed * 11.));
            float tv = (1. - curtain) * step(.93, hh(cell * vec2(.9, 5.3) + vSeed * 2.));
            vec3 inr = room(vec2(f.x * bay, f.y * flH), rdL, vec3(bay, flH - .25, 4.2), hh(cell + vSeed));
            float drape = curtain * box1(R.x, mix(R.x, R.y, .56), f.x, wx);
            vec3 nearC = mix(inr * 1.46 + .38, vec3(.72 + .23 * f.y), drape);
            nearC = mix(nearC, vec3(.49, .69, 1.16) / max(wc, vec3(.4)), tv * .68);
            vec3 avgC = estate && di == 2 ? vec3(.87, .81, .71) : vec3(1., .7, .44);
            float cpx = min(1. / max(wx, 1e-4), 1. / max(wy, 1e-4)), rowPx = 1. / max(wy, 1e-4);
            float sShape = smoothstep(1.6, 3.2, cpx), sRow = smoothstep(.5, 1.2, rowPx) * smoothstep(.42, .9, cpx);
            float frame = joint(gx - (R.x + R.y) * .5, .035, wx);
            vec3 near = wc * on * b * m * nearC * (1. - .30 * frame);
            vec3 mid = wc * on * b * area * mix(1.5, 1.74, sRow);
            vec3 far = avgC * occR * .64 * area * 1.5;
            totalEmissiveRadiance += mix(mix(far, mid, sRow), near, sShape) * uGlow * inside;
            totalEmissiveRadiance += skyR(Rw) * F * m * (1. - on) * inside * sShape * .9;
            float seam = joint(gy, .075, wy);
            float wall = pn * (1. - .3 * seam);
            diffuseColor.rgb *= (1. - m * sShape * .25 * inside) * wall * foot;
            totalEmissiveRadiance += uSkyAmb * (.006 + .03 * fr) * hg * .8 * wall * foot + lamp * up * .5 * wall;
            float surround = box1(R.x - .055, R.y + .055, f.x, wx) * box1(R.z - .06, R.w + .06, f.y, wy) - m;
            float parapet = box1(.25, .97, head, floorFootprint) * edgeDetail;
            totalEmissiveRadiance += uSkyAmb * (.065 * seam + .069 * parapet + .086 * (surround + frame * m * .34) * inside * sShape);
            if (tong || estate) {
              float module = hh(vec2(floor((cell.x + face * 7.) / 3.), vSeed));
              vec3 plaster = mix(vec3(.47, .43, .40), vec3(.26, .43, .44), module);
              float propK = hh(cell + vec2(face, vSeed) * 6.);
              float ac = step(.66, propK) * box1(.68, .96, f.x, wx) * box1(.12, .32, f.y, wy);
              float vent = ac * line1(f.y * 36., .18, wy * 36.);
              float rack = step(.78, propK) * box1(.04, .95, f.x, wx) * box1(.69, .74, f.y, wy);
              float laundry = step(.83, propK) * box1(.05, .28, f.x, wx) * box1(.35, .69, f.y, wy);
              float dim = sShape * inside;
              float column = box1(.07, .15, fract(gx / 3.), wx / 3.) * (1. - m);
              totalEmissiveRadiance += plaster * (.025 + .021 * foot) * (1. - m * .83) * wall;
              float ledge = box1(.02, .13, f.y, wy) * (1. - smoothstep(.24, .62, wy));
              totalEmissiveRadiance += vec3(.029, .035, .04) * ledge * inside;
              totalEmissiveRadiance += dim * (vec3(.09,.085,.076) * ac * (1. - .63 * vent)
                    + vec3(.022,.028,.036) * (column + rack)
                    + vec3(.095,.067,.058) * laundry);
            }
            if (y0 < .5 && hY < 4.8) {
              float shopW = 5. + 3. * hh(vec2(vSeed, 9.)), sx = floor(along / shopW), sf = fract(along / shopW), sw = fwidth(along / shopW);
              float shopOn = step(.35, hh(vec2(sx, vSeed * 5.))) * (tong ? .22 + .64 * street : street);
              float win = box1(.06, .94, sf, sw) * box1(.3, 3.3, hY, fwidth(hY));
              float sg = box1(3.65, 4.35, hY, fwidth(hY)) * box1(.12, .88, sf, sw) * step(.45, hh(vec2(sx, 7.)));
              float awning = box1(3.35, 4.04, hY, floorFootprint) * edgeDetail;
              float sk = hh(vec2(sx, 8.));
              vec3 signC = sk < .3 ? vec3(1., .25, .2) : sk < .55 ? vec3(.2, .85, .8) : sk < .8 ? vec3(1., .66, .2) : vec3(.95, .95, 1.);
              totalEmissiveRadiance += (kTemp(.2 + .5 * hh(vec2(sx, 4.))) * win * (.7 + .3 * smoothstep(.3, 3.3, hY)) + signC * sg * (tong ? .26 : .7)) * shopOn * uGlow * 2.4;
              totalEmissiveRadiance += vec3(1., .62, .29) * awning * (st == 3 || tong ? .43 + .57 * street : street) * uGlow * 1.75;
            }
          }
        }
        #endif
      }`).replace('#include <opaque_fragment>', `
        #ifdef HARBOUR_WINDOWS
          float haze = clamp(vShp.w, 0., 1.);
          float tone = hh(vec2(vSeed, 4.6));
          float skySide = max(vNl.z, 0.) * .35 + max(-vNl.x, 0.) * .18;
          float topLight = smoothstep(.75, 1., vLoc.y / vSz.y);
          float wall = mix(.019, .048, tone) * (.65 + skySide + .22 * topLight);
          if (vNl.y > .5) wall *= 1.46;
          vec3 wallTint = mix(vec3(.93, .87, .83), vec3(.64, .76, 1.), max(haze, tone * .55));
          outgoingLight = totalEmissiveRadiance + wallTint * wall * mix(1., .51, haze);
        #endif
        if (uSnow > 0. || uWinterFrost > 0.) {
          float upSnow = smoothstep(.25, .91, (vec4(normal, 0.) * viewMatrix).y);
          float lipSnow = smoothstep(.973, .999, vLoc.y / max(.05, vSz.y)) * .13;
          float dustSnow = snowPatch(vWP.xz) * (upSnow * uSnow + lipSnow * (uSnow + uWinterFrost));
          outgoingLight = mix(outgoingLight, snowTint(lampAt(vWP.xz)), dustSnow);
        }
        #include <opaque_fragment>`);
  };
  return m;
}
/** 带窗立面的盒子（非实例化）：不参与静态合批，保持局部坐标 */
export function fbox(w, h, d, opts, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facade({ ...opts, size: [w, h, d] }));
  m.position.set(x, y + h / 2, z); m.userData.dynamic = true; return m;
}
