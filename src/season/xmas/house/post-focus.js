import { ACESFilmicToneMapping, AgXToneMapping, DepthTexture, HalfFloatType, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderTarget } from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const vertexShader = `varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const blurShader = `
  uniform sampler2D colorMap, sceneDepth;
  uniform vec2 pixel, clipping;
  uniform float focus, strength, limit;
  varying vec2 vUv;

  float coc(vec2 uv) {
    float depth = texture2D(sceneDepth, uv).r;
    float inverseDepth = (clipping.y + depth * (clipping.x - clipping.y)) / (clipping.x * clipping.y);
    return clamp((inverseDepth - 1. / focus) * strength, -limit, limit);
  }

  void main() {
    vec4 center = texture2D(colorMap, vUv);
    float radius = abs(coc(vUv)), foreground = max(0., coc(vUv));
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        foreground = max(foreground, coc(vUv + vec2(float(x), float(y)) * pixel * 2.));
      }
    }
    radius = max(radius, foreground);
    if (radius < .22) { gl_FragColor = vec4(center.rgb, 0.); return; }

    vec3 total = center.rgb;
    float weight = 1.;
    for (int i = 0; i < 12; i++) {
      float angle = float(i) * 2.399963;
      float distance = radius * sqrt((float(i) + .5) / 12.);
      vec2 at = vUv + vec2(cos(angle), sin(angle)) * distance * pixel;
      float sampleCoc = coc(at);
      float w = smoothstep(distance - 1., distance + .15, abs(sampleCoc));
      // 清楚的轮廓和更远的背景不向近处散景串色。
      if (foreground > .9) w *= smoothstep(-.3, .6, sampleCoc);
      total += texture2D(colorMap, at).rgb * w;
      weight += w;
    }
    gl_FragColor = vec4(total / weight, smoothstep(.3, 2.4, radius));
  }`;

const composeShader = `
  uniform sampler2D colorMap, blurred;
  varying vec2 vUv;
  void main() {
    vec4 soft = texture2D(blurred, vUv);
    gl_FragColor = vec4(mix(texture2D(colorMap, vUv).rgb, soft.rgb, soft.a), 1.);
  }`;

// 读取场景目标已解析的深度，半分辨率模糊后与清晰图合成。
class HouseFocusPass extends Pass {
  constructor(camera, context) {
    super();
    this.camera = camera;
    this.soft = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    this.blur = new ShaderMaterial({ vertexShader, fragmentShader: blurShader, depthTest: false, depthWrite: false,
      uniforms: {
        colorMap: { value: null }, sceneDepth: { value: null }, pixel: { value: new Vector2() },
        clipping: { value: new Vector2() }, focus: { value: 4.4 }, strength: { value: 5 }, limit: { value: 3 },
      },
    });
    this.composite = new ShaderMaterial({ vertexShader, fragmentShader: composeShader, depthTest: false, depthWrite: false,
      uniforms: { colorMap: { value: null }, blurred: { value: this.soft.texture } },
    });
    this.quad = new FullScreenQuad(this.blur);
    this.profile = context && focusProfile(context);
  }

  setFocus(distance, strength, limit) {
    this.blur.uniforms.focus.value = distance;
    this.blur.uniforms.strength.value = strength;
    this.blur.uniforms.limit.value = limit;
  }

  setSize(width, height) {
    this.soft.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
    // 输出为 CSS 像素附近的弥散半径，DPR 较高时保持相近的光学观感。
    const scale = width / Math.max(1, innerWidth);
    this.blur.uniforms.pixel.value.set(scale / width, scale / height);
  }

  render(renderer, write, read) {
    this.profile?.start();
    const uniforms = this.blur.uniforms;
    uniforms.colorMap.value = read.texture;
    uniforms.sceneDepth.value = this.depthTexture;
    uniforms.clipping.value.set(this.camera.near, this.camera.far);
    renderer.setRenderTarget(this.soft);
    this.quad.material = this.blur;
    this.quad.render(renderer);

    this.composite.uniforms.colorMap.value = read.texture;
    renderer.setRenderTarget(write);
    this.quad.material = this.composite;
    this.quad.render(renderer);
    this.profile?.end();
  }

  dispose() {
    this.soft.dispose();
    this.blur.dispose();
    this.composite.dispose();
    // FullScreenQuad 的全屏三角由 three 的后期链共用。
    this.profile?.dispose();
  }
}

// 只在小屋注册引擎插槽，离开时把共享渲染器还原成原有管线。
export function installHousePost(engine, scene, camera, profiling) {
  const { grade, renderer, bloom, composer, sceneTarget } = engine;
  const pass = new HouseFocusPass(camera, profiling ? renderer.getContext() : undefined);
  const originalTint = bloom.bloomTintColors, material = grade.material;
  const originalShader = material.fragmentShader;
  const filmShader = originalShader.replace('uniform vec3 flashColor;', 'uniform vec3 flashColor; uniform float grainLuma,grainSize;')
    .replace('c+=(rnd(vUv*917.)-.5)*grain;', `
      float l=clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.);
      c+=(rnd(floor(gl_FragCoord.xy/grainSize))-.5)*grain*(1.-.6*grainLuma*l);
    `);
  const grainLuma = { value: 0 }, grainSize = { value: 1 };
  grade.uniforms.grainLuma = grainLuma;
  grade.uniforms.grainSize = grainSize;
  let wanted = false, attached = false, fps = 0;

  function focus(enable) {
    if (attached === enable) return;
    attached = enable;
    if (!enable) composer.removePass(pass);
    sceneTarget.dispose();
    sceneTarget.depthTexture = enable
      ? new DepthTexture(sceneTarget.width, sceneTarget.height, UnsignedIntType) : null;
    pass.depthTexture = sceneTarget.depthTexture;
    if (enable) composer.insertPass(pass, 2);
  }

  grade.setScene = (view, dual) => focus(wanted && !dual && scene === view);
  grade.applyPreset = (values, view, dual) => {
    renderer.toneMapping = values.toneMapping === 'agx' ? AgXToneMapping : ACESFilmicToneMapping;
    bloom.bloomTintColors = values.bloomTint ?? originalTint;
    const shader = values.grainSize != null || values.grainLuma != null ? filmShader : originalShader;
    if (material.fragmentShader !== shader) {
      material.fragmentShader = shader;
      material.needsUpdate = true;
    }
    grainLuma.value = values.grainLuma ?? 0;
    grainSize.value = values.grainSize ?? 1;
    fps = values.grainFps ?? 0;
    wanted = !!values.focus;
    grade.setScene(view, dual);
  };
  grade.draw = (t, capture) => {
    if (fps) grade.uniforms.time.value = capture ? 0 : Math.floor(t * fps) / fps % 100;
    composer.render();
    // 景深多做一次交换，下一帧的场景仍写入附带深度的目标。
    if (attached) composer.swapBuffers();
  };
  return {
    setFocus: (distance, strength, limit) => pass.setFocus(distance, strength, limit),
    stats: () => ({
      ...pass.profile?.stats(),
      sceneDepth: attached && !!sceneTarget.depthTexture,
      targetBytes: pass.soft.width * pass.soft.height * 8 + sceneTarget.width * sceneTarget.height * 4,
    }),
    dispose() {
      grade.applyPreset({}, null, null);
      delete grade.applyPreset;
      delete grade.setScene;
      delete grade.draw;
      delete grade.uniforms.grainLuma;
      delete grade.uniforms.grainSize;
      pass.dispose();
    },
  };
}

function focusProfile(gl) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const samples = [];
  let pending, started, cpuMs = 0, frames = 0;
  return {
    start() {
      started = performance.now();
      if (pending && gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) samples.push(gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(pending);
        pending = null;
      }
      if (timer && !pending && samples.length < 120) {
        pending = gl.createQuery();
        gl.beginQuery(timer.TIME_ELAPSED_EXT, pending);
        return;
      }
      started = -started;
    },
    end() {
      if (started > 0) gl.endQuery(timer.TIME_ELAPSED_EXT);
      cpuMs += performance.now() - Math.abs(started);
      frames++;
    },
    stats() {
      const sorted = [...samples].sort((a, b) => a - b);
      return { gpuSamples: sorted.length, gpuMedianMs: sorted[Math.floor(sorted.length / 2)] ?? null,
        cpuMeanMs: cpuMs / Math.max(1, frames) };
    },
    dispose() { if (pending) gl.deleteQuery(pending); },
  };
}
