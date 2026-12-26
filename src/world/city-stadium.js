// 中央体育场（城市地标，v8）：全城最亮的一颗宝石
// v8（用户：“中间球场感觉有点不炫酷”）：
//   ① 比赛进行中：高饱和条纹草皮 + 白线，看台被场灯照亮（观众衣色噪声），看台里散落手机闪光；
//   ② 碗口光穹：一只加色半球体，碗口上方的空气被场灯照成柔和冷白；顶棚内沿一圈环形场灯；
//   ③ 外立面 = 发光膜（菱形 LED 膜单元，冷白偏青、缓慢呼吸）；链上事件时一道彩色波沿立面绕场（金 = 进球 / 大额，青 = 跨链）；
//      顶棚外沿一条细亮光带；
//   ④ 体育场自己不再铺暗色圆盘，广场由 cbd.js 的 plaza 负责（v8 缩小约 40%，浅色石材 + 放射树阵 + 水景），
//      并通过 STADIUM_U 读取立面颜色波，让广场上的反光跟着变色。
// 亮度原则：体育场本体和它上方的光是全城最亮的单体，但不能把周边城市洗白（克制、高级，不刺眼）。
import * as THREE from 'three';
import { C, rng, canvas, tex, neon, glowTex, signTex, disk, torus } from './kit.js';
import { createPlayers } from '../render/players.js';
import { snowCover, winterFrost } from './snow-cover.js';
import { HFOG_GLSL, fogDensity } from './atmos.js';

const SX = 1.45; // 椭圆：圆形车削后沿 x 拉伸
/** 共享给广场铺装的体育场状态：出块心跳、颜色波（年龄 / 颜色 / 强度） */
export const STADIUM_U = { uBeat: { value: 0 }, uWave: { value: new THREE.Vector4(-1, 0, 0, 0) }, uWaveC: { value: new THREE.Color(C.gold) } };
const WAVE_COLS = [new THREE.Color('#ffa625'), new THREE.Color('#2fd8ff')]; // v8.1：更饱和，泛光后仍是金 / 青，不会褪成白

/** 草皮（v8）：高饱和条纹（20 条剪草纹）+ 白线；返回颜色贴图 */
function pitchTex() {
  const W = 1400, H = 950, [c, g] = canvas(W, H), s = W / 112, X = (x) => (x + 56) * s, Z = (z) => (z + 38) * s;
  g.fillStyle = '#1d6b27'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#34a842' : '#2b9437'; g.fillRect(X(-52.5) + i * 105 * s / 20, Z(-34), 105 * s / 20 + 1, 68 * s); }
  // 球门区、中圈附近略磨损（更真实）
  const wear = (x, z, r) => { const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * s); gr.addColorStop(0, 'rgba(120,140,70,.22)'); gr.addColorStop(1, 'rgba(120,140,70,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  wear(-50, 0, 9); wear(50, 0, 9); wear(0, 0, 12);
  g.strokeStyle = 'rgba(235,245,235,.62)'; g.lineWidth = .24 * s; // 草皮整体 ×2 提亮，白线不能更亮（否则远看泛光糊成一片）
  g.strokeRect(X(-52.5), Z(-34), 105 * s, 68 * s);
  g.beginPath(); g.moveTo(X(0), Z(-34)); g.lineTo(X(0), Z(34)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 9.15 * s, 0, 7); g.stroke();
  for (const k of [-1, 1]) {
    g.strokeRect(Math.min(X(k * 52.5), X(k * 36)), Z(-20.16), 16.5 * s, 40.32 * s); g.strokeRect(Math.min(X(k * 52.5), X(k * 47)), Z(-9.16), 5.5 * s, 18.32 * s);
    g.beginPath(); g.arc(X(k * 41.5), Z(0), 9.15 * s, k > 0 ? Math.PI * .7 : -Math.PI * .3, k > 0 ? Math.PI * 1.3 : Math.PI * .3); g.stroke();
  }
  return tex(c, true);
}
function ledTex() {
  const [c, g] = canvas(4096, 96);
  function draw(extra, transfers = []) {
    g.fillStyle = '#02060c'; g.fillRect(0, 0, 4096, 96);
    const items = [['ARC NIGHT MATCH', '#7fe3ff'], ['LIVE USDC', '#f2f5fb'], ['ARC', '#ffd166']];
    if (transfers.length) items.splice(0, items.length, ...transfers.map(text => [text, '#f2f5fb']));
    if (extra) items.push([extra, '#ffc979']);
    let x = 20; g.textBaseline = 'middle'; g.font = '800 54px -apple-system,"PingFang SC",sans-serif';
    for (let k = 0; x < 4096; k++) { const [t, col] = items[k % items.length]; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.fillText(t, x, 50); x += g.measureText(t).width + 70; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText('•', x - 45, 50); }
  }
  draw();
  const t = tex(c); t.userData.draw = draw; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
}
/** 带高度雾的不透明着色器材质（片元里写 col，雾按全局高度雾公式混合） */
function fogMat(frag, uniforms = {}, opts = {}) {
  return new THREE.ShaderMaterial({ fog: true, ...opts,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, uniforms]),
    vertexShader: `varying vec3 vP; varying vec3 vNo;
      #include <fog_pars_vertex>
      void main(){ vP = position; vNo = normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vP; varying vec3 vNo;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      #include <fog_pars_fragment>
      ${frag}` });
}

