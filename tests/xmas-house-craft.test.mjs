import test from 'node:test';
import assert from 'node:assert/strict';

const load = () => import('../src/season/xmas/house/craft/state.js');
const path = [[70, 40], [112, 62], [80, 85]];
const cuts = [path, path.map(([x,y]) => [x + 50,y]), path.map(([x,y]) => [x + 25,y + 47])];

test('量化路径在重载后按同一顺序重绘，长曲线和损坏输入有界', async () => {
  const { pack, unpack, traceCut } = await load();
  const packed = pack(cuts);
  assert.deepEqual(unpack(packed), cuts);
  const traces = [];
  const pen = { beginPath() {}, closePath() {}, moveTo(...p) { traces.push(p); }, lineTo(...p) { traces.push(p); } };
  unpack(packed).forEach(points => traceCut(pen, points));
  assert.deepEqual(traces, cuts.flat());
  const long = Array.from({length:320}, (_, i) => [i, Math.sin(i) * 100]);
  const data = pack(Array(16).fill(long));
  assert.ok(data.length < 400);
  assert.equal(pack(unpack(data)), data);
  assert.deepEqual(unpack('!'), []);
  assert.deepEqual(unpack(packed.slice(0,-4)), []);
});

test('至少三刀，至多十六刀，练习纸不挤占十二张名额，去处不丢失', async () => {
  const { cleanCraft, placeFlake } = await load();
  const s = cleanCraft({});
  assert.ok(!placeFlake(s, cuts.slice(0,2), 'tree'));
  assert.ok(!placeFlake(s, Array(17).fill(path), 'window'));
  assert.ok(!placeFlake(s, cuts, 'other'));
  assert.ok(placeFlake(s, cuts, 'window'));
  assert.equal(s.snowflakes.length, 0);
  assert.equal(s.practiceFlake.place, 'window');
  assert.ok(s.practiced);
  for (let i = 0; i < 12; i++) assert.ok(placeFlake(s, cuts, 'branch'));
  assert.ok(!placeFlake(s, cuts, 'tree'));
  assert.deepEqual(cleanCraft(JSON.parse(JSON.stringify(s))), s);
  s.snowflakes.unshift({ place:'branch', cuts:'bad' });
  assert.equal(cleanCraft(s).snowflakes.length, 12);
});

test('年份球按字符裁剪，限制笔迹、颜色与点位，重开可继续改', async () => {
  const { cleanCraft } = await load();
  const { bauble } = cleanCraft({ bauble: { text:'安🎄'.repeat(9), hand: 99, color: -1, dots: [[84,185],null,[12,-55]] } });
  assert.equal(bauble.text, '安🎄'.repeat(8));
  assert.equal(bauble.hand, 0);
  assert.equal(bauble.color, 0);
  assert.deepEqual(bauble.dots, [[84,185]]);
  bauble.text = '团圆';
  assert.deepEqual(cleanCraft({ bauble }).bauble, bauble);
});

test('快划横穿纸边也算剪刀，纸外空划及单点不能留刀口', async () => {
  const { cutsPaper, pack } = await load();
  assert.ok(cutsPaper([[5,70],[245,70]]));
  assert.ok(cutsPaper(path));
  assert.ok(!cutsPaper([[4,129],[46,178]]));
  assert.ok(!cutsPaper([[79,45]]));
  assert.equal(pack([[[80,60]]]), '');
});

test('挂件按原刀口重绘六瓣，切换语言不改路径', async () => {
  const { pack } = await load();
  const { drawFlake } = await import('../src/season/xmas/house/craft/art.js');
  const turns = [], paths = [];
  const ctx = { translate() {}, scale() {}, save() {}, restore() {}, beginPath() {}, fill() {}, clip() {},
    rotate(turn) { turns.push(turn); }, stroke() {}, moveTo(x,y) { paths.push([x,y]); }, lineTo() {}, closePath() {} };
  drawFlake(ctx,pack(cuts));
  assert.deepEqual(turns, Array.from({ length:6 },(_,i) => i*Math.PI/3));
  for (let i = 0; i < 6; i++) assert.deepEqual(paths.slice(i*4+1,i*4+4),cuts.map(path => path[0]));
});

test('侧窗和南枝仅反映本机作品，铜牌只数传家饰品，退场清理挂件和标签', async t => {
  const { Group, PerspectiveCamera, Scene, Vector3 } = await import('three');
  const { installDom } = await import('./helpers/dom.mjs');
  const { cleanCraft, placeFlake } = await load();
  const { mountBranch } = await import('../src/season/xmas/house/branch.js');
  installDom();
  const create = document.createElement;
  const inscriptions = [];
  document.createElement = tag => {
    const el = create(tag);
    if (tag === 'canvas') el.getContext = () => ({
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, translate() {}, rotate() {}, save() {},
      restore() {}, scale() {}, fill() {}, stroke() {}, clip() {}, fillRect() {},
      fillText(text) { inscriptions.push(text); },
    });
    return el;
  };
  t.after(() => { delete globalThis.document; delete globalThis.location; delete globalThis.history; delete globalThis.matchMedia; });
  let label;
  const hud = { attachSeasonLabel(value) { label = value; value.onLocalize(); return () => { label = null; }; } };
  const scene = new Scene(), camera = new PerspectiveCamera(), group = new Group();
  const branch = mountBranch({scene,camera,group,hud,tree:{target:new Vector3(0,49,-40)}});
  const s = cleanCraft({});
  branch.sync(s);
  assert.ok(!label.visible());
  placeFlake(s,cuts,'window');
  placeFlake(s,cuts,'branch');
  s.ornaments = [{id:1}];
  branch.sync(s);
  assert.ok(label.visible());
  assert.ok(scene.getObjectByName('house-personal-branch'));
  assert.ok(group.getObjectByName('house-window-flakes'));
  assert.ok(inscriptions.includes('1'));
  assert.match(label.card.textContent,/Heirlooms · 1/);
  branch.sync(s);
  assert.equal(scene.children.length,1);
  branch.dispose();
  assert.ok(!label && !scene.children.length && !group.children.length);
});

test('练习纸与十二张正式窗花分别占据不同的位置', async () => {
  const { paneCenter } = await load();
  const centers = Array.from({length: 13}, (_, i) => paneCenter(i));
  for (const [i, [x,y]] of centers.entries()) {
    assert.ok(x >= 61 && x <= 899 && y >= 61 && y <= 579);
    assert.ok(centers.slice(0, i).every(([u,v]) => Math.hypot(x-u,y-v) >= 121));
  }
});
