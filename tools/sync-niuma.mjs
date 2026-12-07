// 从 niuma 当前工作目录构建并同步静态游戏，保留源仓库的检出状态。
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = realpathSync(process.env.NIUMA_DIR || resolve(root, '../niuma'));
const target = resolve(root, 'public/games/niuma');
const output = resolve(source, 'dist');
const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' }).trim();

function contains(parent, child) {
  const path = relative(parent, child);
  return path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
}

mkdirSync(dirname(target), { recursive: true });
const targetPath = resolve(realpathSync(dirname(target)), 'niuma');
if (contains(source, targetPath) || contains(targetPath, source)) {
  throw new Error('niuma 源目录与游戏同步目录不能重叠');
}

const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const commit = git('rev-parse', 'HEAD');
if (!existsSync(resolve(source, 'node_modules'))) {
  execFileSync('npm', ['ci'], { cwd: source, stdio: 'inherit' });
}
execFileSync('npm', ['run', 'build'], { cwd: source, stdio: 'inherit' });
if (!statSync(resolve(output, 'index.html'), { throwIfNoEntry: false })?.isFile()) {
  throw new Error('niuma 的 dist 缺少 index.html');
}
const builtAt = new Date().toISOString();

rmSync(targetPath, { recursive: true, force: true });
cpSync(output, targetPath, { recursive: true });
writeFileSync(resolve(targetPath, 'VERSION.json'), JSON.stringify({ branch, commit, builtAt }, null, 2) + '\n');
console.log('已同步合成大牛马 ' + branch + ' @ ' + commit + ' 到 public/games/niuma/');
