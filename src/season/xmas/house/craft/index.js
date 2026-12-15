import { Raycaster, Vector2 } from 'three';
import { lang } from '../../../../i18n.js';
import { seasonWindow } from '../../../calendar.js';
import { atPlace, cutsPaper, pack, paneCenter, placeFlake, unpack } from './state.js';
import { clearDecals, decal, paintTile } from './art.js';
import { colors, disposeCraftPreview, drawBaublePaint, drawFlake, drawFold, fonts } from './print-art.js';
import { craftItems } from '../packing.js';
import { createYearGlass } from '../tree/ornaments.js';
import { craftYearPlace, propLight, yearStand } from '../keepsakes-3d.js';
import { optionRow, withHouseType } from '../interface.js';
import './craft.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
function node(tag, parent, text) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent, action, text, click, disabled = false) {
  const el = node('button',parent,text);
  el.type = 'button';
  el.dataset.craft = action;
  el.className = ['fold','unfold','hang'].includes(action) ? 'house-primary' : 'house-link';
  el.disabled = disabled;
  el.onclick = click;
  return el;
}
function point(e) {
  const {left,top,width,height} = e.currentTarget.getBoundingClientRect();
  return [Math.round((e.clientX-left)*256/width),Math.round((e.clientY-top)*256/height)];
}

function hangCraft(scene, { treeRoot: tree, materials }, s, meshes) {
  const pane = atPlace(s,'window');
  if (pane.length) {
    const mesh = decal(scene,'house-paper-window',2.4,1.6,960,c => {
      pane.forEach(({cuts},i) => {
        const [x,y] = paneCenter(i);
        paintTile(c,x,y,121,ctx => drawFlake(ctx,cuts));
      });
    });
    mesh.position.set(2.201,1.841,-2.802);
    meshes.push(mesh);
  }
  craftItems(s).forEach(({id,art:item,xyz}) => {
    if (s.packed.includes(id) || s.takenDownAt) return;
    const mesh = item.cuts ? decal(tree,'house-paper-tree',.18,.18,256,c => drawFlake(c,item.cuts)) :
      createYearGlass(tree, materials, c => drawBaublePaint(c,item));
    if (!item.cuts) {
      mesh.name = 'house-painted-bauble';
      withHouseType(item.hand === 1 ? 'Kalam' : '"IM Fell English"',item.text,() => {
        if (mesh.parent) mesh.userData.updatePaint(c => drawBaublePaint(c,item));
      });
    }
    mesh.position.fromArray(xyz);
    meshes.push(mesh);
  });
}

