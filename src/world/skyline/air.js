// 空气与水面：场景绘制完后用一次全屏通道计算低空光雾和水面反射，再写回同一张画布。
import { DepthTexture, FloatType, HalfFloatType, Matrix4, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GLOW_GLSL } from './glow.js';
import { SKY_GLSL } from './sky.js';

// 单通道、最近邻和 32 位整数深度直接写数值：three 的常量名会增加首包导出
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const RAY = `uniform mat4 uUnproject, uProject; uniform vec3 uEye; uniform vec2 uTexel; uniform float uSkyline, uSkyTimer; varying vec2 vUv;
  vec3 rayAt(vec2 uv) { vec4 p = uUnproject * vec4(uv * 2. - 1., 0., 1.); return normalize(p.xyz / p.w - uEye); }
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;
// 半分辨率线性深度（米），天空记为 1e5
const REDUCE = `uniform highp sampler2D tDepth; uniform vec2 uRange; varying vec2 vUv;
  void main() {
    float d = textureLod(tDepth, vUv, 0.).r, near = uRange.x, far = uRange.y;
    gl_FragColor = vec4(d >= 1. ? 1e5 : near * far / (far - d * (far - near)), 0., 0., 1.);
  }`;
// 环境光遮蔽：红通道为遮蔽，绿通道为深度，供模糊时保边。取样半径随距离放大，远近都看得出楼间暗部
const SHADE = `uniform highp sampler2D tFar; uniform vec2 uTexel, uLens; varying vec2 vUv;
  vec3 viewAt(vec2 uv) { float far = textureLod(tFar, uv, 0.).r; return vec3((uv * 2. - 1.) * uLens * far, -far); }
  void main() {
    vec3 p = viewAt(vUv);
    if (p.z < -9e4) { gl_FragColor = vec4(1., 6e4, 0., 1.); return; }
    vec3 r = viewAt(vUv + vec2(uTexel.x, 0.)) - p, l = p - viewAt(vUv - vec2(uTexel.x, 0.));
    vec3 u = viewAt(vUv + vec2(0., uTexel.y)) - p, d = p - viewAt(vUv - vec2(0., uTexel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + 1e-9);
    float far = -p.z, radius = clamp(far * .020, 2.4, 34.), wide = min(.5 * radius / far / uLens.x, .07);
    float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, sum = 0.;
    for (int i = 0; i < 8; i++) {
      float at = sqrt((float(i) + .5) / 8.), angle = float(i) * 2.39996 + spin;
      vec3 v = viewAt(vUv + vec2(cos(angle), sin(angle) * uTexel.y / uTexel.x) * wide * at) - p;
      float d2 = dot(v, v);
      sum += max(0., dot(v, n) * inversesqrt(d2 + 1e-4) - .10) * (1. - smoothstep(.15, 1.6, d2 / (radius * radius)));
    }
    gl_FragColor = vec4(clamp(1. - sum / 8. * 2.3, 0., 1.), min(far, 6e4), 0., 1.);
  }`;
const SOFTEN = `uniform sampler2D tSource; uniform vec2 uAlong; varying vec2 vUv;
  void main() {
    vec2 here = texture2D(tSource, vUv).rg; float sum = here.r, total = 1.;
    for (int i = -2; i <= 2; i++) {
      if (i == 0) continue;
      vec2 s = texture2D(tSource, vUv + uAlong * float(i)).rg;
      float w = exp(-float(i * i) * .2) * max(0., 1. - abs(s.g - here.g) / (here.g * .012 + .02));
      sum += s.r * w; total += w;
    }
    gl_FragColor = vec4(sum / total, here.g, 0., 1.);
  }`;
// 低空光雾，四分之一分辨率：颜色为散射光，透明通道为透过率
const HAZE = `${RAY}
  uniform highp sampler2D tFar; uniform vec3 uForward;
  ${GLOW_GLSL}
  ${SKY_GLSL}
  void main() {
    vec3 dir = rayAt(vUv);
    float far = textureLod(tFar, vUv, 0.).r, span = far > 9e4 ? 26000. : far / max(dot(dir, uForward), .05);
    const float TOP = 620.;
    float from = 0., to = span, tau = 0.;
    if (abs(dir.y) > 1e-4) {
      float cut = (TOP - uEye.y) / dir.y;
      if (dir.y < 0.) from = max(from, cut); else to = min(to, cut);
    }
    vec3 glow = vec3(0.);
    if (to > from && (uEye.y < TOP || dir.y < 0.)) {
      float veil = mix(.34, 1., smoothstep(120., 900., uEye.y));
      vec3 band = nightBase(vec3(dir.x, .012, dir.z));
      for (int i = 0; i < 9; i++) {
        // 取样点前密后疏，近处的灯火也有层次
        float k0 = float(i) / 9., k1 = float(i + 1) / 9.;
        k0 *= k0; k1 *= k1;
        vec3 p = uEye + dir * (from + (to - from) * (k0 + k1) * .5);
        float thick = (exp(-max(p.y, 0.) / 85.) * 2.7e-4 + exp(-max(p.y, 0.) / 300.) * 7.e-5) * (to - from) * (k1 - k0);
        // 近处空气偏冷，越远越接近地平线的天色
        vec3 distant = mix(vec3(.018, .029, .056), band, smoothstep(2500., 15000., length(p - uEye)));
        vec3 lamp = glowAt(p.xz, 3.2) * .72 + glowAt(p.xz, 5.) * .5;
        glow += exp(-tau) * (1. - exp(-thick)) * (lamp * vec3(.40, .33, .28) * veil + distant);
        tau += thick;
      }
    }
    gl_FragColor = vec4(glow, exp(-tau));
  }`;
// 水面反射，半分辨率
const SEA = `${RAY}
  uniform sampler2D tScene; uniform highp sampler2D tFar;
  ${GLOW_GLSL}
  ${SKY_GLSL}
  // 波面坡度：四层波，像素分辨不出的层改记为粗糙度
  vec3 waves(vec2 p, float px) {
    vec2 slope = vec2(0.); float rough = 0., amp = .030, len = 74.;
    mat2 turn = mat2(.8, .6, -.6, .8);
    vec2 drift = vec2(uSkyTimer * 1.7, uSkyTimer * .9);
    for (int i = 0; i < 5; i++) {
      vec2 q = (p + drift) / len; float e = .12;
      float seen = 1. - smoothstep(.16, .55, px / len);
      if (seen > 0.) { // 像素分辨不出的细波不必计算
        float n = airNoise(q);
        slope += seen * amp * vec2(airNoise(q + vec2(e, 0.)) - n, airNoise(q + vec2(0., e)) - n) / e;
      }
      rough += (1. - seen) * amp;
      p = turn * p; drift = turn * drift * 1.25; len *= .42; amp *= 1.12;
    }
    return vec3(slope, rough);
  }

  // 沿反射光线在屏幕上步进；返回命中颜色，透明通道为可信度
  vec4 trace(vec3 from, vec3 dir, float jitter) {
    vec4 a = uProject * vec4(from, 1.), b = uProject * vec4(from + dir * 5200., 1.);
    if (b.w <= 1.) return vec4(0.);
    vec2 ua = a.xy / a.w * .5 + .5, run = b.xy / b.w * .5 + .5 - ua;
    // 裁到屏幕内，步数用在看得见的部分
    float clipT = 1.;
    if (run.y > 0.) clipT = min(clipT, (1. - ua.y) / run.y); else if (run.y < 0.) clipT = min(clipT, -ua.y / run.y);
    if (run.x > 0.) clipT = min(clipT, (1. - ua.x) / run.x); else if (run.x < 0.) clipT = min(clipT, -ua.x / run.x);
    float ka = 1. / a.w, kb = 1. / b.w, last = a.w;
    for (int i = 0; i < 18; i++) {
      float t = (float(i) + jitter) / 18.; t *= t * clipT;
      vec2 uv = ua + run * t;
      float w = 1. / mix(ka, kb, t), gap = w - textureLod(tFar, uv, 0.).r;
      if (gap > 0. && gap < 60. + (w - last) * 1.6) {
        return vec4(min(textureLod(tScene, uv, 0.).rgb, vec3(3.)), smoothstep(0., .05, min(min(uv.x, 1. - uv.x), 1. - uv.y)));
      }
      last = w;
    }
    return vec4(0.);
  }
  void main() {
    vec3 dir = rayAt(vUv);
    if (dir.y > -.0005 || textureLod(tScene, vUv, 0.).a > .98) { gl_FragColor = vec4(0.); return; }
    float t = uEye.y / -dir.y, px = t * uTexel.y * .45 / max(-dir.y, .06), face = clamp(-dir.y, 0., 1.);
    vec3 at = uEye + dir * t; at.y = 0.;
    vec3 wave = waves(at.xz, px);
    vec2 toward = normalize(dir.xz), across = vec2(-toward.y, toward.x);
    // 细波用横向拉长的噪声表现，亮部呈碎浪状而不是像素噪点
    vec2 crest = vec2(dot(at.xz, across) / (px * 5. + 3.), dot(at.xz, toward) / (px * 1.5 / max(face, .2) + 1.));
    float grain = airNoise(crest + vec2(0., uSkyTimer * .55)) * .65 + airNoise(crest * 2.3 + vec2(uSkyTimer * .3, 9.)) * .35;
    vec3 sum = vec3(0.);
    for (int i = 0; i < 3; i++) {
      float spread = (float(i) + grain) / 3. * 2. - 1.;
      // 倾角分布在视线所在的竖直面里，倒影因此被拉成竖条
      vec2 slope = wave.xy + toward * spread * (.030 + wave.z * 1.15);
      vec3 r = reflect(dir, normalize(vec3(-slope.x, 1., -slope.y)));
      r.y = abs(r.y) + .002;
      vec4 hit = trace(at + vec3(0., .6, 0.), r, fract(dither(gl_FragCoord.xy) + float(i) * .618));
      sum += mix(nightBase(r) * .85, hit.rgb, hit.a);
    }
    float fresnel = .055 + .945 * pow(1. - face, 3.6);
    vec3 deep = vec3(.0035, .0095, .0165) + glowAt(at.xz, 3.) * vec3(.012, .011, .010);
    // 岸边连成线的路灯太细，步进会漏掉，按视线前方岸上的灯光补一层暖色碎光
    vec3 bank = max(glowAt(at.xz + toward * 210., 2.5) - .10, 0.) * vec3(1., .74, .46) * grain * grain;
    gl_FragColor = vec4(deep * (1. - fresnel) + (sum * .45 + bank * .22) * fresnel, 1.);
  }`;
const COMPOSE = `uniform sampler2D tScene, tShade, tHaze, tSea; uniform highp sampler2D tDepth, tFar;
  uniform vec2 uRange, uQuarter; uniform float uSkyline; varying vec2 vUv;
  void main() {
    vec4 scene = texture2D(tScene, vUv);
    float d = texture2D(tDepth, vUv).r, far = d >= 1. ? 1e5 : uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
    vec3 c = scene.rgb;
    float wet = clamp(1. - scene.a, 0., 1.);
    if (wet > .02) {
      vec4 sea = texture2D(tSea, vUv);
      if (sea.a > .01) c = mix(c, sea.rgb / sea.a, wet);
    } else if (d < 1.) {
      // 灯和窗本身不受遮蔽
      float shade = mix(texture2D(tShade, vUv).r, 1., smoothstep(.30, 1.1, max(c.r, max(c.g, c.b))));
      c *= mix(vec3(shade), vec3(1.), vec3(.13, .07, .04) * (1. - shade));
    }
    // 雾按深度保边放大，楼的轮廓外不留晕圈
    vec2 at = vUv / uQuarter - .5, base = (floor(at) + .5) * uQuarter, f = fract(at);
    vec4 fog = vec4(0.); float total = 0.;
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i & 1, i >> 1), uv = base + o * uQuarter;
      float there = textureLod(tFar, uv, 0.).r, w = mix(1. - f.x, f.x, o.x) * mix(1. - f.y, f.y, o.y);
      w = (w + .002) / (.02 + abs(log(there / far)));
      fog += textureLod(tHaze, uv, 0.) * w; total += w;
    }
    fog /= total;
    c = c * fog.a + fog.rgb;
    // 分离色调：暗部偏青蓝并压深，灯光偏暖
    float l = dot(c, vec3(.2126, .7152, .0722));
    c *= mix(vec3(.70, .86, 1.20), vec3(1.10, 1.02, .90), smoothstep(.006, .16, l)) * mix(.80, 1.18, smoothstep(.004, .10, l));
    c = mix(scene.rgb, c, uSkyline);
    // 顶替引擎的数值净化：坏点和极端高亮会被泛光放大
    gl_FragColor = any(isnan(c)) || any(isinf(c)) ? vec4(0., 0., 0., 1.) : vec4(clamp(c, 0., 48.), 1.);
  }`;
const screen = (uniforms, fragmentShader, defines = {}) =>
  new ShaderMaterial({ uniforms, defines, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false });

export function createAir({ engine, uniforms }) {
  const target = (type = HalfFloatType, extra = {}) => new WebGLRenderTarget(1, 1, { type, depthBuffer: false, ...extra });
  const scratch = target(), shade = target(), soft = target(), haze = target(), sea = target();
  const far = target(FloatType, { format: 1028, minFilter: 1003, magFilter: 1003 });
  const own = { tScene: { value: null }, tDepth: { value: null }, tFar: { value: far.texture }, uRange: { value: new Vector2() },
    uUnproject: { value: new Matrix4() }, uProject: { value: new Matrix4() }, uEye: { value: new Vector3() }, uForward: { value: new Vector3() },
    uTexel: { value: new Vector2() }, uQuarter: { value: new Vector2() }, uLens: { value: new Vector2() } };
  const reduce = screen(own, REDUCE), occlude = screen(own, SHADE), mist = screen({ ...own, ...uniforms }, HAZE), reflect = screen({ ...own, ...uniforms }, SEA);
  const soften = screen({ tSource: { value: null }, uAlong: { value: new Vector2() } }, SOFTEN);
  const compose = screen({ ...own, ...uniforms, tShade: { value: shade.texture }, tHaze: { value: haze.texture }, tSea: { value: sea.texture } }, COMPOSE);
  const copy = screen({ tScene: { value: scratch.texture } }, 'uniform sampler2D tScene; varying vec2 vUv; void main() { gl_FragColor = texture2D(tScene, vUv); }');
  const quad = new FullScreenQuad(compose), attached = new Map();

  // 只处理引擎的主画布和双画面过渡的两张画布，环境图与镜像画面不受影响
  const known = target => target === engine.sceneTarget || engine.composer.passes.some(pass => pass.a === target || pass.b === target);
  function depthOf(target) {
    if (!attached.has(target)) {
      attached.set(target, target.depthTexture);
      target.depthTexture = new DepthTexture(target.width, target.height, 1014);
      target.dispose(); // 重建带深度贴图的帧缓冲，下一帧起生效
      return null;
    }
    return target.depthTexture;
  }
  function pass(renderer, material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }
  function prepare(renderer, camera, { width, height, texture }, depth) {
    own.tScene.value = texture;
    own.tDepth.value = depth;
    own.uRange.value.set(camera.near, camera.far);
    own.uProject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    own.uUnproject.value.copy(own.uProject.value).invert();
    own.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(own.uForward.value);
    own.uLens.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    const w = Math.ceil(width / 2), h = Math.ceil(height / 2), qw = Math.ceil(width / 4), qh = Math.ceil(height / 4);
    for (const half of [far, shade, soft, sea]) half.setSize(w, h);
    haze.setSize(qw, qh);
    own.uTexel.value.set(1 / w, 1 / h);
    own.uQuarter.value.set(1 / qw, 1 / qh);
    pass(renderer, reduce, far);
    pass(renderer, occlude, shade);
    soften.uniforms.tSource.value = shade.texture;
    pass(renderer, soften, soft, soften.uniforms.uAlong.value.set(1.3 / w, 0));
    soften.uniforms.tSource.value = soft.texture;
    pass(renderer, soften, shade, soften.uniforms.uAlong.value.set(0, 1.3 / h));
    pass(renderer, mist, haze);
    pass(renderer, reflect, sea);
  }
  // 主画面的合成顶替后期链里的净化一步，不再多写一次带多重采样的画布
  const cleaner = engine.composer.passes[engine.composer.passes.indexOf(engine.bloom) - 1], clean = cleaner.render;
  let pending = false;
  cleaner.render = function (renderer, write, read, ...rest) {
    if (!pending) { clean.call(this, renderer, write, read, ...rest); return; }
    pending = false;
    pass(renderer, compose, write);
  };
  return {
    draw(renderer, camera, amount) {
      const target = renderer.getRenderTarget();
      if (amount <= .001 || !target || !camera.isPerspectiveCamera || !known(target)) return;
      const depth = depthOf(target);
      if (!depth) return;
      prepare(renderer, camera, target, depth);
      if (target === engine.sceneTarget) { pending = true; return; }
      // 进出场所的双画面过渡：写回原画布，由过渡通道继续混合
      scratch.setSize(target.width, target.height);
      pass(renderer, compose, scratch);
      pass(renderer, copy, target);
    },
    dispose() {
      cleaner.render = clean;
      for (const [target, original] of attached) {
        target.depthTexture?.dispose();
        target.depthTexture = original;
        target.dispose();
      }
      for (const resource of [scratch, shade, soft, haze, sea, far, reduce, occlude, soften, mist, reflect, compose, copy, quad]) resource.dispose();
    },
  };
}
