import assert from 'node:assert/strict';
import { pack } from '../src/season/xmas/house/craft/state.js';

export async function nightScenarios({test,open,settled,visible,screenshot}) {
  const action = (p,id) => p.locator('[data-house="'+id+'"]').first();
  const play = async (p,id) => {
    await action(p,id).click();
    if (await action(p,'start').count()) await action(p,'start').click();
  };
  const shot = (p,name) => screenshot(p,'xmas-house-morning-'+name);
  const home = async (p,date) => {
    await open(p,'?place=xmas-house&season-date='+date);
    await settled(p,'xmas-house');
    await visible(p,'.house-ui');
    p.setDefaultTimeout(8000);
  };
  const save = p => p.evaluate(()=>JSON.parse(localStorage.getItem('arc-xmas-2026')).house);
  await test('节日季 小屋：清晨晚到补过平安夜与就寝',async p=>{
    await home(p,'2026-12-27T09:00:00');
    assert.ok(await action(p,'gifts').isVisible());
    await play(p,'replay');
    await visible(p,'.house-ui[data-phase=eve]');
    await p.keyboard.press('1');
    await play(p,'lights');
    const {width,height} = p.viewportSize();
    await p.mouse.move(width*.5,height*.76);
    await p.mouse.down();
    await p.mouse.move(width*.51,height*.56,{steps:8});
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('arc-xmas-2026')).house.lights.path.length>=20);
    await p.mouse.up();
    await play(p,'reset');
    assert.equal((await save(p)).lights.path.length,0);
    await play(p,'stockings');
    await p.locator('[data-mantel=name]').fill('Jun');
    await p.waitForTimeout(1000);
    await p.locator('[data-mantel=sock]').dragTo(p.locator('[data-hook="1"]'));
    assert.equal((await save(p)).stockings[0].name,'Jun');
    await play(p,'treats');
    await p.locator('[data-mantel=uk]').click();
    await p.locator('[data-mantel=serve]').click();
    await shot(p,'replay');
    await play(p,'story');
    await p.locator('[data-book=bed]').click();
    await visible(p,'.house-ui[data-phase=morning]');
    await visible(p,'[data-open-hook="1"]');
    assert.equal(await action(p,'replay').count(),0);
    assert.ok(await action(p,'reply').isVisible() && await action(p,'unpack').isVisible());
    assert.equal((await save(p)).eveReplay,'done');
    await p.waitForTimeout(1700);
    await shot(p,'late-dawn');
  });
  await test('节日季 小屋：清晨第十二夜逐件撤树、回顾、城里熄灯和下一季取用',async p=>{
    await home(p,'2027-01-05T17:59:59');
    assert.equal(await action(p,'takedown').count(),0);
    const cuts = pack(Array(3).fill([[35,31],[90,68],[110,36]]));
    await p.evaluate(cuts=>{
      const key='arc-xmas-2026', data=JSON.parse(localStorage.getItem(key));
      const at=+new Date(2026,11,17,21,4);
      Object.assign(data.house,{boxOpened:3,ornaments:[{id:1,slot:13,at},{id:2,slot:22,at}],
        lights:{style:'vintage',path:Array.from({length:120},(_,i)=>Math.round(i%60*255/59))},
        topper:{style:'straw'},litAt:at,plugged:true,on:true,bulbFixed:true,
        morning:{presents:[0,1,2],yearAt:at},keepsakes:{globe:true,musicBox:true},stockings:[{name:'Jun',fabric:'fair',hook:1}],
        snowflakes:[{place:'tree',cuts,at}],bauble:{text:'Home',color:2,hand:1,dots:[],at},
        chestnuts:{batches:2,bestGolden:5},letter:{sentAt:at,wishes:['snow']},visits:['2026-12-17','2027-01-05']});
      localStorage.setItem(key,JSON.stringify(data));
    },cuts);
    await p.reload();
    await settled(p,'xmas-house');
    await p.evaluate(()=>window.__debug.season('2027-01-05T18:00:00'));
    await play(p,'takedown');
    await p.waitForTimeout(1100);
    const item = id=>p.locator('[data-pack="'+id+'"]');
    assert.equal(await p.locator('.house-list button').count(),1);
    for (const id of ['h1','h2','glass','sf0','year']) {
      await item(id).click();
      assert.match(await p.locator('.pack-note').innerText(),/21:04/);
      if (id==='h1') { await p.waitForTimeout(750); await shot(p,'takedown'); }
    }
    const pull = await item('unwind').boundingBox();
    await p.mouse.move(pull.x+pull.width/2,pull.y+20);
    await p.mouse.down();
    await p.mouse.move(pull.x+pull.width/2,pull.y+pull.height-4,{steps:20});
    await p.mouse.up();
    await item('topper').click();
    await item('close').click();
    assert.ok((await save(p)).takenDownAt);
    const recap = p.locator('.pack-recap');
    assert.match(await recap.innerText(),/Christmas 2026/);
    assert.match(await recap.innerText(),/2 days/);
    assert.match(await recap.innerText(),/2 heirlooms/);
    assert.match(await recap.innerText(),/1 paper snowflake/);
    assert.match(await recap.innerText(),/5 golden/);
    await shot(p,'recap');
    await action(p,'lang').click();
    assert.match(await recap.innerText(),/12 月 17 日/);
    const box=await p.evaluate(()=>JSON.parse(localStorage.getItem('arc-xmas-heirloom')).years[2026]);
    assert.ok(box.yearBall && box.bauble.text==='Home' && box.snowflakes[0].cuts===cuts && box.stockings[0]==='Jun');
    await item('farewell').click();
    await settled(p,'map');
    await p.evaluate(()=>window.__debug.xmasView([632,14,-314],[622,5,-342]));
    await p.waitForFunction(()=>document.querySelector('.xmas-house-label')?.dataset.windows==='dark');
    assert.equal(await p.locator('.xmas-house-label').getAttribute('data-wreath'),'off');
    await shot(p,'lights-out');
    await home(p,'2027-01-05T22:00:00');
    await p.keyboard.press('2');
    await play(p,'globe');
    await visible(p,'[data-gift=globe]');
    await p.keyboard.press('5');
    await play(p,'crackers');
    assert.equal(await p.locator('[data-cracker-day]').count(),12);
    await home(p,'2027-01-06T11:00:00');
    await p.keyboard.press('1');
    await p.waitForTimeout(1050);
    assert.equal(await action(p,'lights').count(),0);
    await shot(p,'packed');
    await home(p,'2027-12-01T11:00:00');
    await play(p,'box');
    await play(p,'family');
    assert.equal(await p.locator('[data-family]').count(),3);
    await p.locator('[data-family=oldCity]').click();
    await p.locator('[data-family=oldGlass]').click();
    await p.locator('[data-family=old0]').click();
    await p.waitForTimeout(950);
    await shot(p,'family');
    await p.reload();
    await settled(p,'xmas-house');
    assert.equal(await p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('arc-xmas-2027')).house.familyHung).length),3);
  });
  await test('节日季 小屋：清晨一月七日深链退场',async p=>{
    await open(p,'?place=xmas-house&season-date=2027-01-07T00:00:00');
    await settled(p,'map');
    await p.getByText(/Christmas House opens each December/).waitFor({timeout:5000});
    assert.equal(await p.locator('.house-ui,.xmas-house-label').count(),0);
  });
}