export function createCraft({ui,s,view,scene,camera,room,save,refresh,audio,task,station,date}) {
  const meshes = [];
  const ray = new Raycaster(), pointer = new Vector2();
  let preview, light;
  let previous, folds = 0, cuts = [], open = false, placed = '', glass, back = false, season;
  function reset() {
    folds = 0;
    cuts = [];
    open = false;
    placed = '';
  }

  function render() {
    const year = seasonWindow(date()).year;
    if (season !== year) {
      season = year;
      reset();
      glass = undefined;
      back = false;
    }
    const key = JSON.stringify([s.practiceFlake,s.snowflakes,s.bauble,s.baublePacked,s.familyHung,s.packed,s.takenDownAt,season]);
    if (key !== previous) {
      clearDecals(meshes);
      hangCraft(scene, room, s, meshes);
      previous = key;
    }
    if (preview) preview.group.visible = light.visible = false;
    if (view.midnight || view.help || !['craft','bauble'].includes(view.task)) return;
    const ball = view.task === 'bauble';
    const goal = ui.querySelector('.house-goal');
    const board = node('section',ui);
    board.className = 'craft-board';
    const kit = node('div',board);
    kit.className = 'craft-tools house-tag';
    node('h3',kit,ball ? local('Year bauble','年份球') : local('Paper snowflake','纸雪花'));
    if (ball) {
      glass ??= s.bauble ? { ...s.bauble, dots:s.bauble.dots.slice() } : { text:'', color:0, hand:0, dots:[] };
      goal.textContent = local('Write a name, then tap the glass to paint dots','写下名字，点一下玻璃球画圆点');
      if (!preview) {
        preview = yearStand(scene,room.materials,craftYearPlace,c => drawBaublePaint(c,glass));
        light = propLight(scene,craftYearPlace);
      }
      room.station(10);
      preview.group.visible = light.visible = true;
      board.classList.add('craft-glass-board');
      const surface = node('div',board);
      surface.className = 'craft-paper craft-glass-touch';
      const paint = () => {
        const written = back ? String(year) : glass.text;
        withHouseType(glass.hand === 1 ? 'Kalam' : '"IM Fell English"', written, () => {
          if (!surface.isConnected) return;
          preview.glass.rotation.y = back ? Math.PI : 0;
          preview.glass.userData.updatePaint(c => drawBaublePaint(c,glass,back ? String(year) : undefined));
        });
      };
      const swatches = node('div',kit);
      swatches.className = 'craft-swatches';
      const names = lang() === 'zh' ? ['冬青红','冷杉绿','湖蓝','琥珀','梅紫','青瓷'] :
        ['Holly','Fir','Lake','Amber','Plum','Teal'];
      colors.forEach((color,i) => {
        const btn = button(swatches,'color-'+i,'',() => { glass.color = i; refresh(); });
        btn.className = '';
        btn.style.background = color;
        btn.setAttribute('aria-label',names[i]);
        btn.setAttribute('aria-pressed',glass.color === i);
      });
      const input = node('input',kit);
      input.dataset.craft = 'text';
      input.placeholder = local('Up to 16 characters','最多 16 个字');
      input.setAttribute('aria-label',input.placeholder);
      input.value = glass.text;
      input.style.fontFamily = fonts[glass.hand];
      input.oncompositionend = input.oninput = e => {
        if (e.isComposing) return;
        glass.text = input.value = Array.from(input.value).slice(0,16).join('');
        back = false;
        flip.textContent = local('Back · ','背面 · ')+year;
        audio.play('pencil');
        paint();
      };
      const hands = node('div',kit);
      hands.className = 'craft-hands';
      hands.setAttribute('role','group');
      hands.setAttribute('aria-label',local('Lettering','笔迹'));
      [local('Serif','衬线'), local('Handwritten','手写'),local('Print','印刷体')].forEach((name,i) => {
        const sample = button(hands,'hand-' + i,'Aa 冬',() => {
          glass.hand = i;
          back = false;
          refresh();
        });
        sample.className = 'craft-hand';
        sample.style.fontFamily = fonts[i];
        sample.setAttribute('aria-label',name);
        sample.setAttribute('aria-pressed',String(glass.hand === i));
      });
      surface.onpointerdown = e => {
        if (e.button || back || glass.dots.length >= 24) return;
        ray.setFromCamera(pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera);
        preview.glass.updateWorldMatrix(true,true);
        const uv = ray.intersectObject(preview.glass.children[0],false)[0]?.uv;
        if (!uv) return;
        // 存档兼容旧的正面绘图区，点位反算为贴图像素。
        const x = Math.round(uv.x*256), y = Math.round((1-uv.y)*256);
        if (Math.hypot(x-128,y-137)>106) return;
        glass.dots.push([x,y]);
        audio.play('glass');
        paint();
      };
      const flip = button(kit,'flip',back ? local('Front','看正面') : local('Back · ','背面 · ')+year,() => {
        back = !back;
        refresh();
        ui.querySelector('.craft-paper')?.classList.add('fold');
      });
      button(kit,'undo',local('Remove last dot','擦去最后一点'),() => { glass.dots.pop(); back = false; paint(); });
      button(kit,'hang',local('Hang on the tree','挂上树'),() => {
        s.baublePacked = false;
        s.bauble = { ...glass, at:+date(), dots:glass.dots.slice() };
        back = false;
        save();
        audio.play('glass');
        station(1);
      });
      paint();
      return;
    }

    const mat = node('div',board);
    mat.className = 'craft-mat';
    board.prepend(mat);
    const canvas = node('canvas',mat);
    canvas.className = 'craft-paper';
    canvas.width = canvas.height = 768;
    const c = canvas.getContext('2d');
    c.scale(3,3);
    let pending;
    const full = s.snowflakes.length >= 12;
    const practice = !s.practiced || placed === 'practice';
    node('small',mat,practice ? local('Practice','练习') : local('Snowflakes · ','纸雪花 · ')+s.snowflakes.length+'/12');
    const draw = () => {
      c.clearRect(0,0,256,256);
      if (open) drawFlake(c,pack(cuts));
      else if (full) drawFlake(c,s.snowflakes.at(-1).cuts);
      else drawFold(c,folds,cuts,pending);
    };
    draw();
    if (open && !placed) canvas.classList.add('unfold');
    if (placed || full) {
      goal.textContent = full ? local('All twelve snowflakes are saved','十二片纸雪花都保存好了') :
        local('Your snowflake is in place','雪花挂好了');
      if (!full) button(kit,'again',local('Cut another','再剪一张'),() => { reset(); refresh(); });
      button(kit,'room',local('Look around','回全屋看看'),() => station(0));
      button(kit,'bauble',local('Paint a bauble','写年份球'),() => task('bauble'));
    } else if (folds < 3) {
      goal.textContent = local('Fold the paper three times','把纸对折三次');
      button(kit,'fold',local('Fold','对折')+' · '+folds+'/3',() => {
        folds++;
        audio.play('paper');
        refresh();
        ui.querySelector('.craft-paper')?.classList.add('fold');
      });
    } else if (!open) {
      node('p',kit,local('Drag a line on the folded paper. Lift to snip.','按住画出想剪掉的形状，松开下剪。'));
      goal.textContent = local('Make three cuts, then unfold','剪掉三块，然后展开');
      button(kit,'undo',local('Undo','撤销'),() => { cuts.pop(); refresh(); },!cuts.length);
      button(kit,'unfold',local('Unfold','展开')+' · '+cuts.length+'/16',() => {
        open = true;
        audio.play('unfold');
        refresh();
      },cuts.length<3);
      canvas.onpointerdown = e => {
        if (cuts.length >= 16 || pending || e.button !== 0) return;
        canvas.setPointerCapture(e.pointerId);
        pending = [point(e)];
      };
      canvas.onpointermove = e => {
        if (!pending) return;
        const [x,y] = point(e), [a,b] = pending.at(-1);
        if (Math.hypot(a-x,b-y)>2) pending.push([x,y]);
        draw();
      };
      canvas.onpointercancel = () => { pending = undefined; draw(); };
      canvas.onpointerup = e => {
        if (!pending) return;
        canvas.onpointermove(e);
        const path = pending;
        pending = undefined;
        if (!cutsPaper(path)) {
          draw();
          return;
        }
        cuts.push(unpack(pack([path]))[0]);
        audio.play('snip');
        refresh();
      };
    } else {
      goal.textContent = local('Where should it go?','把雪花放在哪里？');
      for (const [id,en,zh] of [['tree','Our tree','挂到小树'],['window','Window','贴到窗上'],['branch','My city branch','送到城里大树']]) {
        const destination = button(kit,id,local(en,zh),() => {
          if (!placeFlake(s,cuts,id,date())) return;
          placed = practice ? 'practice' : id;
          audio.play('glass');
          save();
          refresh();
        });
        destination.classList.remove('house-link');
        optionRow(destination, 'place-' + id);
      }
      button(kit,'again',local('Start afresh','换张新纸'),() => {
        s.practiced = true;
        save();
        reset();
        refresh();
      });
    }
  }
  return { render, update() {}, dispose() { clearDecals(meshes); disposeCraftPreview(preview,light,room.materials); } };
}
