// 下载 Poly Haven 素材：贴图取 diff / nor_gl / arm，模型取 glTF，HDRI 取 hdr。每个文件按接口给出的 MD5 校验，不符则不写盘
import { createHash } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
const [out, ...specs] = process.argv.slice(2);
const get = async u => { const r = await fetch(u, { headers: { 'user-agent': 'asset-preview/1.0' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw Error(r.status + ' ' + u); return r; };
const save = async ({ url, md5 }, path) => { await mkdir(dirname(path), { recursive: true }); const b = Buffer.from(await (await get(url)).arrayBuffer()); if (!md5 || createHash('md5').update(b).digest('hex') !== md5) throw Error('校验不符 ' + url); await writeFile(path, b); return b.length; };
await Promise.all(specs.map(async spec => {
  const [id, kind, res] = spec.split(':');
  try {
    const f = await (await get(`https://api.polyhaven.com/files/${id}`)).json(), dir = join(out, id); let n = 0;
    if (kind === 'tex') for (const [k, name] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['arm', 'arm'], ['Rough', 'rough']]) { if (k === 'Rough' && f.arm) continue; if (f[k]) n += await save(f[k][res].jpg, join(dir, name + '.jpg')); else console.log(id, '缺', k); }
    else if (kind === 'hdr') n += await save(f.hdri[res].hdr, join(dir, 'env.hdr'));
    else { const g = f.gltf[res].gltf; n += await save(g, join(dir, id + '.gltf')); for (const [p, v] of Object.entries(g.include)) { if (normalize(p).startsWith('..')) throw Error('路径异常'); n += await save(v, join(dir, normalize(p))); } }
    console.log(id, (n / 1e6).toFixed(1) + ' MB');
  } catch (e) { console.log(id, '失败', e.message); process.exitCode = 1; }
}));
