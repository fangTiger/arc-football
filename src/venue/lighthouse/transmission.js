import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';

const lensLayer = 3;

export function createLensTransmission(lens, lights) {
  lens.layers.set(lensLayer);
  lights.forEach(light => light.layers.enable(lensLayer));
  const capture = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter,
    depthBuffer: false, generateMipmaps: true,
  });
  const copy = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader,
    fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false,
  });
  const quad = new FullScreenQuad(copy);
  const dimensions = new THREE.Vector2();

  // 用同一帧已解析的城市颜色折射，避免 Three 为这一个透镜重画所有城市建筑。
  lens.material.onBeforeCompile = shader => {
    shader.uniforms.lampCapture = { value: capture.texture };
    shader.uniforms.lampCaptureSize = { value: dimensions };
    shader.fragmentShader = shader.fragmentShader.replace('#include <transmission_pars_fragment>',
      THREE.ShaderChunk.transmission_pars_fragment.replaceAll('transmissionSamplerMap', 'lampCapture')
        .replaceAll('transmissionSamplerSize', 'lampCaptureSize'));
  };

  return {
    render(renderer, scene, camera, buffer, renderBase) {
      renderBase();
      const width = Math.max(1, Math.round(buffer.width / 3)), height = Math.max(1, Math.round(buffer.height / 3));
      dimensions.set(width, height);
      capture.setSize(width, height);
      copy.uniforms.tDiffuse.value = buffer.texture;
      renderer.setRenderTarget(capture);
      quad.render(renderer);
      renderer.setRenderTarget(buffer);
      const { autoClear, transmissionResolutionScale } = renderer;
      const layers = camera.layers.mask;
      try {
        renderer.autoClear = false;
        // 独立层只含透镜和灯，内置预通道不再重复绘制几何。
        renderer.transmissionResolutionScale = .125;
        camera.layers.set(lensLayer);
        renderer.render(scene, camera);
      } finally {
        camera.layers.mask = layers;
        renderer.autoClear = autoClear;
        renderer.transmissionResolutionScale = transmissionResolutionScale;
      }
    },
    dispose() {
      capture.dispose();
      copy.dispose();
      // FullScreenQuad 的四边形几何由所有后期通道共享。
    },
  };
}
