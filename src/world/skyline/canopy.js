// 行道树冠与院落灯：各用一次点精灵绘制，沿现有道路和楼体布置，不占用道路和楼体。
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import { canvas, rng } from '../kit.js';
import { groveClear } from '../cbd.js';
import { snowGLSL, snowUniforms } from '../snow-cover.js';
import { LAMP_GLSL, LAMP_U } from '../facade.js';
import { fogDensity, HFOG_GLSL } from '../atmos.js';
import { inDark, onLand } from '../world.js';
import { inSite } from '../site-footprint.js';
import { GLOW_GLSL } from './glow.js';

/** 四种树冠：由下往上叠画叶簇，上方亮、边缘参差。红通道为明暗，透明通道为轮廓。 */
function leafTexture() {
  const size = 256, random = rng(903), [sheet, g] = canvas(size * 2, size * 2);
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * size + size / 2, oy = (v >> 1) * size + size / 2, lobes = [];
    for (let i = 0; i < 9 + v; i++) {
      const a = random() * 6.283, r = Math.sqrt(random()) * size * .27;
      lobes.push([Math.cos(a) * r, Math.sin(a) * r * .9, size * (.10 + random() * .085)]);
    }
    lobes.sort((a, b) => b[1] - a[1]);
    for (const [lx, ly, lr] of lobes) for (let i = 0; i < 190; i++) {
      const a = random() * 6.283, k = Math.sqrt(random()), x = lx + Math.cos(a) * lr * k, y = ly + Math.sin(a) * lr * k;
      // 叶簇自身的球面明暗，加上整棵树的上亮下暗
      const lit = Math.max(.05, .46 - (y - ly) / lr * .30 - y / size * .55 + (random() - .5) * .34), s = 2 + random() * 5.5;
      g.fillStyle = `rgb(${Math.round(Math.min(1, lit) * 255)},0,0)`;
      g.beginPath();
      g.ellipse(ox + x, oy + y, s, s * .55, random() * 3.14, 0, 6.283);
      g.fill();
    }
  }
  const texture = new CanvasTexture(sheet);
  texture.anisotropy = 4;
  return texture;
}

/** 广场和公园原有的树：读出位置和大小，改用同一批树冠绘制。 */
export function readGroves(groves) {
  const out = [], m = new Matrix4(), at = new Vector3(), scale = new Vector3(), random = rng(66);
  for (const grove of groves) {
    const garden = grove.geometry.type === 'SphereGeometry'; // 场所门前的树：一棵由两团叶子组成，只取大的；花坛里的小叶丛不算
    if (garden) grove.updateWorldMatrix(true, false);
    let lastX = Infinity, lastZ = Infinity;
    for (let i = 0; i < grove.count; i++) {
      grove.getMatrixAt(i, m);
      scale.setFromMatrixScale(m);
      if (garden) m.premultiply(grove.matrixWorld);
      at.setFromMatrixPosition(m);
      if (!garden) { if (scale.x > .01) out.push(at.x, at.y + scale.y * 1.5, at.z, scale.x * 2.5, random() * .8); continue; }
      if (scale.y < 1.5 || Math.hypot(at.x - lastX, at.z - lastZ) < 2.4) continue;
      out.push(at.x, at.y + .3, at.z, scale.y * 1.65, random() * .8);
      lastX = at.x; lastZ = at.z;
    }
  }
  return out;
}

/** 返回每 5 个数一项：x, 高, z, 直径, 种类（负为灯，非负为树的色相随机数） */
export function planCanopy({ roads, clearance }, lots, sites = []) {
  const random = rng(2217), out = [];
  for (const { pts, cls, w, y, zone, name } of roads) {
    if (cls < 1 || y || zone === 'port' || name === 'yard-road') continue;
    const gap = zone === 'sub' ? 30 : cls === 1 ? 15 : 13;
    let next = random() * gap;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, length = Math.hypot(dx, dz);
      for (; next < length; next += gap * (.7 + random() * .6)) for (const side of [-1, 1]) {
        if (random() < .24) continue;
        const off = side * (w / 2 + 2.6 + random() * 1.6), t = next / length;
        const x = ax + dx * t - dz / length * off, z = az + dz * t + dx / length * off, size = 4.6 + random() * 4.2;
        if (clearance(x, z) < size * .34 || !onLand(x, z, 6) || sites.some(site => inSite(site, x, z, size * .4))) continue;
        out.push(x, size * .72, z, size, random());
      }
      next -= length;
    }
  }
  for (const { x, z, w, d, h, rot = 0 } of lots) {
    if (inDark(x, z)) continue;
    const c = Math.cos(rot), s = Math.sin(rot), put = (u, v, y, size, kind) => out.push(x + u * c + v * s, y, z - u * s + v * c, size, kind);
    // 院落里的树和墙外灯
    const count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const side = random() < .5 ? -1 : 1, alongX = random() < .5;
      const u = alongX ? (random() - .5) * w : side * (w / 2 + 3), v = alongX ? side * (d / 2 + 3) : (random() - .5) * d;
      put(u, v, 3 + random() * 2, 2.6 + random() * 2.4, -1 - random());
      if (random() < .6) put(u * 1.12, v * 1.12, 3.6, 5 + random() * 3.6, random());
    }
    if (h > 14 && random() < .35) put((random() - .5) * w * .7, (random() - .5) * d * .7, h + 2, 2.4, -1 - random());
  }
  return new Float32Array(out);
}

