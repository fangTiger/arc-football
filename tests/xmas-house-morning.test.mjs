import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeasonStorage } from '../src/season/storage.js';
import { cleanHouse, readHouse, saveHouse } from '../src/season/xmas/house/save.js';
import { pack } from '../src/season/xmas/house/craft/state.js';
import * as rules from '../src/season/xmas/house/state.js';
const day = (d, h = 7) => new Date(2026,11,d,h);
const night = day(36,18);
const cuts = pack(Array(3).fill([[1,2],[3,4]]));
const family = () => cleanHouse({ v:1, lights:{path:[1,2]}, topper:{style:'tin'}, boxOpened:1,
  ornaments:[{id:1,slot:2,at:+day(17)}], snowflakes:[{place:'tree',cuts,at:+day(10)}],
  bauble:{text:'团圆',dots:[[11,12]],at:+day(11)}, morning:{presents:[2],yearAt:+day(25)},
  stockings:[{name:'小花',hook:2,fabric:'felt'}], chestnuts:{batches:2,bestGolden:5} });

test('季内可确认撤树和查看回顾，季外入口关闭', () => {
  assert.ok(rules.canTakeDown(day(15)));
  assert.ok(rules.canTakeDown(night) && rules.canTakeDown(day(37,23)));
  assert.ok(!rules.canTakeDown(day(38,0)));
  assert.ok(rules.checklist(family(),day(15)).some(row=>row.id==='takedown'));
  assert.ok(rules.checklist(family(),day(15)).some(row=>row.id==='recap'));
});

test('旧版补过记录沿用自然流程，有清晨活动的存档直接恢复清晨', () => {
  const s = cleanHouse({v:1,eveReplay:'playing',stockings:[{name:'Jun',hook:1,fabric:'fair'}]});
  assert.ok(!rules.morningReady(s));
  assert.equal(s.stockings[0].name,'Jun');
  assert.ok(rules.checklist(s,day(27)).some(row=>row.id==='bed'));
  assert.ok(rules.morningReady(cleanHouse({v:1,eveReplay:'done'})));
  assert.ok(rules.morningReady(cleanHouse({v:1,morning:{read:true}})));
  assert.ok(rules.morningReady(family()));
});

test('撤树进度可续，记录每件时间，先收饰品再灯串最后顶饰，回顾保留原始计数', async () => {
  const { beginPacking, inventory, packItem, stage, recap } = await import('../src/season/xmas/house/packing.js');
  const s = family();
  rules.visit(s,night);
  assert.deepEqual(inventory(s).map(item=>item.at).sort(),[10,11,17,25].map(d=>+day(d)).sort());
  assert.ok(!packItem(s,'h1',day(15)));
  assert.ok(beginPacking(s,day(15)));
  for (const item of inventory(s)) assert.ok(packItem(s,item.id,night));
  assert.ok(!packItem(s,'h1',night));
  const restored = cleanHouse(s);
  assert.equal(stage(restored),'unwind');
  restored.lights.path = [];
  assert.equal(stage(restored),'topper');
  restored.topper = null;
  assert.equal(stage(restored),'close');
  assert.deepEqual(recap(restored),{visits:1,heirlooms:1,flakes:1,best:5,sentAt:0});
});

test('跨季盒独立保留手作、城市球与名字，保留往年，拒绝存储时同页仍可读', async () => {
  const { keepFamily, familyBox } = await import('../src/season/xmas/house/packing.js');
  const data = new Map();
  const storage = () => ({ getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v), removeItem:k=>data.delete(k) });
  for (const area of [storage,()=>{throw Error('不可用');}]) {
    const store = createSeasonStorage({storage:area,now:()=>new Date(2028,11,1)});
    const s = family();
    assert.ok(keepFamily(store,s,day(15)));
    store.prune();
    const next = new Date(2027,11,1);
    const box = familyBox(area === storage ? createSeasonStorage({storage}) : store,next);
    assert.equal(box.snowflakes[0].cuts,cuts);
    assert.equal(box.bauble.text,'团圆');
    assert.ok(box.yearBall);
    assert.deepEqual(box.stockings,['小花']);
    assert.ok(!box.letter && !familyBox(store,night));
    keepFamily(store,s,new Date(2028,0,6));
    assert.equal(familyBox(store,next).year,2026);
  }
  assert.deepEqual(Object.keys(JSON.parse(data.get('arc-xmas-heirloom')).years),['2026','2027']);
});

