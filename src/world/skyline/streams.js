// 主干道车流：沿道路中心线移动的灯点，一次实例化绘制。近处渐隐，由带车身的环境车流接手。
import {
  AdditiveBlending, DataTexture, DoubleSide, FloatType, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, RGBAFormat, ShaderMaterial,
} from 'three';
import { rng } from '../kit.js';

const WIDTH = 1024, STEP = 12;
// 按道路等级：每方向车距（米）、车速（米/秒）、车道数
const FLOW = [[17, 23, 3], [20, 15, 2], [46, 11, 1]];

export function planStreams(roads) {
  const random = rng(4107), points = [], cars = [];
  for (const { pts, cls, y, w } of roads) {
    if (cls > 2) continue;
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = at.at(-1);
    if (length < 60) continue;
    const steps = Math.ceil(length / STEP), start = points.length / 4;
    for (let j = 0, i = 0; j <= steps; j++) {
      const d = j / steps * length;
      while (i + 2 < pts.length && at[i + 1] < d) i++;
      const t = (d - at[i]) / Math.max(1e-3, at[i + 1] - at[i]), height = y ? y[Math.round((i + t) / (pts.length - 1) * (y.length - 1))] : 0;
      points.push(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, height + 1.6, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, 1);
    }
    const [gap, speed, lanes] = FLOW[cls];
    for (const way of [-1, 1]) {
      // 车流有疏有密：相邻车距在 0.35–2.2 倍之间变化，成串出现
      for (let d = random() * gap; d < length; d += gap * (.35 + 1.85 * random() ** 2)) {
        const lane = (.09 + (Math.floor(random() * lanes) + .5) / lanes * .33) * w;
        cars.push({ start, steps, length, lane, way, phase: d / length, speed: speed * (.85 + random() * .3), power: .55 + random() * .75 });
      }
    }
  }
  return { points, cars };
}

const VERTEX = `uniform sampler2D uPath; uniform float uSkyTimer, uSkyline; attribute vec4 aPath, aCar; varying vec2 vAt; varying vec3 vTint;
  vec3 pointAt(int i) { return texelFetch(uPath, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0).xyz; }
  void main() {
    float raw = fract(aCar.x + uSkyTimer * aCar.y / aPath.z), along = aCar.w > 0. ? raw : 1. - raw, at = along * aPath.y;
    int k = int(min(at, aPath.y - 1.));
    vec3 a = pointAt(int(aPath.x) + k), b = pointAt(int(aPath.x) + k + 1), p = mix(a, b, at - float(k));
    vec2 go = normalize(b.xz - a.xz + 1e-5) * aCar.w, side = vec2(-go.y, go.x);
    p.xz += side * aPath.w;
    vec3 eye = cameraPosition - p; float dist = length(eye);
    float facing = dot(normalize(eye.xz + 1e-5), go);
    // 迎面是白色头灯，背向是红色尾灯，侧面两者都暗
    float head = smoothstep(-.12, .30, facing);
    vec3 tint = mix(vec3(1.05, .070, .030) * .85, vec3(1., .86, .66) * 1.5, head);
    float unit = dist * .00062, reach = max(5.2, unit * 3.4), wide = max(1.5, unit * 1.25);
    float ends = smoothstep(0., .02, raw) * (1. - smoothstep(.98, 1., raw));
    vTint = tint * aCar.z * ends * uSkyline * smoothstep(380., 950., dist) * exp(-dist * 7e-5);
    vAt = position.xy * 2.;
    p.xz += go * position.y * reach * 2. + side * position.x * wide * 2.;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
const FRAGMENT = `varying vec2 vAt; varying vec3 vTint;
  void main() {
    float r = dot(vAt, vAt); if (r > 1.) discard;
    gl_FragColor = vec4(vTint * exp(-r * 3.2) * (1. - r), 1.);
  }`;

export function buildStreams(roads, uniforms) {
  const { points, cars } = planStreams(roads);
  const rows = Math.max(1, Math.ceil(points.length / 4 / WIDTH)), data = new Float32Array(WIDTH * rows * 4);
  data.set(points);
  const path = new DataTexture(data, WIDTH, rows, RGBAFormat, FloatType);
  path.needsUpdate = true;
  const geometry = new PlaneGeometry(1, 1), track = new Float32Array(cars.length * 4), car = new Float32Array(cars.length * 4);
  cars.forEach(({ start, steps, length, lane, way, phase, speed, power }, i) => {
    track.set([start, steps, length, lane], i * 4);
    car.set([phase, speed, power, way], i * 4);
  });
  geometry.setAttribute('aPath', new InstancedBufferAttribute(track, 4));
  geometry.setAttribute('aCar', new InstancedBufferAttribute(car, 4));
  const mesh = new InstancedMesh(geometry, new ShaderMaterial({
    uniforms: { ...uniforms, uPath: { value: path } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, forceSinglePass: true, fog: false,
  }), cars.length);
  mesh.name = 'skyline-streams';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.raycast = () => {};
  let ambient;
  return {
    mesh,
    /** 时光机回放按当时的活跃度减少环境车流，这里按同一比例跟随。 */
    update(scene) {
      ambient ??= scene.getObjectByName('ambient-traffic-lights');
      const full = ambient?.instanceMatrix.count;
      mesh.count = full ? Math.ceil(cars.length * Math.min(1, ambient.count / full)) : cars.length;
    },
    dispose() { path.dispose(); mesh.dispose(); },
  };
}