/** 发光膜外立面（v8）：菱形 LED 膜单元，冷白偏青、缓慢呼吸；链上事件时一道彩色波绕场；底部 4 米是暖光的首层大厅玻璃 */
const SKIN_FRAG = `uniform float uT, uK; uniform vec4 uWave; uniform vec3 uWaveC;
  void main(){
    float a = atan(vP.z, vP.x);
    float u = (a / 6.2832 + .5) * 104., v = vP.y / 4.4;
    vec2 s = vec2(u + v, u - v) * .5, id = floor(s), f = fract(s);
    float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)), fw = fwidth(s.x) + fwidth(s.y);
    float cell = smoothstep(.035, .035 + fw, e), pill = .74 + .26 * smoothstep(0., .32, e);
    float far = smoothstep(.2, .55, fw);
    float r = hh(id);
    float breath = .84 + .16 * sin(uT * .8 + r * 1.3 + a * 1.5);
    vec3 col = mix(vec3(.56, .82, 1.), vec3(.8, .93, 1.), r * r) * breath;
    float d = abs(atan(vP.x, -vP.z)) / 3.1416, age = uWave.x, fr = age / (uWave.y * .6);
    float w = exp(-pow((d - fr) / .07, 2.)) * 1.4 + step(d, fr) * exp(-(fr - d) * 2.6) * .95;
    w *= uWave.z * (1. - smoothstep(.62 * uWave.y, uWave.y, age)) * step(0., age);
    col = mix(col, uWaveC * 1.7, clamp(w, 0., 1.)) * (1. + .8 * clamp(w - .6, 0., 1.));
    col *= mix(cell * pill, .8, far);
    float ga = fract(a * 84.8 / 5. / 1.), gw = fwidth(a * 84.8 / 5.);
    float hall = 1. - smoothstep(3.9, 4.3, vP.y);
    vec3 hc = vec3(1., .78, .52) * .55 * mix(smoothstep(.0, .06 + gw, ga) * (1. - smoothstep(.9 - gw, .96, ga)), .85, smoothstep(.3, .8, gw));
    // 近景：单元内有灯腔、膜面缝线和钢框，逐格明暗不同；首层大厅透出楼板和人影。远处不生效
    float near = 1. - smoothstep(.05, .15, fw);
    if (near > 0.) {
      float up = (f.x + 1. - f.y) * .5, side = f.x + f.y - 1.;
      float lamp = exp(-up * up * 7.) * .75 + exp(-(1. - up) * (1. - up) * 20.) * .22 + .16;
      float weave = .93 + .07 * sin((f.x - f.y) * 150.) * (1. - smoothstep(.004, .012, fw));
      float seam = smoothstep(.0, .012 + fw * .5, abs(side));
      vec3 cellCol = mix(vec3(.30, .56, .92), vec3(.78, .90, 1.), lamp) * lamp * (.55 + .6 * r) * weave * mix(.72, 1., seam);
      cellCol += uWaveC * clamp(w, 0., 1.) * .8;
      float frame = 1. - smoothstep(.055, .055 + fw, e), ridge = 1. - smoothstep(0., .022 + fw, e);
      vec3 steel = vec3(.045, .052, .065) + vec3(.16, .19, .24) * ridge * (.35 + .65 * smoothstep(4., 26., vP.y));
      col = mix(col, mix(cellCol, steel, frame), near);
      float hx = a * 84.8, hy = vP.y;
      float person = hh(vec2(floor(hx / 1.3), 3.)) < .38 ? 1. : 0.;
      vec2 q = vec2((fract(hx / 1.3) - .5) * 1.3, hy - .7);
      float body = max(1. - smoothstep(.10, .13, length(q - vec2(0., 1.55))), (1. - smoothstep(.2, .24, abs(q.x))) * (1. - smoothstep(1.36, 1.42, q.y)));
      float glassy = .45 + .55 * smoothstep(.6, 3.6, hy) + .5 * exp(-abs(hy - 3.3) * 6.);
      hc = mix(hc, hc * glassy * (1. - .8 * body * person) * (.7 + .5 * hh(vec2(floor(ga * 84.8 + a * 17.), 9.)) * .5), near);
    }
    col = mix(col, hc, hall) * step(.6, vP.y);
    col *= 1. - .85 * smoothstep(29.6, 30.1, vP.y);
    gl_FragColor = vec4(col * uK, 1.);
    #include <fog_fragment>
  }`;
