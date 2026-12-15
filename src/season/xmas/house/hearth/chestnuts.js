import { lang } from '../../../../i18n.js';
import { burntAt, goldenAt, maxHeat, practiceBatch, recordBatch, roastResults, scoreCut, tossAt } from './chestnuts-state.js';
import { drawChestnut, roastInkHeat } from './chestnut-art.js';
import './chestnuts.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const grades = { burst: ['Burst','爆了'], raw: ['Raw','还生'], golden: ['Golden','金黄'], burnt: ['Burnt','焦了'] };

function add(parent, tag, cls, text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}

export function createChestnuts({ ui, s, view, save, audio, signal }) {
  let batch, root, pan, goal, pointer, nuts, prior, last, drag;
  const active = () => root?.isConnected && !view.help && view.task === 'chestnuts';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cue = () => tossAt(batch.seconds) & ~batch.tosses;

  function message() {
    const { phase, cuts, seconds, results } = batch;
    const marked = cuts.filter(c => c === 3).length;
    if (phase === 'cut') return marked < 6 ?
      local('Score an X on each chestnut','给每颗栗子划个十字') + ' · ' + marked + '/6' :
      local('Slide the pan up onto the fire','把锅向上拖到火上');
    if (phase === 'result') {
      if (results.includes('burst')) return local('Pop! Cut an X in every shell next time.','砰！下次记得给每颗栗子都划十字。');
      if (results.every(r => r === 'golden')) return local('Six golden chestnuts. Ready to open a stall!','六颗全是金黄，可以开摊了！');
      if (results.includes('raw')) return local('A little longer over the coals next time.','下一锅再多烤一会儿。');
      return local('A little too hot. Toss when you hear the hiss.','有点焦，下次听见嘶嘶声就颠锅。');
    }
    if (seconds >= burntAt) return local('Too hot! Pull down to take the pan off','火太旺了，向下拖动出锅！');
    if (seconds >= goldenAt) return local('The shells are open! Pull the pan down','壳翘开了，向下拖动出锅！');
    if (cue()) return local('Sizzling! Tap the pan or press Space','嘶嘶响了，点锅或按空格颠一下！');
    return local('Listen for the sizzle','听，等栗子嘶嘶响');
  }

  function paint() {
    const { cuts, seconds, phase, results, practice } = batch;
    const done = phase === 'result';
    const hot = phase === 'roast';
    root.dataset.phase = phase;
    root.classList.toggle('sizzling', hot && !!cue());
    root.classList.toggle('ready', hot && seconds >= goldenAt && seconds < burntAt);
    for (const [i, nut] of nuts.entries()) {
      const grade = results?.[i];
      nut.dataset.cut = cuts[i];
      nut.dataset.grade = grade || (seconds >= 4 && cuts[i] !== 3 ? 'burst' : '');
      const heat = roastInkHeat(seconds);
      const illustration = [cuts[i],heat,nut.dataset.grade,practice && phase === 'cut'].join('/');
      if (nut.dataset.illustration !== illustration) {
        nut.dataset.illustration = illustration;
        const image = nut.firstElementChild;
        const draw = c => drawChestnut(c,i,cuts[i],heat,nut.dataset.grade,practice && phase === 'cut');
        const start = performance.now();
        draw(image.getContext('2d'));
        if (i === 0) globalThis.__debug?.housePrintSample?.('chestnut-'+illustration,performance.now()-start,'main',image,draw);
      }
      nut.setAttribute('aria-label', local('Chestnut ','栗子 ') + (i + 1) + (cuts[i] === 3 ? ' ✓' : '') + (grade ? ' · ' + local(...grades[grade]) : ''));
    }
    if (done) {
      const tally = results.filter(r => r === 'golden').length + '/6 ' + local('golden','金黄');
      root.querySelector('.roast-ribbon').textContent = tally + ' · ' + (practice ?
        local('Practice only','练习不计分') : local('Best ','最好成绩 ') + s.chestnuts.bestGolden + '/6');
    }
    const label = root.querySelector('[data-roast=handle]');
    label.textContent = hot ? local('↓ Take off','↓ 出锅') : local('↑ Onto the fire','↑ 上火');
    label.disabled = done;
    const text = message();
    if (goal.textContent !== text) goal.textContent = text;
  }

  function toss() {
    const time = cue();
    if (batch.phase !== 'roast' || !time) return;
    batch.tosses |= time;
    audio.play('metal');
    if (!reduced.matches) pan.animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(-11%) rotate(-5deg)' },
      { transform: 'translateY(0)' },
    ], { duration: 350, easing: 'cubic-bezier(.2,.7,.2,1)' });
    paint();
  }

  function land() {
    if (batch.phase !== 'roast') return;
    batch.phase = 'result';
    batch.results = roastResults(batch.cuts, batch.seconds, batch.tosses);
    s.chestnuts = recordBatch(s.chestnuts, batch.results);
    save();
    audio.play('metal');
    paint();
  }

  function movePan() {
    if (batch.phase === 'cut') {
      batch.phase = 'roast';
      last = performance.now();
      audio.play('metal');
      paint();
    } else land();
  }

  function wirePan() {
    pan.addEventListener('pointerdown', e => {
      if (e.button || drag || batch.phase === 'result') return;
      const nut = e.target.closest('[data-nut]');
      if (batch.phase === 'cut' && nut) {
        drag = { i: +nut.dataset.nut, rect: nut.getBoundingClientRect() };
      } else drag = {};
      Object.assign(drag, { x: e.clientX, y: e.clientY, id: e.pointerId });
      pan.setPointerCapture(e.pointerId);
    });
    pan.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId || drag.rect) return;
      const delta = e.clientY - drag.y;
      pan.style.translate = '0 ' + Math.max(-70, Math.min(70, delta)) + 'px';
    });
    pan.addEventListener('lostpointercapture', () => { drag = null; pan.style.translate = ''; });
    pan.addEventListener('pointerup', e => {
      if (drag?.id !== e.pointerId) return;
      const { x, y, i, rect } = drag;
      drag = null;
      pan.style.translate = '';
      if (rect) {
        const before = batch.cuts[i];
        batch.cuts[i] = scoreCut(before, (x - rect.x) / rect.width, (y - rect.y) / rect.height,
          (e.clientX - rect.x) / rect.width, (e.clientY - rect.y) / rect.height);
        if (before !== batch.cuts[i]) { audio.play('pencil'); paint(); }
      } else if (batch.phase === 'cut' ? y - e.clientY >= 35 : e.clientY - y >= 35) movePan();
      else if (Math.hypot(e.clientX - x, e.clientY - y) < 10) toss();
    });
  }
  window.addEventListener('keydown', e => {
    if (!active() || e.code !== 'Space' || batch.phase !== 'roast') return;
    e.preventDefault();
    if (!e.repeat) toss();
  }, { signal });

  function render() {
    root?.remove();
    root = drag = null;
    if (view.task !== 'chestnuts') { batch = null; return; }
    if (view.help) return;
    batch ??= { phase: 'cut', cuts: Array(6).fill(0), practice: practiceBatch(s.chestnuts), seconds: 0, tosses: 0 };
    prior = -1;
    last = performance.now();
    goal = ui.querySelector('.house-goal');
    root = add(ui, 'section', 'house-roast');
    root.classList.toggle('practice', batch.practice);
    root.classList.add('holly');
    add(root, 'div', 'roast-ribbon house-exhibit', batch.practice ? local('Practice pan','练习锅') :
      local('Personal best ','个人最好成绩 ') + s.chestnuts.bestGolden + '/6');
    pan = add(root, 'div', 'roast-pan');
    const handle = add(pan, 'button', 'roast-handle');
    handle.dataset.roast = 'handle';
    handle.onclick = e => { if (e.detail === 0) movePan(); };
    const bowl = add(pan, 'div', 'roast-bowl');
    nuts = batch.cuts.map((_, i) => {
      const nut = add(bowl, 'button', 'roast-nut');
      nut.dataset.nut = i;
      nut.onclick = e => {
        if (e.detail) return;
        if (batch.phase === 'cut') {
          batch.cuts[i] = batch.cuts[i] ? 3 : 1;
          audio.play('pencil');
          paint();
        } else toss();
      };
      const drawn = add(nut,'canvas','roast-kernel');
      drawn.width = drawn.height = 128;
      return nut;
    });
    for (let i = 0; i < 3; i++) add(bowl, 'i', 'roast-steam').style.setProperty('--n', i);
    wirePan();
    const scale = add(pan, 'div', 'roast-scale');
    for (const key of ['burnt','golden','raw']) {
      const mark = add(scale,'canvas',key);
      mark.width = mark.height = 128;
      drawChestnut(mark.getContext('2d'),3,key === 'raw' ? 0 : 3,key === 'raw' ? 0 : key === 'golden' ? 5 : 9,key);
      mark.title = local(...grades[key]);
    }
    scale.style.setProperty('--gold', (goldenAt / maxHeat * 100) + '%');
    scale.style.setProperty('--burnt', (burntAt / maxHeat * 100) + '%');
    pointer = add(scale,'i','');
    const again = add(root, 'button', 'roast-again house-primary', local('Roast another batch','再烤一锅'));
    again.dataset.roast = 'again';
    again.onclick = () => { batch = null; render(); };
    paint();
  }

  function update(dt, now) {
    if (!active() || batch.phase !== 'roast') return;
    const seconds = batch.seconds;
    batch.seconds += Math.max(0, now - last) / 1000;
    last = now;
    if (batch.seconds >= maxHeat) return land();
    if (Math.floor(batch.seconds * 8) === prior) return;
    prior = Math.floor(batch.seconds * 8);
    pointer.style.left = (batch.seconds / maxHeat * 100) + '%';
    if (seconds < 4 && batch.seconds >= 4 && batch.cuts.some(c => c !== 3)) audio.play('burst');
    if (cue() && tossAt(seconds) !== cue()) audio.play('sizzle');
    paint();
  }
  return { render, update, dispose() { root?.remove(); } };
}
