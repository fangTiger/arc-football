import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Mesh, MeshStandardMaterial, Scene } from 'three';
import { bus } from '../src/bus.js';
import { openVenueReport } from '../src/venue/report-card.js';
import { postHud } from '../src/venue/post/hud.js';
import { parsePost, postInitial } from '../src/venue/post/rules.js';
import { BUILDERS } from '../src/world/places.js';
import { lang, setLang } from '../src/i18n.js';
import { addStreetProps } from '../src/venue/bazaar/props.js';
import { createBazaarRules } from '../src/venue/bazaar/rules.js';
import { parseSwap } from '../src/venue/bazaar/swap.js';
import { bazaarHud, bazaarReport } from '../src/venue/bazaar/hud.js';
import { summarizeBazaar } from '../src/venue/bazaar/report.js';
import { buildHall as arcadeHall } from '../src/venue/arcade/hall.js';
import { createScreen } from '../src/venue/arcade/screens.js';
import { buildVending } from '../src/venue/vending/exterior.js';
import { buildArcade } from '../src/venue/arcade/exterior.js';
import { buildHall as postHall } from '../src/venue/post/hall.js';
import { buildPost } from '../src/venue/post/exterior.js';
import { addDeveloperDesks } from '../src/venue/workshop/props.js';
import { buildWorkshop } from '../src/venue/workshop/exterior.js';
import { exchangeRow } from '../src/venue/exchange/hud.js';
import { dressExchange } from '../src/venue/exchange/props.js';
import { buildMachines } from '../src/venue/mint/workshop.js';
import { addApproach } from '../src/venue/bridge/props.js';
import { addGoldProps } from '../src/venue/gold/props.js';
import { buildStreetStyle } from '../src/world/street-style.js';
import { buildLots, buildNetwork } from '../src/world/world.js';
import '../src/venue/apartments/copy.js';
import '../src/venue/council/copy.js';
import '../src/venue/fx/i18n.js';
import '../src/venue/gallery/copy.js';
import '../src/venue/gold/copy.js';
import '../src/venue/lending/copy.js';
import { apartmentHud, apartmentRow } from '../src/venue/apartments/hud.js';
import { apartmentInitial } from '../src/venue/apartments/rules.js';
import { blockRow, councilHud } from '../src/venue/council/hud.js';
import { createCouncilState } from '../src/venue/council/rules.js';
import { exchangeHud } from '../src/venue/exchange/hud.js';
import { exchangeInitial } from '../src/venue/exchange/rules.js';
import { fxHud } from '../src/venue/fx/hud.js';
import { initialFxState } from '../src/venue/fx/rules.js';
import { galleryHud, galleryRow } from '../src/venue/gallery/hud.js';
import { galleryInitial } from '../src/venue/gallery/rules.js';
import { goldHud, goldRow } from '../src/venue/gold/hud.js';
import { goldInitial } from '../src/venue/gold/rules.js';
import { describeApproval, keysHud } from '../src/venue/keys/hud.js';
import { createKeysRules } from '../src/venue/keys/rules.js';
import { lendingHud, lendingRow } from '../src/venue/lending/hud.js';
import { lendingInitial } from '../src/venue/lending/rules.js';


const han = /[一-鿿]/;
const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/bazaar-keys.json', import.meta.url)));
const daylight = new MeshStandardMaterial();

function drawing(t) {
  const oldLang = lang();
  const canvases = [];
  const document = {
    documentElement: {}, querySelector: () => null, querySelectorAll: () => [],
    createElement() {
      const words = [];
      canvases.push(words);
      const gradient = () => ({ addColorStop() {} });
      const ctx = new Proxy({
        fillText: value => words.push(String(value)),
        measureText: value => ({ width: String(value).length * 10 }),
        createLinearGradient: gradient, createRadialGradient: gradient,
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) }),
      }, { get: (target, key) => target[key] ?? (() => {}) });
      return { getContext: () => ctx };
    },
  };
  globalThis.document = document;
  globalThis.location = { href: 'https://example.test/' };
  globalThis.history = { replaceState() {} };
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => {
    for (const key of ['document', 'location', 'history', 'matchMedia']) delete globalThis[key];
    setLang(oldLang);
  });
  return {
    read: () => canvases.flat().join(' '),
    clear: () => canvases.forEach(words => { words.length = 0; }),
  };
}

function checkSigns(t, build, english, chinese) {
  const art = drawing(t);
  setLang('en');
  const scene = new Scene();
  const localize = build(scene);
  assert.doesNotMatch(art.read(), han);
  assert.match(art.read(), english);
  const refresh = () => {
    art.clear();
    scene.traverse(({ material }) => material?.map?.userData.localize?.());
    localize?.();
    return art.read();
  };
  setLang('zh');
  const zh = refresh();
  assert.match(zh, chinese);
  assert.doesNotMatch(zh, english);
  setLang('en');
  const en = refresh();
  assert.match(en, english);
  assert.doesNotMatch(en, han);
}

