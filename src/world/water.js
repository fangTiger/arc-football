import * as THREE from 'three';
import { canvas } from '../render/textures.js';

/** 水面波纹法线贴图（多组正弦叠加的高度场求导，可平铺） */
export function rippleNormal(size = 256) {
  const [c, g] = canvas(size, size), img = g.createImageData(size, size), H = (x, y) => {
    let h = 0; for (const [kx, ky, a] of [[3, 1, 1], [1, 4, .7], [5, -2, .5], [-2, 7, .35], [9, 5, .2]]) h += a * Math.sin((kx * x + ky * y) / size * Math.PI * 2);
    return h; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), n = Math.hypot(dx, dy, 2), i = (y * size + x) * 4;
    img.data[i] = (-dx / n * .5 + .5) * 255; img.data[i + 1] = (-dy / n * .5 + .5) * 255; img.data[i + 2] = (2 / n * .5 + .5) * 255; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function waterMaterial(color, repeats) {
  const n = rippleNormal(); n.repeat.setScalar(repeats);
  const m = new THREE.MeshStandardMaterial({ color: '#04070d', roughness: .3, metalness: .9, emissive: '#000000', normalMap: n, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: .05 });
  // 夜景水面不该反射 RoomEnvironment 的室内灯板（v3 收尾查出的白斑来源），只保留 15% 的间接镜面；
  // v5：水面反射天色——掠射角（菲涅尔）越大越接近天空颜色，俯视时接近黑
  // v6.1：天光反射压到 v5 的约 35%（.12+.88·fr → .035+.30·fr），并用细波纹法线把连续亮带打碎成碎片（±45%），远海几乎全暗
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyW = { value: new THREE.Color(color) };
    sh.fragmentShader = 'uniform vec3 uSkyW;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 5.); totalEmissiveRadiance += uSkyW * (.035 + .3 * fr) * (.55 + .9 * clamp(normal.x * 6. + .5, 0., 1.)); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= .08;');
  };
  return m;
}
