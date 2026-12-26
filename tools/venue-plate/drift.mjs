// 对比隔开一段时间的两次导出，找出随链上数据变化的网格，在旧导出里标成会动。烘进底图的件必须不随数据变。
// 用法：node tools/venue-plate/drift.mjs 旧目录 新目录 [场所...]
import { readdir, readFile, writeFile } from 'node:fs/promises';

const [older, newer, ...only] = process.argv.slice(2);
const files = (await readdir(newer)).filter(name => name.endsWith('.json') && (!only.length || only.includes(name.slice(0, -5))));
for (const file of files) {
  const [before, after] = await Promise.all([older, newer].map(async folder => JSON.parse(await readFile(`${folder}/${file}`, 'utf8'))));
  const look = data => { const table = new Map(data.materials.map(material => [material.id, material])); return mesh => JSON.stringify([mesh.instances, mesh.tints, mesh.seen, table.get(mesh.materials[0]).color, table.get(mesh.materials[0]).opacity]); };
  const [seeOld, seeNew] = [look(before), look(after)], pool = new Map(), marked = [];
  for (const mesh of after.meshes) { if (!pool.has(mesh.key)) pool.set(mesh.key, []); pool.get(mesh.key).push(mesh); }
  before.meshes.forEach((mesh, i) => {
    const twin = pool.get(mesh.key)?.shift();
    if (mesh.people || mesh.moved || twin && !twin.moved && seeOld(mesh) === seeNew(twin)) return;
    mesh.moved = true;
    marked.push(i);
  });
  await writeFile(`${older}/${file}`, JSON.stringify(before));
  console.log(file.slice(0, -5), '新标记', marked.length, marked.join(' '));
}
