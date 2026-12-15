// 渲染引擎：半精度 MSAA 渲染目标 → 数值净化 → 泛光 → 输出（ACES + sRGB）→ 暗角；低帧率自动降级
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// 数值净化：NaN/Inf 和极端高亮会被泛光放大成大块白光
const SanitizeShader = { uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); bvec3 bad=bvec3(!(c.r==c.r)||c.r>6e4,!(c.g==c.g)||c.g>6e4,!(c.b==c.b)||c.b>6e4);
      if(any(bad)) c.rgb=vec3(0.); gl_FragColor=vec4(min(c.rgb,vec3(48.)),1.); }` };
export const STADIUM_GRADE = {
  exposure: 0.82, bloom: [0.65, 0.55, 0.82], contrast: 1.06, grain: 0.018,
  toe: 0, zoom: 0, vig: 0.62, vigInner: 0.32,
};
const gradeKeys = ['contrast', 'grain', 'toe', 'zoom', 'vig', 'vigInner'];

export function lerpGrade(a, b, t) {
  const blend = (x, y) => THREE.MathUtils.lerp(x, y, t);
  const result = { ...STADIUM_GRADE, ...a };
  result.bloom = result.bloom.map((value, i) => blend(value, b.bloom?.[i] ?? value));
  for (const key of ['exposure', ...gradeKeys]) result[key] = blend(result[key], b[key] ?? result[key]);
  if (a.night != null || b.night != null) result.night = blend(a.night ?? 0, b.night ?? 0);
  return result;
}

// 球场沿用原颗粒和暗角公式，黑位和缩放开启时才走对应运算。
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, night: { value: 0 }, flash: { value: 0 }, flashColor: { value: new THREE.Color('#ffffff') },
    ...Object.fromEntries(gradeKeys.map(key => [key, { value: STADIUM_GRADE[key] }])),
  },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time,night,flash,contrast,grain,toe,zoom,vig,vigInner;
    uniform vec3 flashColor; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453); }
    void main(){ vec2 d=vUv-.5; vec3 c=texture2D(tDiffuse,vUv).rgb;
      if(zoom!=0.){
        for(int i=1;i<8;i++){ float k=float(i)/7.; c+=texture2D(tDiffuse,.5+d*(1.-zoom*.06*k)).rgb; }
        c/=8.;
      }
      c=(c-.5)*contrast+.5;
      if(toe>0.){
        c=max(c-toe,0.)/(1.-toe);
        c=mix(c*c/(toe*4.+1e-4),c,smoothstep(0.,toe*4.,c));
      }
      if(night>0.){
        float l=dot(max(c,0.),vec3(.2126,.7152,.0722));
        float shadow=smoothstep(0.,.10,l)*(1.-smoothstep(.13,.44,l));
        float lamp=smoothstep(.28,.73,l)*(1.-smoothstep(.81,1.,l));
        c+=night*(shadow*vec3(-.003,.005,.020)+lamp*vec3(.019,.005,-.023)
          +.012*smoothstep(0.,.09,l)*(1.-smoothstep(.48,.85,l)));
      }
      float v=smoothstep(.95,vigInner,length(d*vec2(1.15,1.))); c*=mix(vig,1.,v);
      c+=(rnd(vUv*917.)-.5)*grain;
      c=mix(c, c+flashColor*.35, flash*(1.-v*.6));
      gl_FragColor=vec4(c,1.); }`,
};

let singleton;
export function getEngine() { return singleton ??= createEngine(); }
export function getRenderQuality() { return singleton?.stats().quality ?? 'high'; }