const VERTEX = `attribute vec2 aKind; uniform vec2 uView; uniform vec3 uGroveClear; uniform float uSkyline; varying vec4 vLight; varying float vLamp, vHue;
  ${LAMP_GLSL}
  ${GLOW_GLSL}
  ${HFOG_GLSL}
  void main() {
    vec4 eye = viewMatrix * vec4(position, 1.);
    float px = aKind.x * uView.x / max(1., -eye.z);
    vLamp = step(aKind.y, -.5); vHue = abs(aKind.y);
    float see = hFogT(position);
    if (vLamp > .5) {
      float k = fract(vHue);
      vec3 tint = k < .62 ? vec3(1., .64, .30) : k < .88 ? vec3(1., .88, .70) : k < .95 ? vec3(.62, .82, 1.) : vec3(1., .22, .30);
      px = min(px * 1.15, 9. * uView.y);
      vLight = vec4(tint * (.55 + 1.5 * fract(k * 17.3) * fract(k * 17.3)) * see * smoothstep(130., 620., -eye.z), 0.);
    } else {
      vec3 pool = lampAt(position.xz), wide = glowAt(position.xz, 1.);
      vLight = vec4((pool * (1.9 / (max(pool.r, max(pool.g, pool.b)) + .22)) + wide * .30 + vec3(.034, .052, .086)) * see, 1.);
    }
    float floorPx = uView.y * 1.15;
    if (px < floorPx) { vLight.rgb *= vLamp > .5 ? px * px / (floorPx * floorPx) : 1.; vLight.a *= px * px / (floorPx * floorPx); px = floorPx; }
    if (vLamp < .5) px *= 1.28;
    if (distance(position.xz, uGroveClear.xy) < uGroveClear.z) px = 0.;
    vLight *= uSkyline;
    gl_PointSize = min(px, 160. * uView.y);
    gl_Position = projectionMatrix * eye;
  }`;
const FRAGMENT = `uniform sampler2D uLeaf; varying vec4 vLight; varying float vLamp, vHue;
  ${snowGLSL}
  void main() {
    if (vLamp > .5) {
      vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q);
      gl_FragColor = vec4(vLight.rgb * exp(-r * 4.2) * (1. - smoothstep(.7, 1., r)), 0.);
      return;
    }
    float pick = floor(fract(vHue * 37.) * 4.);
    vec2 uv = gl_PointCoord;
    if (fract(vHue * 91.) > .5) uv.x = 1. - uv.x;
    uv = (uv * .98 + .01 + vec2(mod(pick, 2.), floor(pick / 2.))) * .5;
    uv.y = 1. - uv.y;
    vec4 leaf = texture2D(uLeaf, uv);
    float cover = smoothstep(.30, .62, leaf.a), tone = leaf.r / max(leaf.a, .05);
    if (cover < .02) discard;
    vec3 green = mix(vec3(.052, .098, .030), vec3(.108, .110, .036), vHue * vHue), light = vLight.rgb / max(vLight.a, .001);
    vec3 c = green * light * (.10 + 2.1 * tone * tone);
    float cap = max(uSnow, uWinterFrost * .55) * smoothstep(.42, .72, tone);
    c = mix(c, vec3(.42, .46, .54) * light * .55, cap);
    gl_FragColor = vec4(c, 1.) * cover * vLight.a;
  }`;

export function buildCanopy(world, lots, uniforms, groves = []) {
  const sites = Object.values(world.places).map(place => place.site).filter(Boolean);
  const plan = [...readGroves(groves), ...planCanopy(world.roamRoads(), lots, sites)], n = plan.length / 5;
  const at = new Float32Array(n * 3), kind = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    at.set([plan[i * 5], plan[i * 5 + 1], plan[i * 5 + 2]], i * 3);
    kind.set([plan[i * 5 + 3], plan[i * 5 + 4]], i * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('aKind', new BufferAttribute(kind, 2));
  // 预乘透明度：树冠遮住地面，灯点只加亮，同一次绘制完成
  const view = new Vector2(), size = new Vector2();
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, ...LAMP_U, uCityFog: fogDensity, ...snowUniforms(),
      uView: { value: view }, uGroveClear: groveClear, uLeaf: { value: leafTexture() } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthWrite: false, fog: false, blending: 5, blendSrc: 201, blendDst: 205,
  });
  const points = new Points(geometry, material);
  points.name = 'skyline-canopy';
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.raycast = () => {};
  points.onBeforeRender = (renderer, scene, camera) => {
    view.set(camera.projectionMatrix.elements[5] * renderer.getDrawingBufferSize(size).y / 2, renderer.getPixelRatio());
  };
  return points;
}
