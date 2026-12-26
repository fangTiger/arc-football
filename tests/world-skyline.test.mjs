// 俯瞰写实层：光照图、车流与树冠布置、着色锚点、改写与还原、后期链接管与释放。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { BoxGeometry, DataUtils, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Scene, ShaderLib, ShaderMaterial } from 'three';
import { facade } from '../src/world/facade.js';
import { createAir } from '../src/world/skyline/air.js';
import { planCanopy } from '../src/world/skyline/canopy.js';
import { accumulateGlow, GLOW_AREA, toHalf } from '../src/world/skyline/glow.js';
import { planStreams } from '../src/world/skyline/streams.js';
import { ANCHORS, dressSurfaces, insert } from '../src/world/skyline/surface.js';
import { same } from './helpers/same.mjs';

const source = path => readFile(new URL('../src/world/' + path, import.meta.url), 'utf8');
const road = (over = {}) => ({ pts: [[0, 300], [240, 300], [240, 700]], cls: 1, w: 20, ...over });

test('半精度转换与 three 的结果一致', () => {
  for (const value of [0, 1e-4, .013, .5, .9999, 1, 1.37, 5.99]) {
    const back = DataUtils.fromHalfFloat(toHalf(value));
    assert.ok(Math.abs(back - value) <= Math.max(7e-5, value * .001), value + ' 转成 ' + back);
  }
});

test('光照图：灯下亮、远处暗，彩色招牌不会把街区染成单色', () => {
  const lamps = [];
  for (let i = 0; i < 400; i++) lamps.push(200 + (i % 20) * 8, 9, 300 + Math.floor(i / 20) * 8, 1, .2, .6, 4);
  const data = accumulateGlow(lamps, [{ x: -2000, z: 1000, w: 40, d: 40, h: 200 }]), n = Math.sqrt(data.length / 3);
  const at = (x, z) => { const i = Math.floor((z - GLOW_AREA.z) / GLOW_AREA.size * n) * n + Math.floor((x - GLOW_AREA.x) / GLOW_AREA.size * n); return data.slice(i * 3, i * 3 + 3); };
  const near = at(280, 380);
  assert.ok(near[0] > .5 && at(3000, 3000)[0] === 0, '灯区应明显亮于无灯区');
  assert.ok(near[1] / near[0] > .4, '粉色灯应被压低饱和度');
  assert.ok(at(-2000, 1000)[0] > 0, '高楼窗光应计入');
  assert.ok(data.every(v => Number.isFinite(v) && v >= 0 && v <= 6));
});

test('光照图：对岸的灯单独累积，只点亮对岸，本岸数值不变', () => {
  const lamps = [], far = [];
  for (let i = 0; i < 300; i++) { lamps.push(200 + i * 3, 9, 300, 1, .7, .4, 4); far.push(200 + i * 3, 9, -2700, 1, .7, .4, 4); }
  const before = accumulateGlow(lamps, []), after = accumulateGlow(lamps, [], far), n = Math.sqrt(before.length / 3);
  const row = z => Math.floor((z - GLOW_AREA.z) / GLOW_AREA.size * n) * n * 3;
  assert.ok(before.slice(row(-1200)).every((v, i) => v === after[row(-1200) + i]), '本岸光照应逐格相同');
  assert.ok(Math.max(...after.slice(row(-2800), row(-2600))) > .3 && !before.slice(row(-2800), row(-2600)).some(Boolean), '对岸街道应有光');
});

test('车流沿道路双向布置，支路和过短的路不放车', () => {
  const { points, cars } = planStreams([road(), road({ cls: 3 }), road({ pts: [[0, 0], [20, 0]] })]);
  assert.ok(points.every(Number.isFinite));
  assert.ok(cars.some(c => c.way > 0) && cars.some(c => c.way < 0));
  for (const car of cars) {
    assert.ok(car.start === 0 && car.phase >= 0 && car.phase <= 1);
    assert.ok(car.lane > 0 && car.lane < 10, '车应在半幅路面以内');
  }
});

test('树冠与院落灯避开楼体、路面和场所用地', () => {
  const site = { x: 120, z: 330, sin: 0, cos: 1, left: -30, right: 30, back: -25, front: 25 };
  const world = { roads: [road()], clearance: (x, z) => x > 180 ? 0 : 50 };
  const plan = planCanopy(world, [], [site]);
  assert.ok(plan.length > 50 && plan.length % 5 === 0);
  for (let i = 0; i < plan.length; i += 5) {
    const [x, , z, , kind] = plan.slice(i, i + 5);
    assert.ok(kind >= 0 && x <= 180, '不能种进楼里');
    assert.ok(Math.abs(z - 300) > 10, '不能种在车道上');
    assert.ok(!(Math.abs(x - 120) < 30 && Math.abs(z - 330) < 25), '不能种进场所用地');
  }
  assert.ok(planCanopy(world, [{ x: 0, z: 900, w: 20, d: 20, h: 30 }]).some((v, i) => i % 5 === 4 && v < 0), '楼边应有院落灯');
});

