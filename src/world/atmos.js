// 大气与光点：真实城市夜景的“光”和“空气”
// - installHeightFog：把 three 的雾改成指数高度雾（越低越浓、越远越浓），所有内置材质自动生效
// - lightPoints：所有点光共用的点精灵材质，一次绘制；远处小于 1 像素时用亮度补偿，随距离变淡、偏冷
// - sky：A 蓝调时刻 / B 深夜两套天空；雾色取天空在地平线处的颜色
// - haze：城市上空一层低空霾，被城市灯光从下面照亮
import * as THREE from 'three';
import { rng } from './kit.js';

/**
 * 天空预设。hor 同时是雾色（地平线处的天色）；water = 水面反射的天色。
 * A 的数值比目标色（天顶 #0b1630 / 中段 #1c2c52 / 地平线 #4a4f6e / 暖带 #b0705a）略偏青：ACES 会把饱和的蓝推向紫，这里预先补偿。
 */
export const SKY = { name: '蓝调时刻', top: '#0a1830', mid: '#19304f', hor: '#465472', warm: '#b8784f', warmK: .42, warmH: .006, water: '#1c2c52', stars: 60, haze: .05, hemi: ['#6f82b0', '#0b0e14', .3], exposure: 1.0 };

// ---------- 指数高度雾 ----------
/** 高度雾衰减高度（米）：雾密度随海拔按 exp(-y/H) 衰减 */
export const FOG_H = 500;
/** 海平面处的雾消光系数（与 city.js 的 FogExp2 密度一致） */
export const FOG_A = 4.5e-5; // 低雾密度保留近景和中景的明暗。
const fogMaterials = new WeakSet();
export const fogDensity = { value: FOG_A };
/**
 * 把 FogExp2 改成指数高度雾：fogDensity 当作海平面处的消光系数 a，沿视线积分
 *   amount = a·H·e^(-y0/H)·(1 - e^(-d·dy/H)) / dy，fogFactor = 1 - e^(-amount)
 * a = 9e-5 时，贴地 8 km 外约 50%、10 km 外约 60% 被雾吞没；从 500 米高处斜看下去雾更薄。
 * 自定义着色器（路面、点光）用 HFOG_GLSL 里的同一个公式算透过率，和内置材质的雾一致。
 */
export function applyHeightFog(scene) {
  const C = {};
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogWorld;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
  #endif`;
  C.fog_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      vec3 fRd = vFogWorld - cameraPosition; float fD = length(fRd); float fDy = fRd.y / max(fD, 1e-3);
      float fK = fD * fDy / ${FOG_H.toFixed(1)};
      float fAmt = fogDensity * fD * exp(-max(cameraPosition.y, 0.) / ${FOG_H.toFixed(1)}) * (abs(fK) < 1e-3 ? 1. : (1. - exp(-fK)) / fK);
      float fogFactor = 1. - exp(-fAmt);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  #endif`;
  scene.traverse(object => {
    for (const material of [].concat(object.material ?? [])) {
      if (material.fog === false || fogMaterials.has(material)) continue;
      fogMaterials.add(material);
      const compile = material.onBeforeCompile;
      const key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + ':city-fog';
      material.onBeforeCompile = function (shader, renderer) {
        compile.call(this, shader, renderer);
        for (const [chunk, glsl] of Object.entries(C)) {
          const stage = chunk.endsWith('vertex') ? 'vertexShader' : 'fragmentShader';
          shader[stage] = shader[stage].replace('#include <' + chunk + '>', glsl);
        }
        if (shader.vertexShader.includes('uCityFog') || shader.fragmentShader.includes('uCityFog')) shader.uniforms.uCityFog = fogDensity;
      };
      material.needsUpdate = true;
    }
  });
}

