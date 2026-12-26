// 城市光照图：把现有灯点和窗光按能量累积成一张覆盖全城的低频贴图，供空气、地面和楼体共用。
import { DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, Vector4 } from 'three';

export const GLOW_AREA = { x: -6000, z: -5600, size: 12000 };
const N = 512, CELL = GLOW_AREA.size / N, FAR_ROWS = 168; // 对岸在贴图最北的 3900 米以内

/** 非负数转半精度，只覆盖光照图用到的 0–6，过小的值记为 0。three 自带的转换表会计入首包，这里不引入。 */
export function toHalf(value) {
  if (!(value > 6.2e-5)) return 0;
  const exponent = Math.floor(Math.log2(value));
  return Math.min(0x7bff, (exponent + 15 << 10) + Math.round((value / 2 ** exponent - 1) * 1024));
}

/** 三次盒式模糊近似高斯，半径以格为单位。 */
function blur(data, radius) {
  const line = new Float32Array(N * 3), rows = data.length / N / 3;
  const pass = (stride, step, lines, N) => {
    for (let row = 0; row < lines; row++) {
      const sum = [0, 0, 0], at = i => (row * stride + Math.max(0, Math.min(N - 1, i)) * step) * 3;
      for (let i = -radius; i <= radius; i++) for (let c = 0; c < 3; c++) sum[c] += data[at(i) + c];
      for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) {
        line[i * 3 + c] = sum[c] / (radius * 2 + 1);
        sum[c] += data[at(i + radius + 1) + c] - data[at(i - radius) + c];
      }
      for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) data[at(i) + c] = line[i * 3 + c];
    }
  };
  for (let i = 0; i < 3; i++) { pass(N, 1, rows, N); pass(1, N, N, rows); }
}

/**
 * @param {ArrayLike<number>} lamps 每 7 个数一盏灯：x, y, z, r, g, b, size
 * @param {{x: number, z: number, w: number, d: number, h: number}[]} lots 楼体，按立面面积折算窗光
 * @param {ArrayLike<number>} far 对岸的灯，格式同 lamps。单独累积，不影响本岸的亮度基准
 */
export function accumulateGlow(lamps, lots, far = []) {
  const data = new Float32Array(N * N * 3);
  const add = (x, z, r, g, b, into = data) => {
    const u = Math.floor((x - GLOW_AREA.x) / CELL), v = Math.floor((z - GLOW_AREA.z) / CELL);
    const i = (v * N + u) * 3;
    if (u < 0 || v < 0 || u >= N || i >= into.length) return;
    into[i] += r; into[i + 1] += g; into[i + 2] += b;
  };
  for (let i = 0; i < lamps.length; i += 7) add(lamps[i], lamps[i + 2], lamps[i + 3], lamps[i + 4], lamps[i + 5]);
  for (const { x, z, w, d, h } of lots) {
    const k = (w + d) * h * 1.6e-4;
    add(x, z, k, k * .72, k * .46);
  }
  // 各城区的灯色染到楼脚和空气里，同时混入一部分暖调，避免过艳
  for (let i = 0; i < data.length; i += 3) {
    const l = data[i] * .3 + data[i + 1] * .55 + data[i + 2] * .15;
    data[i] = data[i] * .46 + l * .66; data[i + 1] = data[i + 1] * .46 + l * .46; data[i + 2] = data[i + 2] * .46 + l * .285;
  }
  blur(data, 2);
  // 以主城区的常见亮度为 1，灯点数量变化时画面亮度保持稳定
  const levels = [];
  for (let i = 0; i < data.length; i += 3) if (data[i] > 1e-3) levels.push(data[i]);
  levels.sort((a, b) => a - b);
  const unit = levels[Math.floor(levels.length * .9)] || 1;
  const shore = new Float32Array(N * FAR_ROWS * 3);
  for (let i = 0; i < far.length; i += 7) add(far[i], far[i + 2], far[i + 3], far[i + 4], far[i + 5], shore);
  if (far.length) blur(shore, 1);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(6, (data[i] + (shore[i] ?? 0)) / unit);
  return data;
}

export function glowTexture(lamps, lots, far) {
  const data = accumulateGlow(lamps, lots, far), half = new Uint16Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 3; c++) half[i * 4 + c] = toHalf(data[i * 3 + c]);
    half[i * 4 + 3] = toHalf(1);
  }
  const texture = new DataTexture(half, N, N, RGBAFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export const glowUniforms = texture => ({
  uGlowMap: { value: texture },
  uGlowRect: { value: new Vector4(GLOW_AREA.x, GLOW_AREA.z, 1 / GLOW_AREA.size, 1 / GLOW_AREA.size) },
});
/** level 为贴图层级：0 约 25 米，每加一级范围翻倍。 */
export const GLOW_GLSL = `uniform sampler2D uGlowMap; uniform vec4 uGlowRect;
  vec3 glowAt(vec2 p, float level) { return textureLod(uGlowMap, (p - uGlowRect.xy) * uGlowRect.zw, level).rgb; }`;
