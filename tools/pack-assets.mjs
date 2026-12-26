// 素材打包：把网格、模型和底图几何无损压成 .pack，页面由 src/world/unpack.js 还原。
// 打包：MESHOPT=meshoptimizer 包目录 node tools/pack-assets.mjs 文件...      （写出同名 .pack，核对无误后删除原文件）
// 还原：node tools/pack-assets.mjs --unpack 输出目录 文件.pack...              （给 Blender 脚本等工具用）
// 贴图：SHARP=sharp 包目录 node tools/pack-assets.mjs --webp 文件.png|jpg...   （PNG 转无损，JPEG 转高质量 WebP）
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { unpack } from '../src/world/unpack.js';

const small = data => gzipSync(data, { level: 9 }).length, kB = size => (size / 1024).toFixed(0) + ' kB';

/** 按文件内容列出数据段：[起点, 长度, 候选步长, 列数]。没有列到的区间原样存放。 */
async function layout(file, bytes) {
  const name = basename(file).replace(/\.\w+$/, ''), info = async () => JSON.parse(await readFile(file.replace(/\.\w+$/, '.json'), 'utf8'));
  if (extname(file) === '.glb') {
    const head = bytes.readUInt32LE(12), { bufferViews, accessors, meshes } = JSON.parse(bytes.subarray(20, 20 + head)), start = 28 + head;
    if (bufferViews.some(({ extensions }) => extensions)) return []; // 已经压缩过，只需外层 gzip
    const faces = new Set(meshes.flatMap(({ primitives }) => primitives.map(({ indices }) => indices)));
    return accessors.map(({ bufferView, componentType, count, type }, i) => {
      const { byteOffset = 0, byteLength } = bufferViews[bufferView], unit = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[componentType];
      return [start + byteOffset, byteLength, [faces.has(i) ? -unit : byteLength / count], 1, type];
    });
  }
  if (/^(people|staff|players)$/.test(name)) {
    const { people, clips, bones } = await info();
    return [...people.flatMap(({ levels }) => levels.flatMap(({ at, vertices, indices }) => [...at.slice(0, 5).map((from, i) => [from, vertices * (i ? 4 : 8), [i ? 4 : 8]]), [at[5], indices * 2, [-2]]])),
      ...clips.flatMap(({ turns, places, frames }) => [[turns, frames * bones * 8, [8], bones], [places, frames * 12, [12]]])];
  }
  if (name === 'landmarks') return Object.values((await info()).models).map(({ offset, quads }) => [offset, quads * 48, [12, 24, 48]]);
  if (name === 'market') return Object.values((await info()).models).flatMap(({ at, vertices, index, indices }) => [[at, vertices * 12, [4, 12]], [index, indices * 2, [-2]]]);
  if (name === 'kerb') return [[0, bytes.length, [4, 8]]];
  return [];
}

async function pack(file, encoder) {
  const bytes = await readFile(file), parts = [], bodies = [], raw = bytes.subarray.bind(bytes);
  const add = (from, length, strides = [], columns = 1) => {
    if (!length) return;
    let best = { body: raw(from, from + length), note: [length, length, 0] };
    for (const stride of strides) {
      if (length % Math.abs(stride) || (stride > 0 && (stride % 4 || stride > 256))) continue;
      let source = new Uint8Array(raw(from, from + length)); // 复制一份，保证对齐
      if (columns > 1) {
        const turned = new Uint8Array(length), rows = length / stride / columns;
        for (let column = 0, at = 0; column < columns; column++) for (let row = 0; row < rows; row++, at += stride) turned.set(source.subarray((row * columns + column) * stride, (row * columns + column + 1) * stride), at);
        source = turned;
      }
      const body = Buffer.from(stride < 0 ? encoder.encodeIndexSequence(source, length / -stride, -stride) : encoder.encodeGltfBuffer(source, length / stride, stride, 'ATTRIBUTES'));
      if (small(body) < small(best.body)) best = { body, note: columns > 1 ? [length, body.length, stride, columns] : [length, body.length, stride] };
    }
    parts.push(best.note);
    bodies.push(best.body);
  };
  let done = 0;
  for (const [from, length, strides, columns] of (await layout(file, bytes)).sort((a, b) => a[0] - b[0])) {
    if (from < done) throw new Error(file + ' 的数据段重叠');
    add(done, from - done);
    add(from, length, strides, columns);
    done = from + length;
  }
  add(done, bytes.length - done);
  const about = Buffer.from(JSON.stringify({ size: bytes.length, parts })), head = Buffer.alloc(4);
  head.writeUInt32LE(about.length);
  const packed = gzipSync(Buffer.concat([head, about, ...bodies]), { level: 9 });
  if (!bytes.equals(Buffer.from(await unpack(packed)))) throw new Error(file + ' 还原后与原文件不一致');
  const goal = file.replace(/\.\w+$/, '.pack');
  await writeFile(goal, packed);
  await rm(file);
  console.log(goal, kB(bytes.length), '→', kB(packed.length));
}

async function webp(file, sharp) {
  const lossless = extname(file) === '.png', goal = file.replace(/\.\w+$/, '.webp'), pixels = source => sharp(source).ensureAlpha().raw().toBuffer();
  const before = await readFile(file), after = await sharp(before).webp(lossless ? { lossless, effort: 6, exact: true } : { quality: 88, effort: 6, smartSubsample: true }).toBuffer();
  if (lossless && !(await pixels(before)).equals(await pixels(after))) throw new Error(file + ' 转换后像素不一致');
  await writeFile(goal, after);
  await rm(file);
  console.log(goal, kB(before.length), '→', kB(after.length));
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--unpack') {
  const [folder, ...files] = rest;
  await mkdir(folder, { recursive: true });
  for (const file of files) {
    const bytes = Buffer.from(await unpack(await readFile(file)));
    await writeFile(join(folder, basename(file, '.pack') + (bytes.toString('latin1', 0, 4) === 'glTF' ? '.glb' : '.bin')), bytes);
  }
} else if (mode === '--webp') {
  const { default: sharp } = await import(join(process.env.SHARP, 'dist/index.cjs'));
  await Promise.all(rest.map(file => webp(file, sharp)));
} else if (mode) {
  const { MeshoptEncoder } = await import(join(process.env.MESHOPT, 'index.js'));
  await MeshoptEncoder.ready;
  for (const file of [mode, ...rest]) await pack(file, MeshoptEncoder);
}
