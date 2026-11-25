// 渲染引擎：半精度 MSAA 渲染目标 → 数值净化 → 泛光 → 输出（ACES + sRGB）→ 暗角；低帧率自动降级
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// 数值净化：NaN/Inf 和极端高亮会被泛光放大成大块白光
const SanitizeShader = { uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); bvec3 bad=bvec3(!(c.r==c.r)||c.r>6e4,!(c.g==c.g)||c.g>6e4,!(c.b==c.b)||c.b>6e4);
      if(any(bad)) c.rgb=vec3(0.); gl_FragColor=vec4(min(c.rgb,vec3(48.)),1.); }` };
// 暗角 + 轻微对比 + 胶片颗粒（转播质感）
const GradeShader = { uniforms: { tDiffuse: { value: null }, time: { value: 0 }, flash: { value: 0 }, flashColor: { value: new THREE.Color('#ffffff') } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float flash; uniform vec3 flashColor; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453); }
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb;
      c=(c-.5)*1.06+.5;
      vec2 d=vUv-.5; float v=smoothstep(.95,.32,length(d*vec2(1.15,1.))); c*=mix(.62,1.,v);
      c+=(rnd(vUv*917.)-.5)*.018;
      c=mix(c, c+flashColor*.35, flash*(1.-v*.6));
      gl_FragColor=vec4(c,1.); }` };

export function createEngine() {
  const capture = /capture/.test(location.search);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: capture });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.82; // 夜场：整体压暗，让灯光和泛光成为主角
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = 'gl';
  renderer.info.autoReset = false; // 后期链会多次 render，每帧开头手动清零才能统计整帧绘制调用
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  // 程序生成的环境贴图：给球衣、球门、灯塔提供 PBR 反射，不下载 HDR
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 4000);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(SanitizeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.65, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);

  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);

  // 低帧率降级：连续 2 秒低于 40fps → 关闭 MSAA、泛光降分辨率、像素比降到 1
  let slow = 0, degraded = false;
  const degradeListeners = [];
  function watch(dt) {
    if (degraded || capture) return;
    slow = dt > 1 / 40 ? slow + dt : Math.max(0, slow - dt * 0.5);
    if (slow > 2) {
      degraded = true; rt.samples = 0; renderer.setPixelRatio(1); bloom.resolution.set(innerWidth / 2, innerHeight / 2); resize();
      for (const fn of degradeListeners) fn();
      console.info('帧率偏低，已降低画质');
    }
  }
  return { onDegrade(fn) { degradeListeners.push(fn); if (degraded) fn(); }, renderer, scene, camera, composer, bloom, grade, watch, get degraded() { return degraded; },
    render(t) { renderer.info.reset(); grade.uniforms.time.value = t % 100; composer.render(); } };
}
