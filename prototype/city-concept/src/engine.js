// 渲染引擎：与球场同一套后期链（半精度 MSAA → 数值净化 → 泛光 → ACES/sRGB 输出 → 暗角颗粒）
// 正式实现中城市与球场共用这一个 renderer + composer，只切换 scene/camera，不新建 WebGL 上下文
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const Sanitize = { uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); bvec3 bad=bvec3(!(c.r==c.r)||c.r>6e4,!(c.g==c.g)||c.g>6e4,!(c.b==c.b)||c.b>6e4);
      if(any(bad)) c.rgb=vec3(0.); gl_FragColor=vec4(min(c.rgb,vec3(48.)),1.); }` };
// grain / contrast：城市里不加颗粒（v2 起），过渡到真实比赛时按比例恢复球场的颗粒 .018 与对比 1.06，终帧与真实站点一致
const Grade = { uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vig: { value: 0.62 }, zoom: { value: 0 }, grain: { value: 0 }, contrast: { value: 1.04 } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float vig; uniform float zoom; uniform float grain; uniform float contrast; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453); }
    void main(){
      vec2 d=vUv-.5; vec3 c=vec3(0.);
      // 推进过渡：径向缩放模糊（zoom=0 时等价于单次采样）
      for(int i=0;i<8;i++){ float k=float(i)/7.; c+=texture2D(tDiffuse,.5+d*(1.-zoom*.06*k)).rgb; } c/=8.;
      c=(c-.5)*contrast+.5;
      float v=smoothstep(.95,.30,length(d*vec2(1.15,1.))); c*=mix(vig,1.,v);
      c+=(rnd(vUv*917.)-.5)*grain;
      gl_FragColor=vec4(c,1.); }` };

/**
 * 双场景渲染通道：城市（A）与真实比赛（B）各自渲染到 HDR 目标，再按"光圈"遮罩合成——
 * 比赛画面从屏幕中央（顶棚开口）向外展开，城市里的体育场外壳最后才从画面边缘退出，充当前景遮罩。
 * mix=0 只画城市，mix=1 只画比赛（不额外开销）。
 */
/** 遮罩专用图层：城市里参与“碗口遮罩”的不透明物体（体育场外壳、灯杆、记分牌等）同时打开这一层 */
export const MASK_LAYER = 5;

/**
 * 双场景合成：A = 城市，B = 真实比赛。
 * 过渡期额外渲染一张“碗口开口”遮罩（rtM）：先把体育场的不透明部件画成黑色（只写深度和黑色），
 * 再用深度测试画一张白色的开口椭圆盘——被灯杆、记分牌、LED 环挡住的地方自然留黑。
 * 合成：比赛画面在遮罩以内按 inA 淡入，遮罩以外按 outA 淡入（outA 只在最后收尾时才升到 1）。
 */
class DualPass extends Pass {
  constructor(scene, camera, w, h) {
    super(); this.needsSwap = false; this.A = [scene, camera]; this.B = null; this.inA = 0; this.outA = 0;
    this.maskScene = null; // 只含开口椭圆盘的场景，由调用方提供
    const o = { type: THREE.HalfFloatType, samples: 4 };
    this.rtA = new THREE.WebGLRenderTarget(w, h, o); this.rtB = new THREE.WebGLRenderTarget(w, h, o);
    this.rtM = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    this.black = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tA: { value: null }, tB: { value: null }, tM: { value: null }, inA: { value: 0 }, outA: { value: 0 } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tM; uniform float inA; uniform float outA; varying vec2 vUv;
        void main(){ float mk = texture2D(tM, vUv).r; float m = mk * inA + (1. - mk) * outA;
          gl_FragColor = vec4(mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, m), 1.); }` }));
  }
  get mix() { return Math.max(this.inA, this.outA); }
  setSize(w, h) { this.rtA.setSize(w, h); this.rtB.setSize(w, h); this.rtM.setSize(w, h); }
  draw(renderer, [sc, cam], target) { renderer.setRenderTarget(target); renderer.clear(); renderer.render(sc, cam); }
  drawMask(renderer) {
    const [sc, cam] = this.A, bg = sc.background, ov = sc.overrideMaterial, lm = cam.layers.mask, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear;
    renderer.setRenderTarget(this.rtM); renderer.setClearColor(0x000000, 1); renderer.clear();
    sc.background = null; sc.overrideMaterial = this.black; cam.layers.set(MASK_LAYER);
    renderer.render(sc, cam);                       // 1) 遮挡物：黑色 + 深度
    sc.background = bg; sc.overrideMaterial = ov; cam.layers.mask = lm;
    renderer.autoClear = false; renderer.render(this.maskScene, cam); renderer.autoClear = ac; // 2) 开口椭圆盘：白色，带深度测试
    renderer.setClearColor(cc, ca);
  }
  render(renderer, writeBuffer, readBuffer) {
    const out = this.renderToScreen ? null : readBuffer;
    if (!this.B || this.mix <= 0) return this.draw(renderer, this.A, out);
    if (this.outA >= 1) return this.draw(renderer, this.B, out);
    this.draw(renderer, this.A, this.rtA); this.draw(renderer, this.B, this.rtB); this.drawMask(renderer);
    const u = this.quad.material.uniforms; u.tA.value = this.rtA.texture; u.tB.value = this.rtB.texture; u.tM.value = this.rtM.texture; u.inA.value = this.inA; u.outA.value = this.outA;
    renderer.setRenderTarget(out); this.quad.render(renderer);
  }
}

export function createEngine(canvasHost = document.body) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 真实比赛场景的主光投影；城市里没有投影灯，不产生开销
  renderer.info.autoReset = false;
  canvasHost.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.28; pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 1, 6000);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  const dual = new DualPass(scene, camera, size.x, size.y); composer.addPass(dual);
  composer.addPass(new ShaderPass(Sanitize));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.6, 0.5, 0.78);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(Grade); composer.addPass(grade);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
  let calls = 0, tris = 0;
  return { renderer, scene, camera, composer, bloom, grade, dual,
    render(t) { renderer.info.reset(); grade.uniforms.time.value = t % 100; composer.render();
      calls = renderer.info.render.calls; tris = renderer.info.render.triangles; },
    stats() { return { calls, tris, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; } };
}
