// 漫游期间的画面输出：调色结果写到普通画布，再做一次画面级抗锯齿，替代场景画布上的多重采样。
import { HalfFloatType, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// 按亮度找边缘，沿边缘方向取样混合；细线两侧反差大时收窄取样，避免抹糊招牌文字
const smoothEdges = () => new ShaderMaterial({
  depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, uTexel: { value: new Vector2() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
    float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
    void main() {
      vec4 here = texture2D(tDiffuse, vUv);
      float nw = lum(texture2D(tDiffuse, vUv + vec2(-.5, -.5) * uTexel).rgb), ne = lum(texture2D(tDiffuse, vUv + vec2(.5, -.5) * uTexel).rgb);
      float sw = lum(texture2D(tDiffuse, vUv + vec2(-.5, .5) * uTexel).rgb), se = lum(texture2D(tDiffuse, vUv + vec2(.5, .5) * uTexel).rgb);
      float m = lum(here.rgb), low = min(m, min(min(nw, ne), min(sw, se))), high = max(m, max(max(nw, ne), max(sw, se)));
      if (high - low < max(.022, high * .09)) { gl_FragColor = here; return; }
      vec2 along = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
      along = clamp(along / (min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * .03, .004)), -8., 8.) * uTexel;
      vec3 near = .5 * (texture2D(tDiffuse, vUv - along / 6.).rgb + texture2D(tDiffuse, vUv + along / 6.).rgb);
      vec3 wide = near * .5 + .25 * (texture2D(tDiffuse, vUv - along * .5).rgb + texture2D(tDiffuse, vUv + along * .5).rgb);
      float w = lum(wide);
      gl_FragColor = vec4(w < low || w > high ? near : wide, here.a);
    }`,
});

/**
 * 接管后期链的最后两步。原本调色结果会写回带多重采样和深度的场景画布，整屏白做一次采样合并。
 * @returns {() => void} 还原函数
 */
export function lightenOutput({ composer, grade }) {
  const output = composer.passes[composer.passes.indexOf(grade) - 1];
  if (!output?.uniforms?.toneMappingExposure) return null;
  const [toned, clean] = [0, 1].map(() => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }));
  const material = smoothEdges(), quad = new FullScreenQuad(material), draw = output.render, finish = grade.render;
  output.render = function (renderer, write, read, ...rest) {
    for (const target of [toned, clean]) target.setSize(read.width, read.height);
    draw.call(this, renderer, toned, read, ...rest);
    material.uniforms.tDiffuse.value = toned.texture;
    material.uniforms.uTexel.value.set(1 / read.width, 1 / read.height);
    renderer.setRenderTarget(clean);
    quad.render(renderer);
  };
  grade.render = function (renderer, write, read, ...rest) { finish.call(this, renderer, write, clean, ...rest); };
  return () => {
    delete output.render;
    delete grade.render;
    for (const resource of [toned, clean, material, quad]) resource.dispose();
  };
}