test('着色锚点仍在原文件里', async () => {
  const [city, world, sites, look] = await Promise.all(['city.js', 'world.js', 'venue-sites.js', 'look.js'].map(source));
  assert.ok(city.includes(ANCHORS.ground) && look.includes(ANCHORS.ground), '地面');
  assert.ok(world.includes(ANCHORS.road), '路面');
  assert.equal((await readFile(new URL('../src/world/facade.js', import.meta.url), 'utf8')).split(ANCHORS.panes).length, 2, '楼面窗格分支只有一处');
  assert.ok(sites.includes(ANCHORS.site), '场地');
  assert.ok(look.includes(ANCHORS.sky), '天空');
  assert.ok((await source('snow-cover.js')).includes('return .72 + .17 * sin(p.x * .61 + sin(p.y * .34)) + .11 * sin(p.y * .87 + p.x * .24);'), '积雪');
  assert.ok((await source('ambient-traffic.js')).includes('vUv = position.xy * 2.;'), '环境车灯');
  assert.ok((await source('city.js')).includes("color: '#03050a'"), '河面底色');
  assert.ok((await source('cbd.js')).includes("emissive: '#274632'"), '树冠底色');
});

test('锚点失效时保持原着色并给出提示', () => {
  const { warn } = console, messages = [];
  console.warn = (...args) => messages.push(args.join(''));
  try { assert.equal(insert('abc', 'x', 'y'), 'abc'); } finally { console.warn = warn; }
  assert.equal(messages.length, 1);
  assert.equal(insert('abc', 'b', 'x'), 'axbc');
  assert.equal(insert('abc', 'b', 'x', true), 'abxc');
});

function stage() {
  const scene = new Scene(), stadium = new Group();
  const wall = facade({ base: '#141a24' }), model = new MeshStandardMaterial(), plain = new MeshBasicMaterial({ color: '#ffffff' });
  const river = new MeshBasicMaterial({ color: '#03050a' }), asphalt = new ShaderMaterial({ fragmentShader: 'void main() { ' + ANCHORS.road + ' }' });
  for (const material of [wall, model, plain, river, asphalt]) scene.add(new Mesh(new BoxGeometry(), material));
  const world = { places: { stadium: { group: stadium } }, roamRoads: () => ({ roadMesh: { material: asphalt } }) };
  return { scene, world, wall, model, plain, river };
}
const compile = (material, lib) => {
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  material.onBeforeCompile(shader, {});
  return shader;
};

test('改写楼体、模型和河面，还原后与原材质一致', () => {
  const { scene, world, wall, model, plain, river } = stage(), uniforms = { uSkyline: { value: 0 } };
  const keep = [wall, model, river].map(m => [m, m.onBeforeCompile, m.customProgramCacheKey()]);
  const undo = dressSurfaces({ scene, world, uniforms });
  for (const [material, lib] of [[wall, ShaderLib.standard], [model, ShaderLib.standard], [river, ShaderLib.basic]]) {
    const shader = compile(material, lib);
    assert.ok(shader.fragmentShader.includes('uSkyline'), '应插入写实着色');
    same(shader.uniforms.uSkyline, uniforms.uSkyline, '强度由同一个值控制');
  }
  assert.ok(compile(river, ShaderLib.basic).fragmentShader.includes('gl_FragColor.a = 1. - uSkyline'), '河面写入水面遮罩');
  assert.ok(!compile(plain, ShaderLib.basic).fragmentShader.includes('uSkyline'), '灯牌等自发光材质不改');
  undo();
  for (const [material, original, key] of keep) {
    same(material.onBeforeCompile, original, '还原着色');
    assert.equal(material.customProgramCacheKey(), key);
  }
});

test('后期链只在当帧有结果时被接管，释放后还原', () => {
  const calls = [], cleaner = { render() { calls.push('原净化'); } }, original = cleaner.render, bloom = {};
  const engine = { bloom, composer: { passes: [{}, cleaner, bloom] }, sceneTarget: {} };
  const air = createAir({ engine, uniforms: {} });
  cleaner.render({}, null, null);
  assert.deepEqual(calls, ['原净化']);
  air.draw({ getRenderTarget: () => null }, new Object3D(), 1);
  cleaner.render({}, null, null);
  assert.equal(calls.length, 2, '没有画布时仍走原净化');
  air.dispose();
  same(cleaner.render, original, '释放后还原');
});
