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

test('第十二夜从一月五日十八时到六日结束，清单只剩撤树', () => {
  assert.ok(!rules.canTakeDown(new Date(+night-1)));
  assert.ok(rules.canTakeDown(night) && rules.canTakeDown(day(37,23)));
  assert.ok(!rules.canTakeDown(day(38,0)));
  assert.deepEqual(rules.checklist(family(),night).map(row=>row.id),['takedown']);
});

test('迟到只看首次进屋，补过可续玩，睡醒回实际日期，已有平安夜进度不重开', () => {
  const s = cleanHouse();
  rules.visit(s,day(27));
  rules.visit(s,day(27,20));
  assert.equal(s.visits.length,1);
  assert.equal(rules.checklist(s,day(27))[0].id,'replay');
  assert.ok(!rules.canReplay(s,day(37)));
  assert.ok(rules.startReplay(s,day(27)));
  const back = cleanHouse(s);
  assert.ok(rules.isEve(rules.roomDate(back,day(28))));
  assert.ok(!rules.locked(rules.roomDate(back,day(28))));
  rules.finishReplay(back,day(28));
  assert.ok(!rules.canReplay(back,day(29)));
  assert.deepEqual(rules.checklist(back,day(28),false,true).slice(0,2).map(r=>r.id),['reply','unpack']);
  assert.ok(!rules.checklist(back,day(28)).some(r=>r.id==='reply'));
  assert.equal(+rules.roomDate(back,day(29)),+day(29));
  const early = cleanHouse();
  rules.visit(early,day(25));
  rules.visit(early,day(27));
  assert.ok(!rules.canReplay(early,day(27)));
  assert.ok(!rules.canReplay(family(),day(27)));
});

test('撤树进度可续，记录每件时间，先收饰品再灯串最后顶饰，回顾保留原始计数', async () => {
  const { inventory, packItem, stage, recap } = await import('../src/season/xmas/house/packing.js');
  const s = family();
  rules.visit(s,night);
  assert.deepEqual(inventory(s).map(item=>item.at).sort(),[10,11,17,25].map(d=>+day(d)).sort());
  assert.ok(!packItem(s,'h1',day(36,17)));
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
    assert.ok(!keepFamily(store,s,day(36,17)));
    assert.ok(keepFamily(store,s,night));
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

test('晚到先寄信仍可补过，其他标签页不能抹掉礼物与归盒进度', () => {
  const s = cleanHouse();
  rules.visit(s,day(27));
  s.letter.sentAt = +day(27);
  assert.ok(rules.canReplay(s,day(27)));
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

test('旧版寄信、亮灯或挂饰的时间早于圣诞清晨，不误报晚到', () => {
  for (const field of [{letter:{sentAt:+day(19)}},{litAt:+day(22)},
    {boxOpened:1,ornaments:[{id:1,slot:2,at:+day(24)}]}]) {
    const s=cleanHouse({v:1,...field});
    rules.visit(s,day(27));
    assert.ok(!rules.canReplay(s,day(27)));
  }
});

test('旧页不能重复盖盒覆盖跨季手作，盖盒后仍可补拉到五日结束', async () => {
  const { closeBox,familyBox } = await import('../src/season/xmas/house/packing.js');
  const store=createSeasonStorage({storage:()=>null});
  const a=cleanHouse({v:1,snowflakes:[{place:'window',cuts}]});
  const b=cleanHouse();
  assert.ok(closeBox(store,a,night));
  assert.ok(!closeBox(store,b,day(36,20)));
  assert.equal(b.takenDownAt,+night);
  assert.equal(familyBox(store,new Date(2027,11,2)).snowflakes.length,1);
  b.crackers['01-05']=+day(36,21);
  saveHouse(store,night,b);
  assert.equal(readHouse(store,night).crackers['01-05'],+day(36,21));
});
