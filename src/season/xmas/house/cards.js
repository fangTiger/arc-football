import { lang, t } from '../../../i18n.js';
import { clearDecals, decal } from './craft/art.js';
import { greetings, seals } from './cards-data.js';
import { withHouseType } from './interface.js';
import './cards.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const sender = id => id === 'bazaar' ? local('Christmas Market','圣诞市集') : t('cityPlace_' + id);
const inks = ['#284d64','#8c3642','#24534a','#34466b','#91472f','#485338'];
const ids = Object.keys(greetings);
const paper = '#fff1cf', gilt = '#f3c472';

function polygon(c, fill, ...points) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}

function front(c, id) {
  const n = ids.indexOf(id), ink = inks[n % inks.length];
  c.fillStyle = paper;
  c.fillRect(0,0,320,390);
  c.fillStyle = ink;
  c.fillRect(10,10,300,370);
  c.strokeStyle = gilt;
  c.lineWidth = 2;
  c.strokeRect(18,18,284,354);
  for (let i = 0; i < 46; i++) {
    const x = 28 + (i*113+n*7)%264, y = 32 + (i*81+n*17)%180;
    if (Math.hypot(x-160,y-125) < 84) continue;
    c.fillStyle = i%3 ? paper : gilt;
    c.fillRect(x,y,i%3 ? 3 : 6,3);
  }
  c.save();
  c.translate(96,61);
  c.scale(2,2);
  c.lineWidth = 3;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = gilt;
  c.stroke(new Path2D(seals[id]));
  c.restore();
  polygon(c,'#acd1cf',19,210,95,227,164,206,301,234,301,278,19,278);
  polygon(c,paper,19,265,169,237,301,202,301,288,19,288);
  for (let i = 0; i < 6; i++) {
    const x = i < 3 ? 41 + i*29 : 196 + (i-3)*30, y = 254 - i*3;
    const h = 37 + (i*29+n*11)%66;
    polygon(c, '#193c3a',x-19,y,x,y-h,x+19,y);
    polygon(c, '#52756a',x,y,x,y-h,x+19,y);
    polygon(c, paper,x-9,y-h*.53,x,y-h,x+8,y-h*.63,x,y-h*.69);
  }
  polygon(c,paper,19,261,131,246,222,262,301,246,301,283,19,283);
  c.textAlign = 'center';
  c.fillStyle = paper;
  c.font = '28px "IM Fell English", "LXGW WenKai Screen", "Kaiti SC", serif';
  c.fillText(sender(id),160,327,257);
  c.font = '15px "IM Fell English", "LXGW WenKai Screen", "Kaiti SC", serif';
  c.fillStyle = gilt;
  c.fillText(local('N I G H T   C I T Y','不 夜 城'),160,355);
}

function cardLine(scene, senders) {
  // 整根绳子只占一个透明贴片，按到访记录绘制，不为未到过的地方预留空卡。
  const mesh = decal(scene,'house-card-line',3.2,.66,1920,c => {
    const y = x => 23 + 110 * (1 - ((x-960)/940)**2);
    c.strokeStyle = '#9e2b32';
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(20,y(20));
    c.quadraticCurveTo(960,243,1900,y(1900));
    c.stroke();
    const step = Math.min(239,1820 / senders.length);
    senders.forEach((id,i) => {
      const x = 960 + (i-(senders.length-1)/2)*step;
      c.save();
      c.translate(x,y(x));
      c.rotate(i%2 ? .08 : -.085);
      c.scale(step/388,step/388);
      c.translate(-160,0);
      front(c,id);
      c.restore();
      c.fillStyle = '#d79e57';
      c.fillRect(x-8,y(x)-15,16,39);
    });
    if (senders.length === 24) {
      c.translate(960,212);
      for (let i=0;i<5;i++) {
        polygon(c,i%2 ? '#edb855' : '#ffe4a2',0,-98,36,40,-36,40);
        c.rotate(2*Math.PI/5);
      }
    }
  });
  mesh.position.set(2.201,2.52,-2.53);
  return mesh;
}

function append(parent, tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}
function print(el, id) {
  const canvas = append(el,'canvas','house-card-face');
  canvas.width = 640;
  canvas.height = 780;
  const c = canvas.getContext('2d');
  c.scale(2,2);
  withHouseType('"IM Fell English"', sender(id) + local('', '不夜城'), () => {
    if (canvas.isConnected) front(c,id);
  });
  canvas.setAttribute('aria-hidden','true');
}

export function createCards({scene,ui,s,view,audio}) {
  const meshes = [];
  let selected, back, previous, generation = 0;
  function render() {
    const senders = Object.keys(s.places);
    const key = lang() + senders.join('/');
    if (previous !== key) {
      previous = key;
      const revision = ++generation;
      clearDecals(meshes);
      if (!senders.length) meshes.push(cardLine(scene,senders));
      else withHouseType('"IM Fell English"', senders.map(sender).join(' ') + local('', '不夜城'), () => {
        if (revision === generation && ui.isConnected) meshes.push(cardLine(scene,senders));
      });
    }
    if (view.task !== 'cards') { selected = null; back = false; return; }
    if (view.help) return;
    const board = append(ui,'section','house-cards');
    const goal = ui.querySelector('.house-goal');
    const line = append(board,'div','house-card-cord');
    if (!senders.length) {
      append(board,'p','house-card-empty', local('The string is ready. A card will come from each place you step inside this season.',
        '贺卡绳已经系好。这个冬天，每进一处场所，就会收到那里寄来的贺卡。'));
      goal.textContent = local('Visit a place in town','到城里逛逛吧');
      return;
    }
    if (!senders.includes(selected)) selected = senders[0];
    const large = append(board,'button','house-card-large');
    function flip() {
      large.replaceChildren();
      large.setAttribute('aria-label',local('Turn over','翻面') + ' · ' + sender(selected));
      if (back) {
        const page = append(large,'span','house-card-back');
        append(page,'small','',local('Night City','不夜城') + ' · ' + s.places[selected].replace('-',' / '));
        append(page,'span','',local(...greetings[selected]));
        append(page,'em','', '— ' + sender(selected));
      } else print(large,selected);
      for (const btn of line.querySelectorAll('button')) btn.setAttribute('aria-pressed',String(btn.dataset.sender === selected));
      goal.textContent = back ? local('Tap to see the picture','点一下，看贺卡正面') : local('Turn a card over','点一下，翻到背面');
    }
    large.onclick = () => { back = !back; audio.play('paper'); flip(); };
    for (const id of senders) {
      const button = append(line,'button','');
      button.dataset.sender = id;
      button.setAttribute('aria-label',sender(id));
      button.title = sender(id);
      print(button,id);
      button.onclick = () => {
        back = id !== selected || !back;
        selected = id;
        audio.play('paper');
        flip();
      };
    }
    if (senders.length === 24) {
      const star = append(board,'span','house-card-star','★');
      star.setAttribute('aria-label',local('Night City paper star','不夜城纸星'));
    }
    flip();
  }
  return { render, update() {}, dispose() { generation++; clearDecals(meshes); } };
}