/** 看台（v8）：被场灯照亮的观众——座位级的衣色噪声，远处退化成平均暖灰；外圈背墙是暗的 */
const BOWL_FRAG = `uniform float uK;
  void main(){
    float a = atan(vP.z, vP.x), rr = length(vP.xz);
    vec3 col;
    if (rr > 77.3) col = vec3(.01, .012, .018);
    else {
      float tier = floor((vP.y - 1.4) / 2.1), seatU = (a + 3.1416) * rr / .6;
      vec2 sid = vec2(floor(seatU), floor((rr - 50.) / 1.4) + tier * 3.);
      float p = hh(sid), q = hh(sid + 5.3);
      bool euro = a > .35 && a < .95;
      vec3 cl = p < .14 ? vec3(.05, .06, .08) : euro ? (q < .55 ? vec3(.2, .4, 1.) : vec3(1., .78, .3))
              : p < .3 ? vec3(.15, .7, .62) : p < .45 ? vec3(1., .5, .16) : p < .58 ? vec3(.95) : mix(vec3(.3, .26, .22), vec3(.6, .54, .48), q);
      float fw = fwidth(seatU);
      vec3 avg = euro ? vec3(.38, .45, .7) : vec3(.42, .42, .4);
      col = mix(cl * (.75 + .25 * q), avg, smoothstep(.35, 1.1, fw));
      float fy = fract((vP.y - 1.4) / 2.1), lw = fwidth((vP.y - 1.4) / 2.1);
      // 近景：立面上按座位画坐着的人（前后两排），踏面是混凝土。远处仍是衣色噪声
      float near = 1. - smoothstep(.10, .28, fw);
      if (near > 0.) {
        vec3 face = normalize(cross(dFdx(vP), dFdy(vP)));
        vec3 crowd = vec3(.10, .11, .13) * (.6 + .6 * fy);
        if (abs(face.y) > .5) crowd = vec3(.17, .17, .18) * (.7 + .3 * hh(floor(vP.xz * 3.)));
        else for (int k = 0; k < 2; k++) {
          float back = k == 0 ? 1. : 0., su = seatU + back * .5;
          vec2 cid = vec2(floor(su), tier * 7. + back * 3.);
          float h1 = hh(cid), h2 = hh(cid + 5.3), h3 = hh(cid + 11.7);
          vec2 q = vec2((fract(su) - .5) * .6 + (h2 - .5) * .10, fy * 2.1 - back * .72 - (h1 - .5) * .12);
          float aa = fwidth(vP.y) + .012;
          // 座椅靠背
          float chair = (1. - smoothstep(.22, .22 + aa, abs(q.x))) * step(.12, q.y) * (1. - smoothstep(.62, .62 + aa, q.y));
          crowd = mix(crowd, vec3(.05, .09, .17), chair);
          if (h1 < .1) continue;
          vec3 cloth = h3 < .20 ? vec3(.05, .055, .07) : h3 < .36 ? vec3(.10, .13, .22) : h3 < .5 ? vec3(.30, .28, .25) : h3 < .62 ? vec3(.55, .54, .52) : h3 < .74 ? vec3(.08, .34, .32) : h3 < .86 ? vec3(.52, .24, .08) : vec3(.30, .07, .07);
          if (euro) cloth = h3 < .55 ? vec3(.08, .15, .44) : vec3(.58, .42, .12);
          vec3 skinTone = mix(vec3(.62, .42, .31), vec3(.24, .14, .09), h2 * h2);
          float wide = .205 - .10 * smoothstep(.62, .86, q.y);
          float torso = (1. - smoothstep(wide, wide + aa, abs(q.x))) * step(.05, q.y) * (1. - smoothstep(.84, .84 + aa, q.y));
          vec2 hd = (q - vec2(0., .98)) / vec2(.088, .118);
          float head = 1. - smoothstep(1., 1. + aa * 9., length(hd));
          float roundness = .62 + .38 * (1. - abs(q.x) / .22);
          crowd = mix(crowd, cloth * roundness * (.55 + .55 * smoothstep(.1, .85, q.y)), torso);
          crowd = mix(crowd, hd.y > .25 + .3 * h1 ? mix(vec3(.02, .017, .015), vec3(.2, .13, .07), step(.8, h2)) : skinTone * (.8 + .3 * hd.x), head);
        }
        col = mix(col, crowd * 1.55, near); lw += near * 9.;
      }
      col += vec3(.5, .55, .6) * (1. - smoothstep(0., .05 + lw, fy)) * .5 * (1. - near);
      col *= uK;
    }
    gl_FragColor = vec4(col, 1.);
    #include <fog_fragment>
  }`;