test('夜市挂牌随语言切换重绘', t => checkSigns(t, addStreetProps, /LATE.*BITES.*SWEET.*SOUP.*BBQ/, /夜 宵.*糖 水.*烧 烤/));

test('夜市同一笔 Swap 的详情原因、未知池跑马灯和报告页脚随界面语言变化', t => {
  const oldLang = lang();
  t.after(() => setLang(oldLang));
  const event = parseSwap(fixture.v4Swap[0]);
  const { state, actions: [action] } = createBazaarRules().reduce(undefined, { events: [event], now: event.at });
  const period = { start: state.night.start, end: event.at + 1 };
  const snapshot = { ...period, data: summarizeBazaar(state, period) };
  const read = () => {
    const hud = bazaarHud({ state, period }, {});
    return [hud.describeAction(action).reason, hud.ticker[0], bazaarReport(snapshot).footer.disclaimer];
  };
  setLang('en');
  const en = read();
  assert.match(en[0] ?? '', /amount0.*negative.*sell/i);
  assert.match(en[1], /Pool #d2ea/);
  assert.match(en[2], /trading advice/i);
  for (const item of en) assert.doesNotMatch(item, han);
  setLang('zh');
  const zh = read();
  assert.match(zh[0], /amount0.*为负.*卖出/);
  assert.match(zh[1], /池 #d2ea/);
  assert.match(zh[2], /不构成交易建议/);
});

test('游戏厅内外招牌按当前语言绘制', t => checkSigns(t, scene => {
  arcadeHall(scene, 14, [{ texture: null, entry: { name: { en: 'Game', zh: '游戏' } } }],
    [{ texture: null, entry: { id: 'yarrow' } }]);
  scene.add(buildArcade('high').group);
}, /CHANGE.*ENTRY.*PLAY.*PRIZES.*CLAW/, /最高分.*兑币.*入口.*可以玩.*易/));

test('邮局大厅和外墙招牌按当前语言绘制', t => checkSigns(t, scene => {
  const hall = postHall(scene);
  scene.add(buildPost('low').group);
  hall.localize();
  return () => hall.localize();
}, /AIR MAIL/, /航空邮递/));

test('开发者工坊看板和外墙招牌按当前语言绘制', t => checkSigns(t, scene => {
  const materials = Object.fromEntries(['steel', 'frame', 'dark', 'teal', 'rust', 'brass'].map(key => [key, daylight]));
  addDeveloperDesks(scene, materials);
  scene.add(buildWorkshop('low').group);
}, /TO DO.*IN PROGRESS.*LIVE/, /待办.*进行中.*已上线/));

test('交易所东西交易席按当前语言绘制', t => checkSigns(t,
  scene => dressExchange(scene, []), /WEST DESKS.*EAST DESKS/, /交易席 · 西.*交易席 · 东/));

test('交易所挂牌详情按语言解释 Initialize', t => {
  const oldLang = lang();
  t.after(() => setLang(oldLang));
  const event = { kind: 'listing', version: 'v4', pool: '0x' + 'ad'.repeat(32), at: 0, ref: { tx: '0x' + 'cd'.repeat(32) } };
  setLang('en');
  assert.match(exchangeRow(event).reason ?? '', /Initialize.*pool/i);
  assert.doesNotMatch(exchangeRow(event).reason, han);
  setLang('zh');
  assert.match(exchangeRow(event).reason, /登记新交易池/);
});

test('造币厂车间机器铭牌和分流灯箱按当前语言绘制', t => checkSigns(t,
  scene => { buildMachines(scene, { mats: { darkSteel: daylight, yellow: daylight, wornMetal: {} } }); },
  /PRESS № 1.*USDC FURNACE.*EURC FURNACE.*BRIDGE/, /冲压.*熔炉.*小炉.*跨链桥/));

test('跨链桥限速牌按当前语言绘制', t => checkSigns(t,
  scene => addApproach((geometry, material) => scene.add(new Mesh(geometry, material)),
    () => {}, scene, [-16, -9.6, -3.2], { metal: daylight, pillar: daylight, curb: daylight, paint: daylight }),
  /SPEED LIMIT/, /限速/));

test('金店成色检验牌按当前语言绘制', t => checkSigns(t,
  scene => addGoldProps(scene, { brass: daylight, velvet: daylight, black: daylight }), /PURITY TEST/, /成色检验/));

test('界面语言：地图市集街道招牌在同一图集原地重绘', t => checkSigns(t, scene => {
  const { roads, majors } = buildNetwork([]);
  const street = buildStreetStyle(scene, roads, buildLots(majors, []), 'high', {}, []);
  assert.ok(scene.getObjectByName('market-signs'));
  return () => street.localize?.();
}, /RESTAURANT/, /酒 樓/));

test('造币厂中文铭牌的分流灯箱只保留中文名称', t => {
  const art = drawing(t);
  setLang('zh');
  buildMachines(new Scene(), { mats: { darkSteel: daylight, yellow: daylight, wornMetal: {} } });
  assert.match(art.read(), /跨链桥/);
  assert.doesNotMatch(art.read(), /BRIDGE|MINT PRESS|BURN ·/);
});

test('汇兑所和造币厂地图主招牌只绘制当前语言', t => {
  const art = drawing(t);
  setLang('zh');
  const models = [BUILDERS.fx(), BUILDERS.mint()];
  assert.match(art.read(), /夜间汇兑所.*造币厂/);
  assert.doesNotMatch(art.read(), /NIGHT EXCHANGE|THE MINT/);
  art.clear();
  setLang('en');
  for (const { group } of models) group.traverse(({ material }) => material?.map?.userData.localize?.());
  assert.match(art.read(), /NIGHT EXCHANGE.*THE MINT/);
  assert.doesNotMatch(art.read(), han);
});

test('邮局开户详情的映射原因跟随界面语言', t => {
  const oldLang = lang();
  t.after(() => setLang(oldLang));
  const { accounts } = JSON.parse(readFileSync(new URL('./fixtures/city/post.json', import.meta.url)));
  const row = parsePost(accounts[0]);
  const { describeAction } = postHud({ state: postInitial }, {});
  setLang('en');
  assert.match(describeAction(row).reason ?? '', /contract recorded a new account/);
  assert.doesNotMatch(describeAction(row).reason, han);
  setLang('zh');
  const selected = describeAction(row);
  assert.match(selected.reason, /账户合约记录开户/);
  setLang('en');
  assert.match(describeAction(selected).reason, /contract recorded a new account/);
});

test('夜市同一张已打开的报告切换语言后重新绘制正文和页脚', t => {
  const art = drawing(t);
  const snapshot = { start: 0, end: 1000 };
  let card;
  t.after(bus.on('report:card', value => { card = value; }));
  setLang('zh');
  const close = openVenueReport(() => bazaarReport(snapshot), { id: 'bazaar' });
  t.after(close);
  card.draw(document.createElement('canvas'));
  assert.match(art.read(), /夜市榜单.*不构成交易建议/);
  art.clear();
  setLang('en');
  card.draw(document.createElement('canvas'));
  assert.match(art.read(), /Bazaar.*trading advice/i);
  assert.doesNotMatch(art.read(), han);
});

test('游戏厅空闲街机的投币提示按当前语言重绘', t => checkSigns(t, scene => {
  const { texture } = createScreen(null, '#fea');
  scene.add(new Mesh(undefined, new MeshStandardMaterial({ map: texture })));
}, /INSERT COIN/, /请投币/));

test('售货机巷外墙售货机的商品图集按当前语言重绘', t => checkSigns(t,
  scene => { scene.add(buildVending('high').group); }, /\bNIGHT\b/, /夜售/));

const address = '0x' + '42'.repeat(20);
const hash = '0x' + 'ad'.repeat(32);
const record = { ref: { tx: hash, logIndex: 1 }, at: 0 };
const period = { start: 0, end: 1000 };
const lantern = { ...record, kind: 'lantern', amount: 1, amountRaw: 1_000_000n };
for (const [name, select, hud] of [
  ['交易所', () => exchangeRow({ ...record, kind: 'listing', version: 'v4', pool: hash }),
    () => exchangeHud({ state: exchangeInitial }, {})],
  ['金店', () => goldRow({ ...record, type: 'mint', from: address, to: address, amount: 1n }),
    () => goldHud({ state: goldInitial })],
  ['公寓楼', () => apartmentRow({ ...record, type: 'deploy', sender: address, factory: address, floor: 7, column: 3 }),
    () => apartmentHud({ state: apartmentInitial })],
  ['链上画廊', () => galleryRow({ ...record, series: address, recipient: address, tokenId: 1 }),
    () => galleryHud({ state: galleryInitial })],
  ['钥匙铺', () => describeApproval({ ...record, type: 'recycle', tokenLabel: 'USDC', token: address, owner: address, spender: address }),
    () => keysHud({ state: createKeysRules().initialState, period }, {})],
  ['议事厅', () => blockRow({ height: 1, at: 0, proposer: address, transactions: 1, gasUsed: 100 }),
    () => councilHud(createCouncilState(), { backfill: {} }, period)],
  ['借贷行', () => lendingRow({ ...record, kind: 'lendingSupply', market: hash, actor: address, raw: 10n }, lendingInitial),
    () => lendingHud({ state: lendingInitial })],
  ['汇兑所', () => fxHud({ state: { ...initialFxState(), transfers: [lantern] }, period, backfill: {} }, {}).actions[0],
    () => fxHud({ state: initialFxState(), period, backfill: {} }, {})],
]) {
  test(name + '详情离开最近流水后仍可切换语言', t => {
    const previous = lang();
    t.after(() => setLang(previous));
    setLang('zh');
    const row = select();
    assert.match(row.fields[0].label, han);
    setLang('en');
    const model = hud();
    const detail = model.describeAction?.(row) ?? row;
    assert.ok(detail.fields.length > 0);
    assert.doesNotMatch(detail.fields.map(({ label, value }) => label + ' ' + value).join(' '), han);
  });
}