test('清晨记录往返裁剪，旧标签写入不会让同日拉炮复位', () => {
  const store = createSeasonStorage({storage:()=>null});
  const s = cleanHouse({v:1,morning:{presents:[0,0,1,7],pickleAt:10},keepsakes:{globe:true,musicBox:true,cylinder:3},
    crackers:{'12-25':100, '01-06':200},crown:{day:'12-25',place:'cat'}});
  saveHouse(store,day(25),s);
  const back = readHouse(store,day(25));
  assert.deepEqual(back.morning.presents,[0,1]);
  assert.equal(back.morning.pickleAt,10);
  assert.equal(back.keepsakes.cylinder,3);
  assert.equal(back.crown.place,'cat');
  saveHouse(store,day(25),cleanHouse());
  assert.deepEqual(readHouse(store,day(25)).crackers,{'12-25':100});
});

test('其他标签页不能抹掉礼物与归盒进度', () => {
  const store = createSeasonStorage({storage:()=>null});
  const a = family(), b = family();
  a.morning.presents.push(0);
  a.keepsakes.globe = true;
  a.morning.pickleAt = +day(27);
  a.packed.push('year');
  saveHouse(store,night,a);
  saveHouse(store,night,b);
  const back = readHouse(store,night);
  assert.ok(back.morning.presents.includes(0) && back.keepsakes.globe && back.morning.pickleAt);
  assert.deepEqual(back.packed,['year']);
});

test('本季与上季手作各就各位，挂在树冠的迎面一侧', async () => {
  const { craftItems,familyItems } = await import('../src/season/xmas/house/packing.js');
  const s = family();
  s.snowflakes = Array.from({length:12},()=>({place:'tree',cuts}));
  s.family = {year:2025,yearBall:true,snowflakes:s.snowflakes,bauble:s.bauble};
  for (const item of familyItems(s.family)) s.familyHung[item.id]=+day(12);
  const items = craftItems(s);
  assert.equal(items.length,27);
  assert.equal(new Set(items.map(o=>o.xyz.join(','))).size,27);
  for (const {xyz:[x,y,z]} of items) assert.ok(Math.abs(x) < .76*(1-y/2.33)**.78*.85 && z>0,'手作不能悬在树外');
});

test('跨季保留手作，旧页可存新纪念品而不能复活已撤下的树', async () => {
  const { beginPacking,boxedItems,closeBox,familyBox,hangBoxedItem,packItem,rebuildTree } = await import('../src/season/xmas/house/packing.js');
  const store=createSeasonStorage({storage:()=>null});
  const a=cleanHouse({v:1,snowflakes:[{place:'tree',cuts}]});
  const b=cleanHouse();
  assert.ok(!closeBox(store,a,day(15)));
  assert.ok(beginPacking(a,day(15)));
  assert.ok(packItem(a,'sf0',day(15)));
  assert.ok(closeBox(store,a,day(15)));
  assert.ok(!closeBox(store,b,day(36,20)));
  assert.equal(b.takenDownAt,+day(15));
  assert.equal(familyBox(store,new Date(2027,11,2)).snowflakes.length,1);
  b.crackers['01-05']=+day(36,21);
  saveHouse(store,night,b);
  assert.equal(readHouse(store,night).crackers['01-05'],+day(36,21));
  assert.ok(rebuildTree(store,b,day(15)));
  assert.equal(b.takenDownAt,0);
  assert.equal(b.snowflakes.length,1);
  assert.equal(b.crackers['01-05'],+day(36,21));
  assert.equal(boxedItems(b)[0].art.cuts,cuts);
  assert.ok(hangBoxedItem(b,'sf0',day(16)));
  assert.equal(b.snowflakes[0].place,'tree');
  a.crackers['12-25'] = +day(16);
  saveHouse(store,night,a);
  const after = readHouse(store,night);
  assert.equal(after.takenDownAt,0);
  assert.equal(after.crackers['12-25'],+day(16));
});