function createEngine() {
  const capture = /capture/.test(location.search);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    alpha: true, depth: true, stencil: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: capture,
  });
  if (!context) {
    // 无 WebGL2 时仍保留球场的数据源和 DOM 界面。
    const idle = () => {};
    const counts = { calls: 0, triangles: 0, geometries: 0, textures: 0 };
    return {
      webgl: false, degraded: true, grade: { uniforms: THREE.UniformsUtils.clone(GradeShader.uniforms) },
      renderer: { domElement: canvas, info: { render: counts, memory: counts }, renderLists: { dispose: idle } },
      setView: idle, render: idle, watch: idle, setGrade: idle, onDegrade(fn) { fn(); },
      stats: () => ({ ...counts, quality: '2d' }),
    };
  }
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = STADIUM_GRADE.exposure; // 夜场：整体压暗，让灯光和泛光成为主角
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = 'gl';
  renderer.info.autoReset = false; // 后期链会多次 render，每帧开头手动清零才能统计整帧绘制调用
  document.body.prepend(renderer.domElement);

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
  const composer = new EffectComposer(renderer, rt);
  composer.setSize(innerWidth, innerHeight);
  // RenderPass 始终写入第二个目标。灯塔透镜还要在同一目标上读取底图并继续深度测试。
  const sceneTarget = composer.renderTarget2;
  sceneTarget.depthBuffer = true;
  const samples = context.getInternalformatParameter(context.RENDERBUFFER, context.RGBA16F, context.SAMPLES);
  const highSamples = samples?.find(count => count <= 4) ?? 0;
  const view = new RenderPass(null, null);
  const renderView = view.render.bind(view);
  view.render = (renderer, write, read) => {
    const custom = view.camera?.userData.renderView;
    if (custom) custom(renderer, view.scene, view.camera, read, () => renderView(renderer, write, read));
    else renderView(renderer, write, read);
  };
  composer.addPass(view);
  composer.addPass(new ShaderPass(SanitizeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), ...STADIUM_GRADE.bloom);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  grade.needsSwap = false; // 最后一级直接写屏幕，保留两次中间交换后的读写顺序。
  composer.addPass(grade);

  function fitCamera(camera) {
    if (!camera?.isPerspectiveCamera) return;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }

  function setGrade(preset) {
    const values = { ...STADIUM_GRADE, ...preset };
    renderer.toneMappingExposure = values.exposure;
    [bloom.strength, bloom.radius, bloom.threshold] = values.bloom;
    for (const key of gradeKeys) grade.uniforms[key].value = values[key];
    grade.uniforms.night.value = values.night ?? 0;
    grade.applyPreset?.(values, view.scene, dual);
  }

  let dual;
  function resize() {
    fitCamera(view.camera);
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);

  // 低帧率降级：连续 2 秒低于 40fps → 关闭 MSAA、泛光降分辨率、像素比降到 1
  let slow = 0, quality = 'high';
  function syncSamples() {
    const next = quality === 'high' && !view.scene?.userData.disableMSAA ? highSamples : 0;
    if (sceneTarget.samples === next) return;
    sceneTarget.samples = next;
    sceneTarget.dispose();
  }
  const degradeListeners = [];
  function watch(dt) {
    if (quality === 'low' || capture) return;
    slow = dt > 1 / 40 && dt < 1 ? slow + dt : 0;
    if (slow < 2) return;
    slow = 0;
    quality = quality === 'high' ? 'medium' : 'low';
    syncSamples();
    renderer.setPixelRatio(quality === 'medium' ? Math.min(devicePixelRatio, 1.25) : 1);
    composer.setPixelRatio(renderer.getPixelRatio());
    resize();
    if (quality === 'low') {
      bloom.setSize(innerWidth / 2, innerHeight / 2);
      for (const fn of degradeListeners) fn();
    }
    console.info('帧率偏低，已降低画质');
  }
  return {
    webgl: true, renderer, composer, sceneTarget, bloom, grade, watch, setGrade,
    get degraded() { return quality === 'low'; },
    onDegrade(fn) { degradeListeners.push(fn); if (quality === 'low') fn(); },
    setView(scene, camera) { view.scene = scene; view.camera = camera; fitCamera(camera); syncSamples(); grade.setScene?.(scene, dual); },
    setDual(pass) {
      if (dual) composer.removePass(dual);
      dual = pass;
      if (dual) composer.insertPass(dual, 0);
      view.enabled = !dual;
      grade.setScene?.(view.scene, dual);
    },
    lerpGrade(a, b, t) { const preset = lerpGrade(a, b, t); setGrade(preset); return preset; },
    stats() {
      const { calls, triangles } = renderer.info.render;
      const { geometries, textures } = renderer.info.memory;
      return { calls, triangles, geometries, textures, quality };
    },
    render(t) {
      renderer.info.reset();
      if (!view.scene && !dual) return;
      grade.uniforms.time.value = t % 100;
      if (grade.draw) grade.draw(t, capture);
      else composer.render();
    },
  };
}
