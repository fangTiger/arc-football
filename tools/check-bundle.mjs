// 城市构建体积和源码自查。Vite 的 kB 单位为 1,000 字节。
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'));
const logDir = new URL('log/', root);
mkdirSync(logDir, { recursive: true });
function log(message) {
  console.log(message);
  appendFileSync(new URL('e2e-city_2026-12-05.log', logDir), message + '\n');
}

const size = file => gzipSync(readFileSync(new URL(file, dist))).length;
function budget(label, files, max) {
  const bytes = files.reduce((total, file) => total + size(file), 0);
  log(label + ' ' + (bytes / 1000).toFixed(3) + ' kB gzip，预算 ' + max / 1000 + ' kB · ' + files.join('、'));
  assert.ok(bytes <= max, label + '超出体积预算');
}

// 递归计入 Vite 记录的静态依赖和样式，扣除已随首屏下载的资源。
function related(entry, shared = []) {
  const seen = new Set();
  const files = new Set();
  function visit(key) {
    if (seen.has(key)) return;
    seen.add(key);
    const asset = manifest[key];
    assert.ok(asset, '构建清单缺少 ' + key);
    for (const file of [asset.file, ...(asset.css ?? []), ...(asset.assets ?? [])]) files.add(file);
    for (const imported of asset.imports ?? []) visit(imported);
  }
  visit(entry);
  return [...files].filter(file => !shared.includes(file));
}

const index = manifest['index.html'].file;
assert.match(index, /^assets\/index-[^/]+\.js$/);
const initial = related('index.html');
budget('首包 JavaScript', initial.filter(file => file.endsWith('.js')), 210070);
const city = manifest['src/scenes/city.js'].file;
assert.match(city, /^assets\/city-[^/]+\.js$/);
budget('3D 城市分块', [city], 60000);
const registry = manifest['index.html'].dynamicImports.find(key => manifest[key]?.name === 'registry');
assert.ok(registry, '构建清单缺少场所注册入口');
budget('场所注册与共享组件', related(registry, initial), 60000);
const interiors = manifest[registry].dynamicImports ?? [];
const mint = 'src/venue/mint/index.js';
assert.ok(interiors.includes(mint), '造币厂应按需加载');
assert.ok(!initial.includes(manifest[mint].file), '造币厂分块不能进入首包依赖');
const registryFiles = related(registry, initial);
const venueFiles = entry => [...new Set([...registryFiles, ...related(entry, initial)])];
budget('造币厂及所需分块', venueFiles(mint), 80000);
const bridge = 'src/venue/bridge/index.js';
assert.ok(interiors.includes(bridge), '跨链桥应按需加载');
assert.ok(!initial.includes(manifest[bridge].file), '跨链桥分块不能进入首包依赖');
budget('跨链桥入口与样式', [manifest[bridge].file, ...(manifest[bridge].css ?? [])], 80_000);
budget('跨链桥及所需分块', venueFiles(bridge), 80000);
const construction = 'src/venue/construction.js';
assert.ok(interiors.includes(construction), '场所注册应按需加载施工中室内');
for (const entry of interiors.filter(entry => entry !== mint && entry !== bridge)) {
  budget('施工中室内及所需分块', venueFiles(entry), 60000);
}

const examples = /1,284|2,317|2\.1\s*×|1\.0821|5\s*笔\/分|158\s*笔|\b(?:3\.1|1\.2)M\b|34,469,02[01]|186,400\s*USDC|48,200\s*EURC|12\s*笔\/时|2\.45\s*\/分|0\.54\s*(?:秒|s\s*\/\s*block)/;
const htmlSources = new Map([
  ['i18n.js|e.innerHTML = t(e.dataset.i18nHtml)', '页面静态 data-i18n-html 键对应的内置翻译'],
  ['scenes/stadium.js|sb.innerHTML = on || armed ? ICON.on : ICON.off', '内置声音开关 SVG'],
  ['scenes/stadium.js|mb.innerHTML = ICON.music', '内置音乐按钮 SVG'],
  ["ui/badge.js|mark.innerHTML = COIN_SVG + '<b>USDC</b>'", '内置币标 SVG 和 USDC 文本'],
]);
const hits = [];
for (const file of readdirSync(new URL('src/', root), { recursive: true }).sort()) {
  if (!/\.(?:[cm]?js|css|html|json|ts)$/.test(file)) continue;
  const source = readFileSync(new URL('src/' + file, root), 'utf8');
  assert.doesNotMatch(source, examples, file + ' 含原型示意数值');
  assert.doesNotMatch(source, /0x[f]{39}e/i, file + ' 直接写入原生 USDC 日志地址');
  for (const [line, text] of source.split('\n').entries()) {
    if (!text.includes('innerHTML')) continue;
    const matches = [...htmlSources.keys()].filter(key => {
      const [path] = key.split('|', 1);
      return path === file && text.includes(key.slice(path.length + 1) + ';');
    });
    assert.equal(matches.length, 1, file + ':' + (line + 1) + ' 出现未审查的 innerHTML');
    assert.equal(text.split('innerHTML').length, 2, '一行有多处 HTML 写入');
    hits.push(matches[0]);
    log(file + ':' + (line + 1) + ' innerHTML 来源为' + htmlSources.get(matches[0]));
  }
}
assert.deepEqual(hits.sort(), [...htmlSources.keys()].sort(), '更新已审查的 HTML 写入清单');

const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const lock = JSON.parse(readFileSync(new URL('package-lock.json', root), 'utf8')).packages[''];
const dependencies = { 'd3-force': '3.0.0', three: '0.180.0' };
const devDependencies = { playwright: '^1.65.1', viem: '^2.57.19', vite: '^7.3.8' };
for (const manifest of [pkg, lock]) {
  assert.deepEqual(manifest.dependencies, dependencies);
  assert.deepEqual(manifest.devDependencies, devDependencies);
  for (const key of ['optionalDependencies', 'peerDependencies', 'bundledDependencies', 'bundleDependencies']) {
    assert.equal(manifest[key], undefined, '检测到新增依赖声明 ' + key);
  }
}
log('源码自查通过。现有地址查询允许读取原生 USDC，城市轮询和场所回填禁止读取，由离线请求检查及回填单测覆盖。');
