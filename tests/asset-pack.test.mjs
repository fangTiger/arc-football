import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import test from 'node:test';
import { unpack } from '../src/world/unpack.js';
import { readPack } from './helpers/pack.mjs';

const root = new URL('../public/assets/', import.meta.url), files = await readdir(root, { recursive: true });

/** 按说明拼一个打包文件。 */
function wrap(about, body) {
  const text = Buffer.from(JSON.stringify(about)), head = Buffer.alloc(4);
  head.writeUInt32LE(text.length);
  return gzipSync(Buffer.concat([head, text, body]));
}

test('打包素材全部能还原，模型文件头正确', async () => {
  const packs = files.filter(name => name.endsWith('.pack'));
  assert.ok(packs.length >= 37, `只有 ${packs.length} 个打包文件`);
  for (const name of packs) {
    const bytes = Buffer.from(await readPack(new URL(name, root)));
    assert.ok(bytes.length > (await stat(new URL(name, root))).size, name + ' 打包后反而更大');
    if (/(kit|cars|props|wear|trees|roadster-2020)\.pack$/.test(name)) {
      assert.equal(bytes.toString('latin1', 0, 4), 'glTF', name);
      assert.equal(bytes.readUInt32LE(8), bytes.length, name + ' 长度与文件头不符');
    }
  }
});

test('发布目录不再有未打包的网格、模型和 PNG', () => {
  assert.equal(files.filter(name => /\.(bin|glb|png)$/.test(name)).join('、'), '');
});

test('说明与内容不符或文件残缺时报错，不返回错误数据', async () => {
  assert.equal(Buffer.from(await unpack(wrap({ size: 3, parts: [[3, 3, 0]] }, Buffer.from('abc')))).toString(), 'abc');
  await assert.rejects(unpack(wrap({ size: 9, parts: [[3, 3, 0]] }, Buffer.from('abc'))), /说明有误/);
  await assert.rejects(unpack(wrap({ size: 2 ** 40, parts: [[2 ** 40, 3, 0]] }, Buffer.from('abc'))), /说明有误/);
  const people = await readFile(new URL('street/people.pack', root));
  await assert.rejects(unpack(people.subarray(0, people.length >> 1)));
});

test('街景素材合计不超过 35 MB', async () => {
  const sizes = await Promise.all(files.filter(name => name.startsWith('street/')).map(async name => (await stat(new URL(name, root))).size));
  const total = sizes.reduce((a, b) => a + b);
  assert.ok(total < 35e6, `街景素材 ${(total / 1e6).toFixed(2)} MB`);
});
