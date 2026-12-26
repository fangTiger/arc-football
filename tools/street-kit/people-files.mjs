// 列出行人素材的下载清单（curl 配置格式）。人物与动作名单以 blender/people.py 为准。
// 用法：node people-files.mjs 保存目录
import { existsSync, readFileSync } from 'node:fs';

const root = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/';
const target = process.argv[2], script = readFileSync(new URL('blender/people.py', import.meta.url), 'utf8');
const names = new Set(script.match(/'(?:Business|Female|Male)_[A-Za-z]+_\d+'/g).map(text => text.slice(1, -1)));
const moves = new Set([...script.match(/WALKS = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g), ...script.matchAll(/\('([a-z_0-9]+)', '(?:stand|talk|listen|phone)'\)/g)].map(([, name]) => name));
const reply = await fetch('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1');
if (!reply.ok) throw new Error('素材目录读取失败：' + reply.status);
const { tree } = await reply.json();
for (const { path } of tree) {
  const file = path.split('/').at(-1), person = path.split('/')[3];
  let save;
  if (path.startsWith('Assets/Avatars/') && names.has(person) && (file === person + '.fbx' || /_(body_color|body_normal|head_color|opacity_color)\.tga$/.test(file))) save = `av/${person}/${file}`;
  else if (path.startsWith('Assets/Animations/') && moves.has(file.replace('.max.fbx', '').slice(2)) && /^[fm]_/.test(file)) save = `anim/${file.replace('.max', '')}`;
  if (save && !existsSync(`${target}/${save}`)) console.log(`url = "${root}${path.slice(7)}"\noutput = "${target}/${save}"`);
}
