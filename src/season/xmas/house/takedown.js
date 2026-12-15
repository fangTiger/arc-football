import { edition, gouge, ink, inks, rng } from './print-kit.js';
import { Group, Vector3 } from 'three';
import { lang } from '../../../i18n.js';
import { seasonWindow } from '../../calendar.js';
import { parts } from './room-parts.js';
import { drawHeirloom } from './tree/ornaments.js';
import { decal, clearDecals } from './craft/art.js';
import { drawBauble, drawFlake } from './craft/print-art.js';
import { yearSpot } from './gifts-state.js';
import { boxedItems, familyItems, hangBoxedItem, inventory, beginPacking, closeBox, rebuildTree, packItem, recap, stage } from './packing.js';
import { packingTree } from './state.js';
import './takedown.css';

const local = (en,zh) => lang() === 'zh' ? zh : en;
function node(parent,tag,text,css) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (css) el.className = css;
  parent.append(el);
  return el;
}
function button(parent,key,label,click,css) {
  const b = node(parent,'button',label,css);
  b.dataset.pack = key;
  b.onclick = click;
  return b;
}

function thumbnail(parent,item,year) {
  const canvas = node(parent,'canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  if (item.number) { c.scale(2,2); drawHeirloom(c,item.number); }
  else if (item.art?.cuts) drawFlake(c,item.art.cuts);
  else drawBauble(c,item.art || {text:'Night City · '+year,hand:0,color:2,dots:[]});
  return canvas;
}
function stamp(at) {
  if (!at) return local('Made this season','本季手作');
  const d = new Date(at);
  const time = [d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
  return local('Hung on '+d.toLocaleDateString('en-GB',{month:'short',day:'numeric'})+' · '+time,
    (d.getMonth()+1)+' 月 '+d.getDate()+' 日 '+time+' 挂上');
}

// 收树后留一只扎紧的旧箱和散落的松针。独立放在树根组外，回访仍可见。
function packedRoom(scene,tree) {
  const box = new Group(), batch = parts(box), put = batch.local();
  box.position.copy(tree.position);
  box.rotation.y = -.22;
  put('box',0x955531,0,.235,0,1,.46,.66);
  put('box',0xc7894c,0,.474,0,1.035,.086,.695);
  for (const x of [-.34,.34]) put('box',0x71362e,x,.267,0,.045,.51,.706);
  for (let i=0;i<49;i++) {
    const r=.53+.31*Math.sin(i*1.37)**2;
    put('box',i%2 ? 0x31402b : 0x5b653b,r*Math.cos(i),.039,r*Math.sin(i),.073,.006,.009,0,0,i*8);
  }
  batch.bake();
  scene.add(box);
  const labels = [];
  let shown;
  return {
    sync(year) {
      box.visible = !!year;
      if (shown === year) return;
      shown = year;
      clearDecals(labels);
      if (!year) return;
      const tag = decal(box,'packed-year',.59,.19,512,c=>{
        c.fillStyle='#f2d299'; c.fillRect(0,0,512,180);
        c.font='italic 62px Georgia'; c.fillStyle='#572c20'; c.textAlign='center';
        c.fillText('Christmas '+year,256,105,470);
      });
      tag.position.set(0,.24,.335);
      // 盒盖写上当季年份。正面的索引签让平视时也能辨认。
      const lid = decal(box,'packed-lid',.61,.19,512,c=>{
        c.font='italic 600 65px "Snell Roundhand", Georgia, serif';
        c.fillStyle='#512915';
        c.textAlign='center';
        c.fillText('Christmas '+year,256,103,480);
      });
      lid.position.set(0,.519,0);
      lid.rotation.x=-Math.PI/2;
      labels.push(tag,lid);
    },
    dispose() {
      clearDecals(labels);
      box.removeFromParent();
      box.traverse(o=>{ o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
    },
  };
}

export function createTakedown({ui,scene,room,camera,fir,s,date,view,save,refresh,audio,storage,exit,task,station}) {
  const box = packedRoom(scene,room.treeRoot), pins = [];
  const projected = new Vector3();
  let last, year;
  function family() {
    const kit = node(ui,'section',null,'house-kit house-cloth pack-family');
    function tray(heading, items, hang) {
      if (!items.length) return;
      node(kit,'h3',heading);
      const grid = node(kit,'div',null,'pack-grid');
      for (const item of items) {
        const b = node(grid,'button');
        b.dataset.family = item.id;
        b.disabled = !!s.familyHung[item.id];
        b.setAttribute('aria-label',item.art.cuts ? local('Paper snowflake','纸雪花') : item.art.text || local('Bauble','年份球'));
        thumbnail(b,item);
        b.onclick = () => {
          if (!hang(item.id)) return;
          audio.play(item.art.cuts ? 'paper' : 'glass');
          save();
          refresh();
        };
      }
    }
    tray(local('Packed this season','本季归盒'), boxedItems(s), id => hangBoxedItem(s,id,date()));
    if (s.family) {
      node(kit,'p',s.family.stockings.join(' · '));
      tray(local('Our family','我们家的')+' · '+s.family.year, familyItems(s.family), id => {
        if (s.familyHung[id] || packingTree(s)) return false;
        s.familyHung[id] = +date();
        return true;
      });
    }
    button(kit,'back',local('All heirlooms','返回饰品盒'),()=>task('box'));
    ui.querySelector('.house-goal').textContent = local('Choose a keepsake to hang again','挑一件纪念品，再挂上树');
  }
  function memories() {
    const {visits,heirlooms,flakes,best,sentAt} = recap(s);
    const sheet = node(ui,'article',null,'pack-recap house-print');
    node(sheet,'small',local('Our Christmas','个人回顾'));
    node(sheet,'h2',local('Christmas '+year,year+' 年圣诞'));
    const prints = {
      room: 'M2 11l10-8 10 8-3 1v9H5v-9zm8 3v6h4v-6zM17 4h3v4l-3-2z',
      heirloom: 'M10 3h4v3h-4zM12 7c10 0 10 14 0 14S2 7 12 7zm-4 7 6-4-3 6-5 2z',
      snow: 'M11 2h2v8l7-4 1 2-7 4 7 4-1 2-7-4v8h-2v-8l-7 4-1-2 7-4-7-4 1-2 7 4Z',
      chestnut: 'M5 20C-1 11 9 9 12 3c3 6 13 8 7 17-4 2-10 2-14 0zm3-5 8-5-5 7z',
      letter: 'M2 6h20v13H2zm2 2 8 7 8-7-1-1-7 6-7-6z',
    };
    function statistic(id, text) {
      const row = node(sheet, 'p');
      const art = node(row,'canvas');
      art.setAttribute('aria-hidden','true');
      edition('recap-'+id,48,48,c => {
        const random = rng(49), image = new Path2D(prints[id]);
        c.scale(2,2);
        ink(c,image,inks.red,random,{bounds:[1,1,22,22]});
        gouge(c,image,random,{bounds:[1,1,22,22],angle:-.45,spacing:2.8,width:.45});
      },art);
      row.append(text);
    }
    statistic('room',local('You spent '+visits+(visits===1?' day':' days')+' in the house.','你在小屋里度过了 '+visits+' 天。'));
    statistic('heirloom',local('You hung '+heirlooms+' heirloom'+(heirlooms===1?'':'s')+' and cut '+flakes+' paper snowflake'+(flakes===1?'':'s')+'.',
      '挂了 '+heirlooms+' 件传家饰品，剪了 '+flakes+' 片纸雪花。'));
    if (flakes) {
      const row = sheet.lastElementChild;
      const flake = node(row,'canvas');
      flake.setAttribute('aria-hidden','true');
      edition('recap-snow',48,48,c => {
        c.scale(2,2);
        ink(c,new Path2D(prints.snow),inks.red,rng(52),{bounds:[1,1,22,22]});
      },flake);
      row.insertBefore(flake,row.childNodes[1]);
    }
    if (s.chestnuts.batches) statistic('chestnut',local('Your best pan held '+best+' golden chestnut'+(best===1?'':'s')+'.',
      '烤得最好的一锅有 '+best+' 颗金黄的栗子。'));
    if (sentAt) {
      const d = new Date(sentAt);
      statistic('letter',local('Your letter flew up the chimney on '+d.toLocaleDateString('en-GB',{month:'long',day:'numeric'})+'.',
        '你的信在 '+(d.getMonth()+1)+' 月 '+d.getDate()+' 日飞上了烟囱。'));
    }
    if (s.takenDownAt) button(sheet,'rebuild',local('Rebuild the tree','重新装树'),()=>{
      if (rebuildTree(storage,s,date())) {
        last = null;
        view.style = s.lights.style;
        station(0);
      }
    }).classList.add('house-link');
    else button(sheet,'keep-decorating',local('Back to the room','回客厅'),()=>station(0)).classList.add('house-link');
    button(sheet,'farewell',local('Back to the city','回到城里'),()=>exit()).classList.add('house-primary');
  }
  function update() {
    for (const {b,item} of pins) {
      const p = item.slot != null ? fir.point(item.slot) :
        room.treeRoot.localToWorld(projected.fromArray(item.xyz || yearSpot)).project(camera);
      b.style.left = (1+p.x)*50+'%';
      b.style.top = (1-p.y)*50+'%';
    }
  }
  function putAway(item,source) {
    if (!packItem(s,item.id,date())) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rect = reduced ? null : source.getBoundingClientRect();
    last = item;
    save();
    audio.play(item.art?.cuts ? 'paper' : 'glass');
    refresh();
    const destination = ui.querySelector('[data-cell="'+item.id+'"]');
    destination.scrollIntoView({block:'nearest'});
    if (reduced) return;
    const end = destination.getBoundingClientRect();
    const flying = thumbnail(ui,item,year);
    flying.className = 'pack-flying';
    const position = b => 'translate('+ (b.left+b.width/2-30)+'px,'+(b.top+b.height/2-30)+'px)';
    const flight = flying.animate([{transform:position(rect)},{transform:position(end)+' rotate(22deg) scale(.55)'}],
      {duration:550,easing:'ease-in-out'});
    flight.onfinish = ()=>flying.remove();
  }
  function unwind(kit) {
    const strip = button(ui,'unwind','↓',null,'pack-unwind');
    const count = node(kit,'p');
    const remaining = () => count.textContent = local('Bulbs left · ','剩余灯泡 · ')+s.lights.path.length;
    remaining();
    strip.onpointerdown = e => {
      if (e.button) return;
      strip.setPointerCapture(e.pointerId);
      view.unwinding = true;
      const start = e.clientY, n = s.lights.path.length;
      const distance = strip.clientHeight*.75;
      strip.onpointermove = p=>{
        const keep = Math.max(0,n-Math.floor(n*(p.clientY-start)/distance));
        if (keep>=s.lights.path.length) return;
        s.lights.path.length=keep;
        s.on=s.plugged=false;
        remaining();
        audio.play('click');
        if (!keep) { save(); refresh(); }
      };
      strip.onlostpointercapture = ()=>{ view.unwinding=false; strip.onpointermove=null; save(); };
    };
  }
  function render() {
    view.unwinding = false;
    pins.length = 0;
    const y = seasonWindow(date()).year;
    if (year !== y) { year=y; last=null; }
    room.treeRoot.visible = !s.takenDownAt;
    box.sync(s.takenDownAt && year);
    if (view.help) return;
    if (view.task === 'family') return family();
    if (view.task !== 'takedown' && view.task !== 'recap') return;
    const goal = ui.querySelector('.house-goal');
    if (view.task === 'recap' || s.takenDownAt) { goal.hidden=true; return memories(); }
    if (!packingTree(s)) {
      const prompt = node(ui,'section',null,'pack-recap house-print');
      prompt.setAttribute('role','group');
      node(prompt,'h2',local('Take down the tree?','要撤下圣诞树吗？'));
      node(prompt,'p',local('You can decorate again and keep your keepsakes.','纪念品会保留，你也可以重新装树。'));
      button(prompt,'confirm',local('Start packing','确认撤树'),()=>{
        if (beginPacking(s,date())) save();
        refresh();
      }).classList.add('house-primary');
      button(prompt,'cancel',local('Keep the tree up','继续保留圣诞树'),()=>station(1)).classList.add('house-link');
      return;
    }
    const step = stage(s);
    const kit = node(ui,'section',null,'house-kit house-print pack-kit');
    kit.dataset.leader = '';
    node(kit,'h3',local('Pack the tree','收起圣诞树'));
    const items = inventory(s);
    const grid = node(kit,'div',null,'pack-grid pack-original');
    const compartments = Array.from({length:24},(_,i)=>node(grid,'span',String(i+1)));
    const trays = {};
    for (const item of items) {
      let cell = compartments[item.number-1];
      if (!cell) {
        const kind = item.art?.cuts ? 'storybook' : 'keepsakes';
        if (!trays[kind]) {
          node(kit,'small',kind === 'storybook' ? local('Storybook','故事书') : local('Family box','手作盒'));
          trays[kind] = node(kit,'div',null,'pack-grid pack-'+kind);
        }
        cell = node(trays[kind],'span');
      }
      cell.dataset.cell = item.id;
      if (s.packed.includes(item.id)) {
        cell.replaceChildren();
        thumbnail(cell,item,year);
        cell.title = stamp(item.at);
        continue;
      }
      cell.textContent=item.number || (item.art?.cuts ? '❄' : '◇');
      const b = button(ui,item.id,'',()=>putAway(item,b),'pack-pin');
      b.setAttribute('aria-label',local('Pack away ','收好 ')+cell.textContent);
      pins.push({b,item});
    }
    if (last) {
      node(kit,'p',stamp(last.at),'pack-note');
      node(kit,'small',last.art?.cuts ? local('Pressed in the storybook','夹进故事书里') :
        last.number ? local('Back in compartment ','放回原格 · ')+last.number : local('In the family box','放进家里的小盒'));
    }
    if (step === 'items') goal.textContent=local('Tap an ornament to tuck it away','点树上的饰品，逐件放回盒子');
    if (step === 'unwind') {
      goal.textContent=local('Drag down to unwind the lights','从上往下拖，把灯串绕回来');
      unwind(kit);
    }
    if (step === 'topper') {
      goal.textContent=local('Take the topper down last','最后取下顶饰');
      const b = button(ui,'topper','',()=>{ s.topper=null; audio.play('bell'); save(); refresh(); },'pack-pin');
      b.setAttribute('aria-label',goal.textContent);
      pins.push({b,item:{xyz:[0,2.32,0]}});
    }
    if (step === 'close') {
      goal.textContent=local('One last thing. Close the box.','最后，盖上盒子。');
      button(kit,'close',local('Close the box','盖上盒子'),()=>{
        if (closeBox(storage,s,date())) audio.play('wood');
        refresh();
      });
    }
    update();
  }
  return {render,update,dispose:box.dispose};
}
