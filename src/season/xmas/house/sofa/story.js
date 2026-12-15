import { Group, Vector3 } from 'three';
import { lang } from '../../../../i18n.js';
import { parts } from '../room-parts.js';
import { cafeTable } from '../room-furniture.js';
import { poem } from '../data/poem.js';
import './story.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
function append(parent, tag, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}

// 布面硬壳、书芯、压金边与书签在同一批里绘制。
function clothBook(scene, materials) {
  const book = new Group(), batch = parts(book, materials, { receiveShadow: true }), put = batch.local();
  const [x, y, z, yaw] = cafeTable;
  book.position.set(x - .217 * Math.cos(yaw) + .041 * Math.sin(yaw), y + .523,
    z + .217 * Math.sin(yaw) + .041 * Math.cos(yaw));
  book.rotation.y = yaw + .02;
  const cloth = 0x923236, gold = 0xf1ba62;
  put('book', cloth, 0, 0, 0, .27, .058, .356, 0, 0, 0, 'book');
  put('box', 0xe4d2ac, .009, 0, 0, .255, .04, .348, 0, 0, 0, 'paper');
  for (const sign of [-1,1]) {
    put('box', gold, sign*.106,.03,0,.005,.002,.304);
    put('box', gold, 0,.03,sign*.149,.213,.002,.005);
    put('box', gold,0,.03,.011,.061,.002,.061,0,0,sign*.392);
  }
  put('box', 0x4d6244,.062,0,.198,.032,.006,.075);
  batch.bake();
  scene.add(book);
  return book;
}

export function createStory({ scene, room, ui, view, camera, s, save, audio, task, station, signal, print }) {
  const materials = room.materials;
  const book = clothBook(scene, materials), projected = new Vector3();
  let page = 0, hit, spread;

  function turn(step) {
    if (view.help || !spread?.isConnected || page + step < 0 || page + step >= poem.length) return;
    page += step;
    if (page === poem.length - 1 && !s.storyRead) {
      s.storyRead = true;
      save();
    }
    audio.play('paper');
    render();
  }
  window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'ArrowLeft') turn(-1);
    if (e.key === 'ArrowRight') turn(1);
  }, { signal });

  function render() {
    hit?.remove();
    spread?.remove();
    hit = spread = null;
    book.visible = view.task !== 'story';
    if (view.task !== 'story') {
      page = 0;
      if (book.visible && view.station === 5 && !view.task && !view.help) {
        hit = append(ui,'button');
        hit.className = 'sofa-book';
        hit.setAttribute('aria-label',local('Open the cloth book','翻开布面书'));
        hit.onclick = () => task('story');
      }
      return;
    }
    if (view.help) return;
    const leaf = poem[page];
    spread = append(ui,'article');
    spread.className = 'house-book';
    spread.dataset.page = page + 1;
    const front = append(spread,'section');
    const art = append(front,'canvas');
    art.setAttribute('aria-hidden','true');
    art.width = art.height = 640;
    void print('story',leaf.art,page).then(image => {
      if (!image || !art.isConnected) return;
      art.getContext('2d').drawImage(image,0,0);
      art.dataset.printReady = '';
    });
    const right = append(spread,'section');
    append(right,'small',local('1823   ✦   Selected verse','一八二三年   ✦   节选'));
    append(right,'h2',local('A Visit from St. Nicholas','圣诞前夜'));
    append(right,'p',leaf[lang()]);
    const controls = append(right,'div');
    function button(id, text, action, disabled = false) {
      const el = append(controls,'button',text);
      el.dataset.book = id;
      el.className = 'house-link';
      el.disabled = disabled;
      el.onclick = action;
    }
    button('prev',local('‹ Back','‹ 上页'), () => turn(-1), page === 0);
    append(controls,'span',(page+1) + ' / ' + poem.length);
    if (page < poem.length - 1) button('next',local('Next ›','下页 ›'), () => turn(1));
    else button('close',local('Close','合上书'), () => station(5));
    button('bed',local('Go to bed','去睡觉'), () => task('bed'));
    ui.querySelector('.house-goal').textContent = page === poem.length - 1 ?
      local('Good night, little house','晚安，小屋') : local('Turn the page · ←  →','翻动书页 · ←  →');
  }
  return {
    render,
    update() {
      if (!hit) return;
      projected.copy(book.position).project(camera);
      hit.style.left = (1 + projected.x) * 50 + '%';
      hit.style.top = (1 - projected.y) * 50 + '%';
    },
    dispose() {
      book.removeFromParent();
      for (const mesh of book.children) {
        mesh.geometry.dispose();
        if (!materials.owns(mesh.material)) mesh.material.dispose();
        mesh.dispose?.();
      }
    },
  };
}
