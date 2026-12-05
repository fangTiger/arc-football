import { HalfFloatType, ShaderMaterial, WebGLRenderTarget } from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SCREEN_VERTEX = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

// 在线性 HDR 空间合成两幅画面，再交给同一条后期链。
export class DualPass extends RenderPass {
  constructor(scale = 1, directSingle = scale === 1) {
    super(null, null);
    this.scale = scale;
    this.directSingle = directSingle;
    this.a = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    this.b = this.a.clone();
    this.quad = new FullScreenQuad(new ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tA: { value: this.a.texture }, tB: { value: this.b.texture }, mask: { value: null },
        masked: { value: false }, inside: { value: 0 }, outside: { value: 0 },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: `uniform sampler2D tA,tB,mask; uniform bool masked; uniform float inside,outside; varying vec2 vUv;
        void main(){ float m=masked?mix(outside,inside,texture2D(mask,vUv).r):inside;
          gl_FragColor=mix(texture2D(tA,vUv),texture2D(tB,vUv),m); }`,
    }));
  }

  setViews(scene, camera, nextScene, nextCamera) {
    Object.assign(this, { scene, camera, nextScene, nextCamera });
  }

  // 遮罩红通道为白的位置使用 mix，黑色的位置使用 outside。
  setMix(mix, mask = null, outside = mix) {
    const u = this.quad.material.uniforms;
    u.inside.value = mix;
    u.outside.value = mask ? outside : mix;
    u.mask.value = mask;
    u.masked.value = Boolean(mask);
  }

  setSize(w, h) {
    const width = Math.max(1, Math.floor(w * this.scale)), height = Math.max(1, Math.floor(h * this.scale));
    this.a.setSize(width, height);
    this.b.setSize(width, height);
  }

  render(renderer, write, read) {
    const { scene, camera, renderToScreen } = this;
    const { inside, outside } = this.quad.material.uniforms;
    const onlyA = inside.value <= 0 && outside.value <= 0;
    if (!this.nextScene || (onlyA && this.directSingle)) {
      super.render(renderer, write, read);
      return;
    }
    try {
      if (inside.value >= 1 && outside.value >= 1) {
        this.scene = this.nextScene;
        this.camera = this.nextCamera;
        super.render(renderer, write, read);
        return;
      }
      this.renderToScreen = false;
      super.render(renderer, write, this.a);
      if (!onlyA) {
        this.scene = this.nextScene;
        this.camera = this.nextCamera;
        super.render(renderer, write, this.b);
      }
      renderer.setRenderTarget(renderToScreen ? null : read);
      this.quad.render(renderer);
    } finally {
      Object.assign(this, { scene, camera, renderToScreen });
    }
  }

  dispose() {
    this.a.dispose();
    this.b.dispose();
    this.quad.material.dispose();
    this.quad.dispose();
  }
}
