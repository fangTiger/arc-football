import * as THREE from 'three';
import { canvas } from '../render/textures.js';

/** 水面波纹法线贴图（多组正弦叠加的高度场求导，可平铺） */
export function rippleNormal(size = 256) {
  const [c, g] = canvas(size, size), img = g.createImageData(size, size), wide = size + 2, field = new Float64Array(wide * wide), wave = (x, y) => {
    let h = 0; for (const [kx, ky, a] of [[3, 1, 1], [1, 4, .7], [5, -2, .5], [-2, 7, .35], [9, 5, .2]]) h += a * Math.sin((kx * x + ky * y) / size * Math.PI * 2);
    return h; };
  // 每个高度要被相邻四个像素用到，先算好存下，四周各多一格
  for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) field[y * wide + x] = wave(x - 1, y - 1);
  const H = (x, y) => field[(y + 1) * wide + x + 1];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), n = Math.hypot(dx, dy, 2), i = (y * size + x) * 4;
    img.data[i] = (-dx / n * .5 + .5) * 255; img.data[i + 1] = (-dy / n * .5 + .5) * 255; img.data[i + 2] = (2 / n * .5 + .5) * 255; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function waterMaterial(color, repeats, coastal = false) {
  const n = rippleNormal(); n.repeat.setScalar(repeats);
  const m = new THREE.MeshStandardMaterial({ color: '#04070d', roughness: .3, metalness: .9, emissive: '#000000', normalMap: n, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: .05 });
  // 夜景水面不该反射 RoomEnvironment 的室内灯板，只保留 15% 的间接镜面；
  // 水面反射天色——掠射角（菲涅尔）越大越接近天空颜色，俯视时接近黑
  // 细波纹法线把连续亮带打碎成碎片，远海几乎全暗。
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyW = { value: new THREE.Color(color) };
    sh.fragmentShader = 'uniform vec3 uSkyW;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 5.); totalEmissiveRadiance += uSkyW * (.035 + .3 * fr) * (.55 + .9 * clamp(normal.x * 6. + .5, 0., 1.)); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= .08;');
    if (coastal) {
      sh.vertexShader = 'attribute vec2 banks; varying vec2 vBanks;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vBanks = banks;');
      sh.fragmentShader = 'varying vec2 vBanks;\n' + sh.fragmentShader
        .replace('#include <lights_fragment_begin>', `{
          // 在相机空间用平坦水面的法线计算远海亮度，避免法线贴图打碎地平线。
          float grazing = pow(1. - clamp(dot(normalize(vViewPosition), nonPerturbedNormal), 0., 1.), 4.);
          totalEmissiveRadiance += uSkyW * (.07 + .60 * grazing);
          float nearBank = exp(-max(vBanks.x, 0.) / 15.);
          float farBank = exp(-max(vBanks.y - 24., 0.) / 19.) * smoothstep(14., 24., vBanks.y);
          float coast = (nearBank + farBank * .72) * (.40 + .60 * grazing);
          totalEmissiveRadiance += vec3(.094,.056,.031) * coast;
        }
        #include <lights_fragment_begin>`);
    }
  };
  m.customProgramCacheKey = () => coastal ? 'water-coastal' : 'water';
  return m;
}
