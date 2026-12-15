import { Vector3 } from 'three';
import { lang } from '../../../i18n.js';
import { getSeasonState } from '../../state.js';
import { seasonWindow } from '../../calendar.js';
import { atPlace } from './craft/state.js';
import { clearDecals, decal, drawBauble, drawFlake, paintTile } from './craft/art.js';

// 窗上的每片纸都取自原刀口。将侧窗四格画在同一张透明贴图上。
function windows(group, flakes, meshes) {
  for (let i = 0; i < flakes.length; i += 4) {
    const side = i < 8 ? 1 : -1;
    const pane = decal(group, 'house-window-flakes', 2.5, 3, 512, c => {
      flakes.slice(i,i+4).forEach(({cuts}, j) => {
        paintTile(c, 128 + j%2 * 256, 154 + Math.floor(j/2)*307, 222, ctx => drawFlake(ctx, cuts));
      });
    });
    pane.rotation.y = side * Math.PI / 2;
    pane.position.set(side*7.39, 3.34, i%8 ? -2.5 : 2.5);
    meshes.push(pane);
  }
}

function bough(c, flakes, count, bauble, year) {
  c.fillStyle = '#583523';
  c.fillRect(8,78,1008,23);
  for (let i = 0; i < 56; i++) {
    c.save();
    c.translate(21 + i * 17.5,88);
    c.rotate((i%2 ? 1 : -1) * (.45 + (i%5)*.11));
    c.fillStyle = ['#396955','#275444','#194331'][i%3];
    c.beginPath();
    c.moveTo(0,15);
    c.lineTo(81,-8);
    c.lineTo(1,-14);
    c.fill();
    c.restore();
  }
  const cord = (x,y) => {
    c.fillStyle = '#e5be7f';
    c.fillRect(x-2,91,4,y-91);
  };
  cord(165,184);
  c.fillStyle = '#bc783f';
  c.fillRect(49,181,232,121);
  c.fillStyle = '#f3c47e';
  c.fillRect(53,185,224,113);
  c.fillStyle = '#572f21';
  c.textAlign = 'center';
  c.font = 'bold 52px Georgia';
  c.fillText(String(count),165,241);
  c.font = 'italic 34px Georgia,serif';
  c.fillText(lang() === 'zh' ? '传家饰品' : 'Heirlooms',165,281);
  if (bauble) {
    cord(396,151);
    paintTile(c,396,256,210,ctx => drawBauble(ctx,bauble,year));
  }
  const left = bauble ? 520 : 295;
  const columns = Math.max(1,Math.ceil(flakes.length / (flakes.length > 6 ? 2 : 1)));
  const step = (1000-left) / columns;
  flakes.forEach(({cuts},i) => {
    const x = left + step*(i%columns+.5), y = 184 + (i>=columns ? 119 : i%2*29);
    const size = Math.min(step*.97,flakes.length > 6 ? 93 : 173);
    cord(x,y-size*.41);
    paintTile(c,x,y,size,ctx => drawFlake(ctx,cuts));
  });
}

export function mountBranch({ scene, group, camera, hud, tree }) {
  const meshes = [];
  const point = new Vector3(tree.target.x+2, 21, tree.target.z+23);
  const el = document.createElement('button'), card = document.createElement('aside');
  const title = document.createElement('span');
  el.className = 'city-pin xmas-branch-label';
  el.type = 'button';
  el.append(title);
  card.className = 'city-glass xmas-house-card';
  let previous, count = 0, shown = false;
  function localize() {
    const zh = lang() === 'zh';
    title.textContent = zh ? '你那根树枝' : 'Your branch';
    card.textContent = zh ? '传家饰品 · ' + count : 'Heirlooms · ' + count;
  }
  const anchor = point.clone();
  anchor.y += 3;
  const detach = hud.attachSeasonLabel({ id:'xmas-branch', el, point:anchor, card, onLocalize:localize,
    visible: () => shown && camera.position.distanceToSquared(point) < 112 ** 2 && camera.position.z > point.z });
  el.onpointerenter = el.onfocus = () => {
    const rect = el.getBoundingClientRect();
    card.style.left = Math.max(10,Math.min(innerWidth-185,rect.left)) + 'px';
    card.style.top = Math.max(10,rect.top-57) + 'px';
    card.hidden = false;
  };
  el.onpointerleave = el.onblur = () => { card.hidden = true; };
  return {
    sync(s) {
      const pane = atPlace(s,'window'), flakes = atPlace(s,'branch');
      const year = seasonWindow(getSeasonState().date).year;
      count = s.ornaments?.length ?? 0;
      const key = JSON.stringify([pane,flakes,s.bauble,count,year,lang()]);
      if (key === previous) return;
      previous = key;
      clearDecals(meshes);
      localize();
      windows(group,pane,meshes);
      shown = !!(count || flakes.length || s.bauble);
      if (!shown) return;
      const branch = decal(scene,'house-personal-branch',15,5.625,1024,c => bough(c,flakes,count,s.bauble,year));
      branch.material.color.setScalar(.77);
      branch.position.copy(point);
      meshes.push(branch);
    },
    dispose() { detach(); clearDecals(meshes); },
  };
}
