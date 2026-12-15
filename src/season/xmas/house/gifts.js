import { CanvasTexture, Group, Matrix4, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { TubeGeometry } from 'three/src/geometries/TubeGeometry.js';
import { lang } from '../../../i18n.js';
import { seasonWindow } from '../../calendar.js';
import { SCORES } from '../audio/scores.js';
import { parts, roundedBox } from './room-parts.js';
import { edition } from './print-kit.js';
import { drawGiftPaper } from './gift-paper.js';
import { drawBaublePaint } from './craft/print-art.js';
import { createHeirloom, createYearGlass } from './tree/ornaments.js';
import { packingTree } from './state.js';
import { cylinders, angleDelta, createMovement, giftTag, openGift, hangYear, showPaper,
  yearSpot, pickleSpot, findPickle, warmth } from './gifts-state.js';
import { boxPlace, craftYearPlace, globePlace, makeGlobe, makeMusicBox, propLight, yearStand } from './keepsakes-3d.js';
import { optionRow, withHouseType } from './interface.js';
import './gifts.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const palette = ['#a8363c','#1c6155','#356081'];
const keys = ['globe','musicBox'];
const zhTitles = ['圣诞树','装饰大厅','平安夜','祝你圣诞快乐','冬青与常春藤'];
const yearGlass = year => ({color:2, hand:0, dots:[], text:'Night City · ' + year});

function node(parent, tag, key, text) {
  const el = document.createElement(tag);
  el.dataset.gift = key;
  if (tag === 'button' && (key === 'use' || key === 'hang')) el.className = 'house-primary';
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent, key, text, action) {
  const el = node(parent,'button', key, text);
  el.type = 'button';
  el.onclick = action;
  return el;
}
function createPresents(root, materials) {
  return [0,1,2].map(i => {
    const box = new Group(), batch = parts(box, materials), put = batch.local();
    const w = [.38,.4,.29][i], h = [.32,.24,.28][i];
    box.name = 'wrapped-gift-' + i;
    box.position.set([-.51,-.056,.393][i], .052, [.685,.815,.736][i]);
    box.rotation.y = [.23,-.1,-.25][i];
    box.rotation.z = [0, .035, -.063][i];
    root.add(box);
    const canvas = document.createElement('canvas');
    const texture = new CanvasTexture(edition('parcel-'+i,512,512,c => drawGiftPaper(c,i),canvas));
    texture.colorSpace = SRGBColorSpace;
    const wrapper = new MeshStandardMaterial({map:texture,roughness:.91});
    for (const [width,height,y] of [[w,h,h/2],[w+.023,.066,h]]) {
      const lid = new Mesh(roundedBox(width,height,width,.006),wrapper);
      lid.position.y = y;
      lid.castShadow = lid.receiveShadow = true;
      box.add(lid);
    }
    box.userData.paper = 'url("' + canvas.toDataURL() + '")';
    const ribbon = [0x9e3b32,0xc8913f,0x9e3b32][i];
    for (const a of [0, Math.PI/2]) {
      put('rounded', ribbon, 0, h+.034, 0, .032, .005, w+.022, 0,0,a, 'linen');
      for (const side of [-1,1]) put('rounded', ribbon, side * Math.sin(a) * (w*.5+.013), h*.5,
        side * Math.cos(a) * (w*.5+.013), .032, h+.053, .006, 0,0,a, 'linen');
    }
    for (const side of [-1, 1]) {
      const loop = new CatmullRomCurve3([[0,0,0],[.086,.024,-.026],[.082,.078,.017],[.035,.051,.052],[0,.0,0]]
        .map(([x,y,z]) => new Vector3(side*x,y,z)));
      const tail = new CatmullRomCurve3([[0,0,0],[.063,.016,.045],[.109,-.002,.086],[.136,-.033,.117]]
        .map(([x,y,z]) => new Vector3(side*x,y,z)));
      for (const curve of [loop,tail]) {
        batch.custom(new TubeGeometry(curve, 16, .006, 5), 'linen', new Matrix4().makeTranslation(0,h+.046,0), ribbon);
      }
    }
    put('book', '#efe6d2', .072,h-.049,w/2+.023,.112,.056,.006,-.28,0,0,'paper');
    batch.bake();
    return box;
  });
}

function paperBalls(root) {
  const paper = new Group(), batch = parts(paper);
  paper.name = 'crumpled-paper';
  root.add(paper);
  for (let i = 0; i < 5; i++) {
    const put = batch.local(-.43+i*.252,.096,1.02+Math.sin(i*4)*.08,i*2.2);
    for (let j = 0; j < 4; j++) put('leaf',j ? palette[i%3] : '#f7dbab',Math.sin(j*4)*.04,0,0,.124,.099,.096,j,0,j*2);
  }
  batch.bake();
  return paper;
}

export function createGifts({ ui, s, view, room, scene, camera, date, task, station, refresh, save, audio, signal }) {
  const root = new Group(), mantel = new Group(), pins = [], point = new Vector3();
  scene.add(mantel);
  scene.add(root);
  root.position.copy(room.treeRoot.position);
  const { materials } = room;
  const presents = createPresents(root, materials), paper = paperBalls(root);
  const pickle = createHeirloom(root, 23, materials);
  pickle.name = 'glass-pickle';
  pickle.scale.setScalar(.68);
  pickle.rotation.set(.12, -.32, .12);
  const globeModel = makeGlobe(mantel,materials), musicModel = makeMusicBox(mantel,materials);
  const models = [globeModel.group,musicModel.group];
  const lamps = [globePlace,boxPlace,craftYearPlace].map(place => propLight(mantel,place));
  const stand = yearStand(mantel,materials,craftYearPlace,c => drawBaublePaint(c,yearGlass('')));
  const anchor = new Vector3();
  let year, glass, selected, torn = 0, nextBell = 0, animate, crankHit, globeHit;

  function focusProp(i) {
    room.station(8+i);
    lamps.forEach((lamp,index) => { lamp.visible = index === i; });
    globeModel.focus(i === 0);
    stand.group.visible = i === 2;
    if (i < 2) models[1-i].visible = false;
  }

  function commit(sound) {
    audio.play(sound);
    save();
    refresh();
  }

  function pin(el, model, offset = 0) {
    pins.push({ el, model, offset });
    return el;
  }

  function syncModels() {
    const current = seasonWindow(date()).year;
    if (year !== current) {
      year = current;
      selected = undefined;
      torn = 0;
      if (!glass) {
        glass = createYearGlass(root, materials, c => drawBaublePaint(c,yearGlass(year)));
        glass.name = 'night-city-bauble';
        glass.position.fromArray(yearSpot);
      } else glass.userData.updatePaint(c => drawBaublePaint(c,yearGlass(year)));
      const inscription = yearGlass(year);
      withHouseType('"IM Fell English"',inscription.text,() => {
        if (signal.aborted || year !== current) return;
        stand.glass.userData.updatePaint(c => drawBaublePaint(c,inscription));
        glass.userData.updatePaint(c => drawBaublePaint(c,inscription));
      });
    }
    root.visible = view.morning;
    const ready = root.visible;
    presents.forEach((box,i) => { box.visible = ready && !s.morning.presents.includes(i); });
    paper.visible = ready && showPaper(s);
    ui.toggleAttribute('data-paper',paper.visible);
    pickle.visible = ready && !s.takenDownAt && !packingTree(s) && !s.morning.pickleAt;
    pickle.position.fromArray(pickleSpot());
    glass.visible = !!s.morning.yearAt && !s.packed.includes('year');
    // 盖盒只收树上的物件。留在壁炉架上的两件礼物仍可取用。
    mantel.visible = view.morning || !!s.takenDownAt;
    models.forEach((model,i) => { model.visible = s.keepsakes[keys[i]]; });
    lamps.forEach(lamp => { lamp.visible = false; });
    stand.group.visible = false;
    globeModel.focus(false);
    return ready;
  }

  function choose(i) {
    selected = i;
    torn = 0;
    if (view.task !== 'gifts') task('gifts');
    else refresh();
  }
  function chooseBox(goal) {
    room.station(1);
    const allOpen = s.morning.presents.length === 3;
    const canHang = !s.takenDownAt && !packingTree(s);
    goal.textContent = allOpen && !s.morning.yearAt && canHang ? local('Hang the year bauble on the tree','把年份玻璃球挂上树') :
      allOpen ? local('Your keepsakes are on the mantel','纪念品已经摆上壁炉架') :
      local('Choose a parcel beneath the tree','挑一个树下的礼盒');
    const tray = node(ui,'section','tray');
    tray.className = 'house-kit house-tag';
    tray.dataset.leader = '';
    node(tray,'h3','heading',local('Under the tree','圣诞树下'));
    presents.forEach((box,i) => {
      const label = giftTag(s,i,lang());
      if (box.visible) {
        const hit = pin(button(ui,'box-'+i,'',() => choose(i)),box,.43);
        hit.setAttribute('aria-label',label);
        const exhibit = node(hit,'span','exhibit',label);
        exhibit.className = 'house-exhibit';
        const tag = button(tray,'tag-'+i,label,() => choose(i));
        tag.setAttribute('aria-pressed', String(selected === i));
        optionRow(tag, 'gift-paper-' + i);
        tag.firstElementChild.style.setProperty('--wrap',box.userData.paper);
      } else {
        button(tray,'again-'+i,title(i),() => choose(i));
      }
    });
  }
  function title(i) {
    return [local('Night City snow globe','不夜城雪景球'),local('Music box','八音盒'),local('Night City · ','不夜城 · ')+year][i];
  }
  function unwrap(goal) {
    const i = selected, opened = s.morning.presents.includes(i);
    const stage = node(ui,'section','stage');
    stage.classList.add('gift-paper-' + i);
    stage.style.setProperty('--wrap',presents[i].userData.paper);
    if (opened) {
      focusProp(i);
      stage.classList.add('house-prop-controls');
      node(stage,'h2','name',title(i));
      if (i < 2) button(stage,'use',i ? local('Wind it','上发条') : local('Shake it','摇一摇'),() => task(keys[i]));
      else if (!s.morning.yearAt && !s.takenDownAt && !packingTree(s)) button(stage,'hang',local('Hang on the tree','挂到树上'),() => {
        if (!hangYear(s,date())) return;
        selected = undefined;
        commit('glass');
      });
      goal.textContent = i < 2 ? local('It will stay on your mantel','以后在壁炉架上也能找到它') :
        s.morning.yearAt && !s.packed.includes('year') ? local('Hanging on your tree','已经挂到树上') :
          local('A little piece of this year','留下这一年的纪念');
    } else {
      const label = giftTag(s,i,lang());
      const parcel = node(stage,'div','parcel');
      const lid = button(parcel,'lid',local('Lift the lid','揭开盒盖'),() => {
        if (torn === 10 && openGift(s,i,date())) commit('unfold');
      });
      lid.disabled = torn < 10;
      goal.textContent = torn < 10 ? local('Drag across the wrapping paper','按住拖动，撕开彩纸') : local('Lift the lid','揭开盒盖');
      if (torn < 10) {
        const wrap = node(parcel,'div','wrap');
        const strips = Array.from({length:10}, (_,n) => {
          const strip = node(wrap,'i','strip');
          strip.style.setProperty('--index',n);
          strip.hidden = n < torn;
          return strip;
        });
        node(wrap,'span','tag',label);
        wrap.onpointerdown = e => {
          if (e.button) return;
          wrap.setPointerCapture(e.pointerId);
          let x = e.clientX, y = e.clientY, distance = 0;
          const step = wrap.clientWidth * .078;
          wrap.onpointermove = p => {
            if (!wrap.hasPointerCapture(p.pointerId)) return;
            distance += Math.hypot(p.clientX-x,p.clientY-y);
            x = p.clientX; y = p.clientY;
            if (distance < step) return;
            audio.play('tear');
            while (distance >= step && torn < 10) {
              strips[torn++].className = 'torn';
              distance -= step;
            }
            if (torn === 10) {
              lid.disabled = false;
              wrap.classList.add('off');
              goal.textContent = local('Lift the lid','揭开盒盖');
            }
          };
        };
      }
    }
    button(stage,'back',local('Other presents','看看其他礼物'),() => {
      selected = undefined;
      refresh();
    });
  }

  function closeup(key) {
    const stage = node(ui,'section','stage');
    stage.classList.add('house-prop-stage');
    const hit = node(stage,'div',key);
    button(stage,'shelf',local('Back to the mantel','放回壁炉架'),() => station(2)).className = 'house-link';
    return hit;
  }

  function globe(goal) {
    focusProp(0);
    const hit = closeup('globe');
    globeHit = hit;
    goal.textContent = local('Shake the globe from side to side','握住雪景球，左右摇晃');
    hit.onpointerdown = e => {
      if (e.button) return;
      hit.setPointerCapture(e.pointerId);
      let x = e.clientX;
      hit.onpointermove = p => {
        if (!hit.hasPointerCapture(p.pointerId)) return;
        const dx = (p.clientX-x)*512/hit.clientWidth;
        if (Math.abs(dx) < 4) return;
        x = p.clientX;
        if (globeModel.shake(Math.max(-60,Math.min(60,dx)))) audio.play('glass');
        hit.dataset.shaken = 'true';
      };
    };
    animate = globeModel.update;
  }

  function musicBox(goal) {
    focusProp(1);
    const hit = closeup('musicBox');
    crankHit = hit;
    const menu = node(ui,'section','cylinders');
    menu.className = 'house-kit house-tag';
    menu.dataset.leader = '';
    node(menu,'h3','heading',local('Music cylinders','更换音筒'));
    const index = s.keepsakes.cylinder;
    cylinders.forEach((id,i) => {
      const b = button(menu,'cylinder-'+i,local(SCORES[id].title,zhTitles[i]),() => {
        s.keepsakes.cylinder = i;
        commit('metal');
      });
      b.setAttribute('aria-pressed',String(index === i));
      optionRow(b, 'cylinder-sample');
    });
    const movement = createMovement(cylinders[index]);
    let crank = 0;
    goal.textContent = local('Draw circles around the brass handle','绕着黄铜把手画圈，上紧发条');
    hit.onpointerdown = e => {
      if (e.button) return;
      hit.setPointerCapture(e.pointerId);
      const rect = hit.getBoundingClientRect();
      const angle = p => Math.atan2(p.clientY-rect.y-rect.height/2,p.clientX-rect.x-rect.width/2);
      let previous = angle(e), time = e.timeStamp;
      hit.onpointermove = p => {
        if (!hit.hasPointerCapture(p.pointerId)) return;
        const next = angle(p), delta = angleDelta(previous,next);
        previous = next;
        if (Math.abs(delta) < .01 || Math.abs(delta) > 1.6) return;
        crank += delta;
        movement.turn(delta,(p.timeStamp-time)/1000);
        time = p.timeStamp;
        hit.dataset.speed = movement.speed.toFixed(3);
      };
    };
    animate = dt => {
      if (!movement.speed) return;
      movement.advance(dt,pitch => audio.play('cylinder',pitch));
      musicModel.wind(movement.phase,crank);
      hit.dataset.speed = movement.speed.toFixed(3);
    };
  }

  ui.addEventListener('pointermove', e => {
    if (view.task !== 'hunt' || view.help || !pickle.visible || !root.visible || e.timeStamp < nextBell) return;
    pickle.getWorldPosition(point).project(camera);
    const dx = (e.clientX*2-innerWidth*(point.x+1))/innerHeight, dy = e.clientY*2/innerHeight+point.y-1;
    const heat = warmth(Math.hypot(dx,dy));
    if (heat <= 0) return;
    nextBell = e.timeStamp + 490-heat*355;
    audio.play('seek',heat);
  }, {signal});

  function render() {
    if (view.task !== 'gifts') { selected = undefined; torn = 0; }
    pins.length = 0;
    animate = crankHit = globeHit = undefined;
    const ready = syncModels();
    if (!mantel.visible || view.help) return;
    const goal = ui.querySelector('.house-goal');
    if (!view.task && [0,1].includes(view.station)) {
      presents.forEach((box,i) => {
        if (!box.visible) return;
        const b = pin(button(ui,'parcel-'+i,'',() => choose(i)),box,.22);
        b.setAttribute('aria-label',giftTag(s,i,lang()));
      });
    }
    if (!view.task && view.station === 2) {
      models.forEach((model,i) => {
        if (!model.visible) return;
        const b = pin(button(ui,'shelf-'+keys[i],'',() => task(keys[i])),model,i ? .11 : .18);
        b.setAttribute('aria-label',title(i));
      });
    }
    if (ready && view.task === 'gifts') {
      if (selected == null) chooseBox(goal);
      else unwrap(goal);
    } else if (ready && view.task === 'hunt') {
      goal.textContent = s.morning.pickleAt ? local('You found it! Good luck this year.','你找到了！今年的好运归你。') :
        local('Listen for a brighter ring among the branches','在枝叶间移动，铃声越清脆就越近');
      if (pickle.visible) {
        const b = pin(button(ui,'pickle','',() => { if (findPickle(s,date())) commit('bell'); }),pickle);
        b.setAttribute('aria-label',local('Glass pickle','玻璃酸黄瓜'));
      }
    } else if (view.task === 'globe' && s.keepsakes.globe) globe(goal);
    else if (view.task === 'musicBox' && s.keepsakes.musicBox) musicBox(goal);
    update(0);
  }
  function update(dt) {
    animate?.(dt);
    if (globeHit || crankHit) {
      const hit = globeHit ?? crankHit;
      (globeHit ? globeModel : musicModel).anchor.getWorldPosition(anchor).project(camera);
      hit.style.left = (1+anchor.x)*50+'%';
      hit.style.top = (1-anchor.y)*50+'%';
    }
    for (const {el,model,offset} of pins) {
      model.getWorldPosition(point);
      point.y += offset;
      point.project(camera);
      el.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      el.style.left = (1+point.x)*50+'%';
      el.style.top = (1-point.y)*50+'%';
    }
  }
  return {render,update,dispose() {
    const owned = new Set();
    for (const group of [root,mantel]) {
      group.removeFromParent();
      group.traverse(obj => {
        if (obj.geometry) owned.add(obj.geometry);
        obj.userData.disposePaint?.();
        const surfaces = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const surface of surfaces) {
          if (!surface || materials?.owns(surface)) continue;
          owned.add(surface);
          if (surface.map && !materials?.owns(surface.map)) owned.add(surface.map);
        }
        if (obj.isInstancedMesh) owned.add(obj);
      });
    }
    for (const resource of owned) resource.dispose();
  }};
}