/** 自定义着色器里用的高度雾透过率（与上面的雾公式一致）：hFogT(世界坐标) = 1 - fogFactor */
export const HFOG_GLSL = `uniform float uCityFog; float hFogT(vec3 w){ vec3 r = w - cameraPosition; float d = length(r), dy = r.y / max(d, 1e-3), k = d * dy / ${FOG_H.toFixed(1)};
  float amt = uCityFog * d * exp(-max(cameraPosition.y, 0.) / ${FOG_H.toFixed(1)}) * (abs(k) < 1e-3 ? 1. : (1. - exp(-k)) / k); return exp(-amt); }`;

// ---------- 点光 ----------
/**
 * 点光材质：size 为光晕直径（米），按透视换算成像素。
 * - 小于 1 像素时保持 1 像素、按面积降亮度（能量守恒：远处的灯“变小”是用变暗来表现的）；
 * - 透过率用高度雾公式的 0.6 次方（灯比楼面亮得多，穿透力更强），越远越淡、越偏冷（大气散射把暖光吃掉）。
 * @param {number[]} data 每 7 个数一盏灯：x, y, z, r, g, b, size
 */
export function lightPoints(data, { minPx = 1, maxPx = 14, ext = 18000, twinkle = 0, beacon = false } = {}) {
  const n = data.length / 7, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = i * 7; pos[i * 3] = data[k]; pos[i * 3 + 1] = data[k + 1]; pos[i * 3 + 2] = data[k + 2]; col[i * 3] = data[k + 3]; col[i * 3 + 1] = data[k + 4]; col[i * 3 + 2] = data[k + 5]; sz[i] = data[k + 6]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCityFog: fogDensity, uTime: { value: 0 }, uScale: { value: 500 }, uMinPx: { value: minPx }, uMaxPx: { value: maxPx }, uExt: { value: ext } },
    vertexShader: `attribute vec3 color; attribute float size; uniform float uScale, uMinPx, uMaxPx, uExt, uTime; varying vec3 vC;
      ${HFOG_GLSL}
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); float d = max(-mv.z, 1.);
        float px = size * uScale / d, a = 1.;
        if (px < uMinPx) { a = px * px / (uMinPx * uMinPx); px = uMinPx; }
        float T = pow(hFogT((modelMatrix * vec4(position, 1.)).xyz), .6);
        vec3 c = color * a * T;
        float l = dot(c, vec3(.2126, .7152, .0722));
        vC = mix(c, l * vec3(.8, .92, 1.1), (1. - T) * .35);
        ${twinkle || beacon ? `if (uTime >= 0.) {
          float phase = fract(sin(dot(position.xz, vec2(.079, .118))) * 43758.5453);
          ${beacon
            ? 'float cycle = fract(uTime / 3.8 + phase); vC *= .14 + .86 * (1. - smoothstep(.09, .22, cycle));'
            : `vC *= 1. + ${twinkle.toFixed(3)} * sin(uTime * (.9 + phase * 1.4) + phase * 6.28318);`}
        }` : ''}
        gl_PointSize = min(px, uMaxPx); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC;
      void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float a = exp(-r * r * 4.) * (1. - smoothstep(.8, 1., r));
        gl_FragColor = vec4(vC * a, 1.); }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false;
  // 像素换算：投影矩阵的 [5] 已经包含 FOV 和镜头平移（setViewOffset），乘以半个画布高度即可
  // 最小 / 最大像素按“2 倍像素比”为基准换算——超采样（像素比 4）时灯点的视觉大小和能量与 2 倍时一致，缩小后不会变暗
  pts.onBeforeRender = (r, s, cam) => { const k = r.getPixelRatio() / 2; mat.uniforms.uScale.value = cam.projectionMatrix.elements[5] * r.getDrawingBufferSize(_v2).y / 2; mat.uniforms.uMinPx.value = minPx * k; mat.uniforms.uMaxPx.value = maxPx * k; };
  return pts;
}
const _v2 = new THREE.Vector2();

/**
 * 灯色构成：钠灯橙约 55%、LED 冷白约 35%、荧光白绿约 7%、彩色约 3%；
 * 亮度是幂律分布：大多数暗、少数很亮（平均约 0.72）。
 */
const LAMP_MIX = [[.55, ['#ffa04a', '#ffb260', '#ff9a3e']], [.9, ['#dfe8ff', '#eef2ff', '#cfdcff']], [.97, ['#d8ffe0', '#e6ffd0']], [1, ['#ff5a8a', '#6a8cff', '#ffcf40', '#b070ff']]];
const _c = new THREE.Color();
export function lampColor(r, k = 1, sodium = false) {
  const u = sodium ? 0 : r(); let pal = LAMP_MIX[0][1];
  for (const [p, cs] of LAMP_MIX) if (u <= p) { pal = cs; break; }
  const pw = .3 + 2.6 * Math.pow(r(), 6); // 幂律亮度
  return _c.set(pal[Math.floor(r() * pal.length)]).multiplyScalar(k * pw);
}

// ---------- 天空 ----------
export function sky(scene, preset) {
  const P = preset;
  const s = new THREE.Mesh(new THREE.SphereGeometry(60000, 64, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { hor: { value: new THREE.Color(P.hor) }, warm: { value: new THREE.Color(P.warm) }, mid: { value: new THREE.Color(P.mid) }, top: { value: new THREE.Color(P.top) }, wk: { value: P.warmK }, wh: { value: P.warmH } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 hor, warm, mid, top; uniform float wk, wh; varying vec3 vp;
      void main(){ float h = vp.y;
        vec3 c = mix(hor, mid, smoothstep(0., .2, h));
        c = mix(c, top, smoothstep(.14, .7, h));
        float toward = .45 + .55 * smoothstep(-.5, .8, vp.z);
        c = mix(c, warm, clamp(exp(-max(h, 0.) / wh) * wk * toward, 0., 1.));
        if (h < 0.) c = hor;
        gl_FragColor = vec4(c, 1.); }` }));
  s.renderOrder = -10; scene.add(s);
  if (P.stars) {
    const r = rng(3), n = P.stars, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, ph = Math.acos(0.25 + r() * 0.75); pos.set([Math.sin(ph) * Math.cos(th) * 50000, Math.cos(ph) * 50000, Math.sin(ph) * Math.sin(th) * 50000], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const st = new THREE.Points(g, new THREE.PointsMaterial({ color: '#cfd8ff', size: 1.2, sizeAttenuation: false, fog: false, transparent: true, opacity: .18, depthWrite: false }));
    st.frustumCulled = false; scene.add(st);
  }
  return s;
}

/**
 * 低空霾：以城市为中心的一圈竖直圆柱壳（加色），亮度随高度指数衰减，
 * 近似“城市灯光从下面照亮的一层霾”。从外面看是城市上空的一团暖光，从里面看是地平线上的一圈光晕。
 */
export function haze(scene, { k = .06, cx = 0, cz = 1800, r = 7500, h = 1400, color = '#d08a62' } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 96, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: 'varying float vY, vWy; varying vec3 vN, vV; void main(){ vY = uv.y; vWy = (modelMatrix * vec4(position, 1.)).y; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    // 高机位俯看时，光幕底边和海面相交处会切出一条硬弧线；底部按镜头高度的 40% 渐入，低机位（全景、主图）几乎不受影响
    fragmentShader: 'uniform vec3 c; varying float vY, vWy; varying vec3 vN, vV; void main(){ float e = 1. - abs(dot(normalize(vN), normalize(vV))); float a = exp(-vY * 3.2) * (.35 + .65 * e) * smoothstep(0., max(cameraPosition.y * .4, 1.), vWy); gl_FragColor = vec4(c * a, 1.); }' }));
  m.position.set(cx, 0, cz); m.renderOrder = 3; scene.add(m);
  return m;
}

