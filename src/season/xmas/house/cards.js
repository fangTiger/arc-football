import { lang, t } from '../../../i18n.js';
import { clearDecals, decal } from './craft/art.js';
import { greetings } from './cards-data.js';
import { cardTitle, postalMark } from './card-art.js';
import { edition, sheet } from './print-kit.js';
import { withHouseType } from './interface.js';
import './cards.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const sender = id => id === 'bazaar' ? local('Christmas Market','圣诞市集') : t('cityPlace_' + id);
function cardLine(scene, senders, previews) {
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
      if (previews[i]) c.drawImage(previews[i],0,0,320,390);
      c.restore();
      c.fillStyle = '#d79e57';
      c.fillRect(x-8,y(x)-15,16,39);
    });
    if (senders.length === 24) {
      c.translate(960,212);
      for (let i=0;i<5;i++) {
        c.fillStyle = i%2 ? '#c8913f' : '#efe6d2';
        c.fill(new Path2D('M0 -98L36 40H-36Z'));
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
export function createCards({scene,ui,s,view,audio,print}) {
  function renderFront(id,scale) {
    const title = sender(id), city = local('N I G H T   C I T Y','不 夜 城');
    return new Promise(resolve => withHouseType('"IM Fell English"',title+city,() => {
      void print('card',id,0,scale).then(image => {
        if (!image) return resolve(null);
        const art = sheet(image.width,image.height), c = art.getContext('2d');
        c.drawImage(image,0,0);
        cardTitle(c,id,title,city,scale);
        resolve(art);
      });
    }));
  }

  function mountFront(el,id,scale) {
    const canvas = append(el,'canvas','house-card-face');
    canvas.width = 320*scale;
    canvas.height = 390*scale;
    canvas.setAttribute('aria-hidden','true');
    void renderFront(id,scale).then(image => {
      if (!image || !canvas.isConnected) return;
      canvas.getContext('2d').drawImage(image,0,0);
      canvas.dataset.printReady = '';
    });
  }
  const meshes = [];
  let selected, back, previous, generation = 0;
  function render() {
    const senders = Object.keys(s.places);
    const key = lang() + senders.join('/');
    if (previous !== key) {
      previous = key;
      const revision = ++generation;
      clearDecals(meshes);
      if (!senders.length) meshes.push(cardLine(scene,senders,[]));
      else void Promise.all(senders.map(id => renderFront(id,1))).then(images => {
        if (revision === generation && ui.isConnected) meshes.push(cardLine(scene,senders,images));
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
        const city = local('Night City','不夜城'), date = s.places[selected].replace('-',' / ');
        const stamp = append(page,'canvas','house-postmark');
        stamp.width = 296;
        stamp.height = 152;
        stamp.setAttribute('role','img');
        stamp.setAttribute('aria-label',city + ' · ' + date);
        withHouseType('"IM Fell English"',city,() => {
          if (stamp.isConnected) edition('postmark-'+city+'-'+date,296,152,c => postalMark(c,city,date),stamp);
        });
        append(page,'span','',local(...greetings[selected]));
        append(page,'em','', '— ' + sender(selected));
      } else mountFront(large,selected,2);
      for (const btn of line.querySelectorAll('button')) btn.setAttribute('aria-pressed',String(btn.dataset.sender === selected));
      goal.textContent = back ? local('Tap to see the picture','点一下，看贺卡正面') : local('Turn a card over','点一下，翻到背面');
    }
    large.onclick = () => { back = !back; audio.play('paper'); flip(); };
    for (const id of senders) {
      const button = append(line,'button','');
      button.dataset.sender = id;
      button.setAttribute('aria-label',sender(id));
      button.title = sender(id);
      mountFront(button,id,1);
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