/** 顶棚上表面（v8）：深色膜面 + 内沿被场内灯光照亮的一圈 + 放射状的结构肋（鸟瞰时像宝石的切面） */
const ROOF_FRAG = `uniform float uK, uSnow, uWinterFrost;
  void main(){
    float a = atan(vP.z, vP.x), rr = length(vP.xz);
    float n = (a / 6.2832 + .5) * 72., rib = 1. - smoothstep(0., .06 + fwidth(n) * 1.2, min(fract(n), 1. - fract(n)));
    float inner = exp(-(rr - 60.) / 5.);
    vec3 col = vec3(.022, .028, .04) + vec3(.55, .66, .82) * (inner * .32 + rib * .1 * (1. - (rr - 60.) / 26.));
    if (vNo.y > .3 && vP.y > 28.) {
      float drift = .72 + .16 * sin(a * 24. + rr * .32) + .12 * sin(a * 63. - rr * .23);
      col = mix(col, vec3(.43, .49, .58) + rib * .07, drift * (uSnow * .8 + uWinterFrost * .22));
    }
    if (vNo.y < 0.) col = vec3(.5, .6, .78) * .16;
    gl_FragColor = vec4(col * uK, 1.);
    #include <fog_fragment>
  }`;

/** players：是否挂载真实关节球员（只在进场推进时挂载；远景鸟瞰里球员不到一个像素） */
export function buildStadium() {
  const group = new THREE.Group(), dyn = new THREE.Group(); dyn.userData.dynamic = true; group.add(dyn);
  const r = rng(11);
  const keep = (m) => { m.userData.dynamic = true; return m; }; // 着色器网格不参与合批（片元里用局部坐标）
  // 草皮：不受光照的高饱和草色（场灯下的转播色），白线随草皮一起亮
  const pitchMat = new THREE.MeshBasicMaterial({ map: pitchTex(), color: new THREE.Color(1, 1, 1), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // 贴近地面时压住远景用的双倍亮度，并加草叶明暗；离地 22 米以上与原画面一致
  const pitchLow = { value: 0 };
  pitchMat.onBeforeCompile = shader => {
    shader.uniforms.uPitchLow = pitchLow;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vPitch;\nvoid main() {\n  vPitch = position.xy;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec2 vPitch; uniform float uPitchLow;
      float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(ph(i), ph(i + vec2(1., 0.)), f.x), mix(ph(i + vec2(0., 1.)), ph(i + 1.), f.x), f.y); }
      void main() {`).replace('#include <map_fragment>', `#include <map_fragment>
      // 远看也压成真草的深绿，与场内草皮一致，飞近时不会突然变色
      vec3 far = mix(vec3(1.15, .33, .62), vec3(.42), smoothstep(.1, .45, diffuseColor.r)); // 白线只压亮度，不染色
      if (uPitchLow > .001) {
        float px = length(fwidth(vPitch));
        float blade = mix(pn(vPitch * vec2(46., 15.)), .5, smoothstep(.02, .07, px)), clump = mix(pn(vPitch * 5.), .5, smoothstep(.1, .4, px));
        vec3 grass = diffuseColor.rgb, grey = vec3(dot(grass, vec3(.3, .6, .1)));
        grass = mix(grey, grass, .72) * vec3(.95, .80, .74) * (.17 + .21 * blade + .14 * clump + .08 * pn(vPitch * .22));
        diffuseColor.rgb = mix(diffuseColor.rgb * far, grass, uPitchLow);
      } else diffuseColor.rgb *= far;`);
  };
  pitchMat.customProgramCacheKey = () => 'city-pitch-4';
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(112, 76), pitchMat);
  // 草皮为避免远处闪烁垫高了 1.6 米，镜头贴地时降到路面高度，车辆才不会陷进草里
  const settle = (mesh, high, low) => { mesh.onBeforeRender = (renderer, scene, view) => {
    pitchLow.value = 1 - THREE.MathUtils.smoothstep(view.position.y, 8, 22);
    mesh.matrixWorld.elements[13] = group.matrixWorld.elements[13] + high + (low - high) * pitchLow.value;
  }; };
  settle(pitch, 1.6, .62);
  pitch.rotation.x = -Math.PI / 2; pitch.position.y = 1.6; group.add(keep(pitch)); // 地面在 .4、广场铺装在 .55、草皮外圈在 1.0：远看深度精度约 0.2 米，层间距要大于它（否则 z-fighting 出放射状碎纹）
  const apron = new THREE.Mesh(disk(51, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color('#1d5a26').multiplyScalar(.55) }));
  apron.rotation.x = -Math.PI / 2; apron.scale.set(SX, 1, 1); apron.position.y = 1; settle(apron, 1, .57); group.add(keep(apron));
  // 阶梯看台（车削后拉成椭圆）
  const prof = [new THREE.Vector2(50, 0), new THREE.Vector2(50, 1.4)];
  for (let i = 0; i < 9; i++) { const rr = 50 + i * 2.8, y = 1.4 + i * 2.1; prof.push(new THREE.Vector2(rr + 2.8, y), new THREE.Vector2(rr + 2.8, y + 2.1)); }
  prof.push(new THREE.Vector2(77.5, 22), new THREE.Vector2(80, 22), new THREE.Vector2(80, 0));
  const bowlM = fogMat(BOWL_FRAG, { uK: { value: .42 } }, { side: THREE.DoubleSide });
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), bowlM); bowl.scale.set(SX, 1, 1); group.add(keep(bowl));
  // 发光膜外立面：鼓起的车削曲面（底 80 → 腰 85 → 顶沿 85，接顶棚外缘）
  const skinP = [[80, 0], [82.4, 4], [84, 9.5], [84.9, 15.5], [85.1, 21], [84.8, 26.5], [85.2, 30.7]].map(([x, y]) => new THREE.Vector2(x, y));
  const skinM = fogMat(SKIN_FRAG, { uT: { value: 0 }, uK: { value: .8 } });
  Object.assign(skinM.uniforms, { uWave: STADIUM_U.uWave, uWaveC: STADIUM_U.uWaveC });
  const skin = new THREE.Mesh(new THREE.LatheGeometry(skinP, 160), skinM); skin.scale.set(SX, 1, 1); group.add(keep(skin));
  // 顶棚（中间开口）
  const roofP = [[60, 27], [85.4, 30.8], [85.4, 32], [60, 28.2]].map(([x, y]) => new THREE.Vector2(x, y));
  const roofM = fogMat(ROOF_FRAG, { uK: { value: 1 } }, { side: THREE.DoubleSide });
  Object.assign(roofM.uniforms, { uSnow: snowCover, uWinterFrost: winterFrost });
  const roof = new THREE.Mesh(new THREE.LatheGeometry(roofP, 160), roofM); roof.scale.set(SX, 1, 1); group.add(keep(roof));
  // 顶棚内沿灯带：一圈低强度暖白
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(60.2, 60.2, .9, 160, 1, true), new THREE.MeshStandardMaterial({ color: '#2a3550', emissive: '#e6eeff', emissiveIntensity: .64, side: THREE.DoubleSide, roughness: .4 }));
  lip.scale.set(SX, 1, 1); lip.position.y = 27.9; group.add(lip);
  // 顶棚外沿一条细亮光带（v8：外移到 r 85.6，略粗）
  const rimLight = new THREE.Mesh(torus(85.6, .32, 6, 240), neon('#e4f2ff', 2).clone()); rimLight.rotation.x = Math.PI / 2; rimLight.scale.set(SX, 1, 1); rimLight.position.y = 32.1; group.add(rimLight);
  const led = ledTex();
  const ledRing = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 3.4, 128, 1, true), new THREE.MeshBasicMaterial({ map: led, color: new THREE.Color(1, 1, 1).multiplyScalar(1.35), side: THREE.FrontSide }));
  ledRing.scale.set(SX, 1, 1); ledRing.position.y = 25.6; ledRing.userData.dynamic = true; dyn.add(ledRing);
  // 内侧面：贴图水平翻转，从看台内部看文字也是正的
  const ledIn = led.clone(); delete ledIn.userData.draw; ledIn.repeat.x = -1; ledIn.wrapS = THREE.RepeatWrapping; led.wrapS = THREE.RepeatWrapping;
  const ledInner = new THREE.Mesh(ledRing.geometry, new THREE.MeshBasicMaterial({ map: ledIn, color: ledRing.material.color.clone(), side: THREE.BackSide }));
  ledInner.scale.copy(ledRing.scale); ledInner.position.copy(ledRing.position); ledInner.userData.dynamic = true; dyn.add(ledInner);
  // 比分大屏（北端，面向城市中心镜头）
  const sb = signTex([{ text: 'ARC NIGHT MATCH', font: '800 92px -apple-system,"PingFang SC",sans-serif', y: 100, color: '#f2f5fb' }, { text: "LIVE USDC", font: '600 46px ui-monospace,Menlo,monospace', y: 196, color: '#7fe3ff' }], { w: 1400, h: 280, border: '#7fe3ff' });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(42, 8.4), new THREE.MeshBasicMaterial({ map: sb, color: new THREE.Color(1, 1, 1).multiplyScalar(1.25) }));
  board.position.set(0, 36.5, -64); board.rotation.x = -0.25; group.add(board);
  const bt = (x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 8.4), neon(x < 0 ? C.teal : C.orange, 2.4)); m.position.set(x, 36.5, -63.95); m.rotation.x = -0.25; return m; };
  group.add(bt(-22.2), bt(22.2));
  // 四座灯塔（v8：加高到 60 米，灯头加大；光晕并入下面的点光，不再单独用精灵）
  const MASTS = [0.62, Math.PI - 0.62, Math.PI + 0.62, -0.62].map((a) => [Math.cos(a) * 90 * SX, Math.sin(a) * 90]);
  const mastM = new THREE.MeshStandardMaterial({ color: '#2a3142', metalness: .6, roughness: .4 });
  for (const [x, z] of MASTS) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.5, 60, 8), mastM); mast.position.set(x, 30, z); group.add(mast);
    const head = new THREE.Mesh(new THREE.BoxGeometry(15, 7, 1.4), neon('#f4f7ff', 1.4)); head.position.set(x, 61, z); head.lookAt(0, 0, 0); group.add(head);
  }
  // 点光（v8，一次绘制）：看台里的手机闪光（随机闪烁）、顶棚内沿一圈环形场灯、灯塔灯头光晕
  {
    const P = [], Cc = [], S = [], c = new THREE.Color(), add = (x, y, z, col, k, size, ph) => { c.set(col).multiplyScalar(k); P.push(x, y, z); Cc.push(c.r, c.g, c.b); S.push(size, ph); };
    for (let i = 0; i < 2600; i++) {
      const tier = Math.floor(r() * 9), rr = 51.4 + tier * 2.8 + r() * 2.4, y = 1.6 + tier * 2.1 + .6, a = r() * Math.PI * 2;
      add(Math.cos(a) * rr * SX, y, Math.sin(a) * rr, r() < .85 ? '#ffffff' : '#cfe6ff', 2.6, .9 + r() * .5, r() * 100);
    }
    for (let i = 0; i < 112; i++) { const a = i / 112 * Math.PI * 2; add(Math.cos(a) * 61.2 * SX, 28.6, Math.sin(a) * 61.2, '#f2f6ff', 1.5, 2.6, -1); }
    for (const [x, z] of MASTS) add(x, 61, z, '#eef3ff', 1.1, 13, -1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2));
    var sparkM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uCityFog: fogDensity, uScale: { value: 500 }, uMinPx: { value: 1 }, uMaxPx: { value: 18 }, uT: { value: 0 } },
      vertexShader: `attribute vec3 color; attribute vec2 aS; uniform float uScale, uMinPx, uMaxPx, uT; varying vec3 vC;
        ${HFOG_GLSL}
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); float d = max(-mv.z, 1.), px = aS.x * uScale / d, a = 1.;
          if (px < uMinPx) { a = px * px / (uMinPx * uMinPx); px = uMinPx; }
          float tw = aS.y < 0. ? 1. : pow(.5 + .5 * sin(uT * (2. + fract(aS.y * 7.) * 3.) + aS.y * 40.), 10.);
          vC = color * a * tw * pow(hFogT((modelMatrix * vec4(position, 1.)).xyz), .6);
          gl_PointSize = min(px, uMaxPx); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * exp(-r * r * 4.) * (1. - smoothstep(.8, 1., r)), 1.); }` });
    const pts = new THREE.Points(g, sparkM); pts.frustumCulled = false; pts.userData.dynamic = true; dyn.add(pts);
    pts.onBeforeRender = (rd, s, cam) => { const k = rd.getPixelRatio() / 2; sparkM.uniforms.uScale.value = cam.projectionMatrix.elements[5] * rd.getDrawingBufferSize(_v2).y / 2; sparkM.uniforms.uMinPx.value = k; sparkM.uniforms.uMaxPx.value = 18 * k; };
  }
  // 碗口光穹（v8）：一只加色半球，场灯把碗口上方的空气照成柔和冷白——越低越亮、正对镜头的部分最厚
  const domeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCityFog: fogDensity, uK: { value: .8 }, uF: { value: 1 }, uC: { value: new THREE.Color('#cfe4ff') }, uO: { value: new THREE.Vector3() } },
    vertexShader: `varying vec3 vN, vV, vW; varying float vH, vT;
      ${HFOG_GLSL}
      void main(){ vH = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; vW = (modelMatrix * vec4(position, 1.)).xyz; vT = hFogT(vW); gl_Position = projectionMatrix * mv; }`,
    // v8.1：视线若穿过碗口（与碗口平面的交点落在开口椭圆内），光雾压到 25%——草皮和看台保持清楚，光雾只在顶棚外沿和碗口上方显出来
    fragmentShader: `uniform float uK, uF; uniform vec3 uC; uniform vec3 uO; varying vec3 vN, vV, vW; varying float vH, vT;
      void main(){ vec3 rd = vW - cameraPosition; float t = (uO.y + 24. - cameraPosition.y) / min(rd.y, -1e-3); vec2 q = (cameraPosition.xz + rd.xz * t - uO.xz) / vec2(${(60 * SX).toFixed(1)}, 60.);
        float hole = mix(.25, 1., smoothstep(.85, 1.15, length(q))) * mix(.3, 1., smoothstep(500., 1600., length(cameraPosition - uO)));
        float th = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), 1.4) * hole, h = smoothstep(0., .22, vH) * pow(1. - clamp(vH, 0., 1.), 1.5) * 1.6;
        gl_FragColor = vec4(uC * th * h * uK * uF * vT, 1.); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeM);
  dome.scale.set(70 * SX, 130, 70); dome.position.y = 22; dome.userData.dynamic = true; dome.userData.bigGlow = true; dome.renderOrder = 3; dyn.add(dome);
  // 贴地看时半球会露出轮廓，像一只罩子，因此镜头降到 160 米以下逐渐隐去
  dome.onBeforeRender = (rd, s, cam) => { domeM.uniforms.uF.value = Math.min(1, Math.max(0, cam.position.y / 120 - .35)); domeM.uniforms.uO.value.setFromMatrixPosition(group.matrixWorld); };
  // 大额事件：全息事件环（单圈金色细环自体育场上空扩散，约 1.8 秒淡出）
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.gold).multiplyScalar(1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const holo = new THREE.Mesh(torus(1, .004, 4, 256), ringM); holo.rotation.x = Math.PI / 2; holo.position.y = 58; dyn.add(holo);
  // 球员：真实比赛的关节球员（项目 src/render/players.js），与进场终帧是同一套模块
  const team = new THREE.Group(); team.position.y = 1.6; team.userData.dynamic = true; dyn.add(team); let players;
  function update(t, opts = {}) {
    led.offset.x = (t * 0.02) % 1; ledIn.offset.x = -led.offset.x;
    const ph = opts.eventPhase ?? 1, u = Math.min(1, ph), gold = opts.eventTier === 'gold';
    const R = 95 + u * (gold ? 170 : 120);
    holo.scale.set(R * SX * .8, R, 100);
    ringM.opacity = (1 - u) * (gold ? .94 : .55);
    holo.visible = u < 1;
    pitchMat.color.setScalar(opts.pitch ?? 2);
    // 出块心跳（每个块一次）：广场上的细环读 STADIUM_U.uBeat
    STADIUM_U.uBeat.value = Math.exp(-(opts.beatAge ?? 10) * 9);
    // 颜色波：opts.wave = [年龄, 颜色序号] 可由实时事件驱动；缺省按固定节奏演示
    const [age, ci] = opts.wave ?? [10, 0];
    STADIUM_U.uWave.value.set(age, 5.5, 1, 0); STADIUM_U.uWaveC.value.copy(WAVE_COLS[ci]);
    skinM.uniforms.uT.value = t; sparkM.uniforms.uT.value = t;
    ledRing.material.color.setScalar(1.35 * (opts.led ?? 1)); ledInner.material.color.setScalar(1.35 * (opts.led ?? 1));
  }
  // 碗口开口遮罩：LED 环下沿高度的白色椭圆盘，只在进场过渡时由 DualPass 渲染（不加入城市场景）
  const maskDisk = new THREE.Mesh(disk(59.8, 160), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  maskDisk.rotation.x = -Math.PI / 2; maskDisk.scale.set(SX, 1, 1); maskDisk.position.y = 23.85;
  // 顶棚白边、光穹亮度（进场时压低，避免推近后被泛光放大成一圈白边 / 一片白雾）
  const lipMat = lip.material, rimMat = rimLight.material, rimBase = rimMat.color.clone();
  function glow(k) { lipMat.emissiveIntensity = .64 * k; roofM.uniforms.uK.value = .4 + .6 * k; rimMat.color.copy(rimBase).multiplyScalar(k); domeM.uniforms.uK.value = .8 * k * k; }
  return { id: 'stadium', group, anchor: new THREE.Vector3(0, 40, -80), hub: new THREE.Vector3(0, 34, 0), update, maskDisk, glow,
    festiveLed(text, transfers) {
      led.userData.draw(text, transfers);
      led.needsUpdate = ledIn.needsUpdate = true;
    },
    addPlayers(show) {
      if (show && !players) {
        players = createPlayers(team, true);
        players.update(0, 0, { possession: 0, phase: 'kickoff-line' }, { x: 0, z: 0 });
      }
      team.visible = show;
    } }; // live 模式点击体育场时才挂载球员（约 11 万三角面，只在进场时需要）
}
const _v2 = new THREE.Vector2();
