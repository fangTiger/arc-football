// three 0.180 自带的解码器只认第 0 版顶点编码，因此用 glTF 兼容接口。
// 把 Blender 写出的原始几何量化并压缩，连同底图放进 public/assets/venue/plate/。
// 用法：MESHOPT=meshoptimizer 包目录 node tools/venue-plate/pack.mjs 输出目录 场所...
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { MeshoptEncoder } = await import(join(process.env.MESHOPT, 'index.js'));
await MeshoptEncoder.ready;
const [out, ...ids] = process.argv.slice(2), goal = new URL('../../public/assets/venue/plate/', import.meta.url).pathname;
await mkdir(goal, { recursive: true });
await Promise.all(ids.map(async id => {
  const [pos, idx, info] = await Promise.all([readFile(`${out}/${id}.pos`), readFile(`${out}/${id}.idx`), readFile(`${out}/${id}.raw.json`, 'utf8').then(JSON.parse)]);
  const position = new Float32Array(pos.buffer, pos.byteOffset, pos.length / 4), index = new Uint32Array(idx.buffer, idx.byteOffset, idx.length / 4), count = position.length / 3;
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) { low[i % 3] = Math.min(low[i % 3], position[i]); high[i % 3] = Math.max(high[i % 3], position[i]); }
  const step = Math.max(...high.map((v, k) => v - low[k])) / 65535, packed = new Uint16Array(count * 4), [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
  for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < 3; k++) packed[remap[i] * 4 + k] = Math.round((position[i * 3 + k] - low[k]) / step);
  const vertices = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(packed.buffer, 0, unique * 8), unique, 8, 'ATTRIBUTES'), faces = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(index.buffer, index.byteOffset, index.byteLength), index.length, 4, 'TRIANGLES');
  const bin = Buffer.concat([vertices, faces]);
  await writeFile(`${goal}${id}.bin`, bin);
  await copyFile(`${out}/${id}.webp`, `${goal}${id}.webp`);
  if (info.back) await copyFile(`${out}/${id}-back.webp`, `${goal}${id}-back.webp`);
  if (info.sides) await copyFile(`${out}/${id}-side.webp`, `${goal}${id}-side.webp`);
  await writeFile(`${goal}${id}.json`, JSON.stringify({ ...info, low, step, vertices: unique, indices: index.length, split: vertices.length }));
  console.log(id, '面', index.length / 3, '几何', (bin.length / 1024).toFixed(0) + ' kB', '底图', ((await stat(`${goal}${id}.webp`)).size / 1024).toFixed(0) + ' kB');
}));
