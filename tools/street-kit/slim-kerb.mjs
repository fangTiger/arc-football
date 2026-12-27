// 路缘距离图瘦身：只留着色器用得到的数值，分辨率和有用处的精度都不变。
// 用法：SHARP=sharp 包目录 node tools/street-kit/slim-kerb.mjs [--check] public/assets/street/kerb.webp ...
//   红 = 到车道边的距离：着色器只在 -0.9 到 1 米（路缘、积水、石边）和 6.6 米附近（草地边界）取用，两头和中间收平
//   绿 = 到场所用地的距离：着色器改用 plan 里的真实矩形，这一层没有用处，改存与红相同的值（无损 WebP 会先减去绿，等于不占体积）
//   蓝 = 到楼的距离：只用来判断离楼 4 米的草地边界；离路近的地方本来就没有草地，收平
// 贴图取样会在相邻像素之间过渡，所以每一处都多留一个像素对角线的余量，像素大小由同目录的 ground.json 得出。
// --check 按着色器的公式逐像素比较前后结果，不写文件。
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const code = metres => Math.round((.5 + metres / 16) * 255), metres = value => (value / 255 - .5) * 16;
const BLEND = 1; // 草地边界在屏幕上最多过渡这么宽（米）；更远处一个屏幕像素盖住几米地面，差别看不出

/** 原图像素（RGBA）→ 瘦身后的 RGB。span 为一个像素的边长（米）。 */
export function slimKerb(source, pixels, span) {
  const spare = span * Math.SQRT2 + .07, out = Buffer.alloc(pixels * 3); // .07 为一级数值
  const deep = code(-.9 - spare), idle = [code(1 + spare), code(6.6 - BLEND - spare)], near = code(4 - BLEND - spare), far = code(4.16 + BLEND + spare);
  for (let i = 0, from = 0, to = 0; i < pixels; i++, from += 4, to += 3) {
    const road = source[from];
    out[to] = out[to + 1] = road > idle[0] && road < idle[1] ? idle[0] : Math.max(road, deep);
    out[to + 2] = road < idle[1] ? far : Math.min(far, Math.max(near, source[from + 2]));
  }
  return out;
}

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 着色器由路缘图得出的各项结果，at 为 [红, 蓝]（米），wide 为草地边界处一个屏幕像素的跨度。 */
export function kerbLook([road, lot], wide) {
  const lawn = Math.min(road - 6.6, lot - 4);
  return [road < .12 ? 1 : 0, 1 - step(.25, .4, road), road > .55 ? 1 : 0, step(-.9, -.15, road), 1 - step(.9, 1, road), step(-wide, wide, lawn), 1 - step(.16, .16 + wide, lawn)];
}

/** 在像素之间双线性取样，返回差别最大的一项和有差别的取样比例。 */
export function compareKerb(before, after, size, samples = 3e6, wide = .5) {
  let worst = 0, changed = 0, seed = 7;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const read = (data, stride, channel, x, y, fx, fy) => {
    const at = (i, j) => metres(data[((y + j) * size + x + i) * stride + channel]);
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
  };
  for (let n = 0; n < samples; n++) {
    const x = Math.floor(roll() * (size - 1)), y = Math.floor(roll() * (size - 1)), fx = roll(), fy = roll();
    const old = kerbLook([read(before, 4, 0, x, y, fx, fy), read(before, 4, 2, x, y, fx, fy)], wide);
    const now = kerbLook([read(after, 3, 0, x, y, fx, fy), read(after, 3, 2, x, y, fx, fy)], wide);
    const gap = Math.max(...old.map((value, i) => Math.abs(value - now[i])));
    if (gap > 1e-6) changed++;
    worst = Math.max(worst, gap);
  }
  return { worst, changed: changed / samples };
}

if (process.argv[1]?.endsWith('slim-kerb.mjs')) {
  const check = process.argv.includes('--check'), sharp = createRequire(import.meta.url)(process.env.SHARP);
  await Promise.all(process.argv.slice(2).filter(name => name !== '--check').map(async file => {
    const packed = await readFile(file), { data, info: { width, height } } = await sharp(packed).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { rect } = JSON.parse(await readFile(join(dirname(file), 'ground.json'), 'utf8')), slim = slimKerb(data, width * height, rect[2] / width), looks = [.05, .5, 1, 3].map(wide => [wide, compareKerb(data, slim, width, 1e6, wide)]);
    const small = await sharp(slim, { raw: { width, height, channels: 3 } }).webp({ lossless: true, effort: 6 }).toBuffer();
    if (!(await sharp(small).removeAlpha().raw().toBuffer()).equals(slim)) throw new Error(file + ' 转换后像素不一致');
    console.log(`${file} ${(packed.length / 1024).toFixed(0)} → ${(small.length / 1024).toFixed(0)} kB；${looks.map(([wide, { worst, changed }]) => `过渡 ${wide} 米：最大差 ${worst.toFixed(3)}，占 ${(changed * 100).toFixed(4)}%`).join('；')}`);
    if (!check) await writeFile(file, small);
  }));
}
