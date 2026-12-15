import { lang } from '../../../../i18n.js';
import { editLetter, reply, sendLetter } from './letter-state.js';
import { icon } from '../interface.js';
import './letter.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
function append(parent, tag, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent, action, text, fn) {
  const b = append(parent, 'button', text);
  b.type = 'button';
  b.dataset.letter = action;
  b.onclick = fn;
  return b;
}

// 同一枚六角雪花先盖在信笺上，回信则压进有凹凸的火漆。
const snowflake = 'M24 4v40M7 14l34 20M7 34l34-20M17 8l7 8 7-8M17 40l7-8 7 8M8 22l9-2-3-8m20 24-3-8 9-2M8 26l9 2-3 8m20-24-3 8 9 2';
function stamp(sheet, wax) {
  if (!wax) {
    sheet.insertAdjacentHTML('afterbegin', '<svg class="house-seal" viewBox="0 0 48 48" aria-hidden="true">' +
      '<path d="' + snowflake + '" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/></svg>');
    return;
  }
  const canvas = append(sheet, 'canvas');
  canvas.className = 'house-seal';
  canvas.width = canvas.height = 96;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = i * Math.PI / 48;
    const r = 21 + Math.sin(a * 7) * .76 + Math.sin(a * 13) * .46;
    ctx.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r);
  }
  ctx.closePath();
  const color = ctx.createRadialGradient(17, 13, 3, 24, 24, 24);
  color.addColorStop(0, '#ba6250');
  color.addColorStop(.74, '#9e3b32');
  color.addColorStop(1, '#6e2a26');
  ctx.fillStyle = color;
  ctx.shadowColor = '#451d17a0';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1.5;
  ctx.fill();
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  ctx.beginPath();
  ctx.arc(24, 24, 17, 0, Math.PI * 2);
  ctx.strokeStyle = '#efb38b73';
  ctx.lineWidth = 1;
  ctx.stroke();
  const relief = new Path2D(snowflake);
  ctx.translate(6, 6);
  ctx.scale(.75, .75);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#642920';
  ctx.lineWidth = 3;
  ctx.stroke(relief);
  ctx.translate(-.45, -.65);
  ctx.strokeStyle = '#ebad85';
  ctx.lineWidth = 1.7;
  ctx.stroke(relief);
}

export function createLetter({ ui, s, view, save, audio, task, date, station, fire, fly, signal }) {
  let folding, burning, held;
  function cancel() {
    held?.classList.remove('burning');
    held = burning = undefined;
  }
  window.addEventListener('blur', cancel, { signal });
  function desk(sheet, goal) {
    const sent = !!s.letter.sentAt;
    goal.textContent = sent ? local('Sent up the chimney','信已经飞走了') :
      local('Write a wish, then fold your letter','写下愿望，折好信纸');
    const heading = append(sheet, 'div');
    heading.className = 'house-address';
    for (const [id, label] of [['uk',local('Dear Father Christmas','亲爱的圣诞老爹')],['us',local('Dear Santa','亲爱的圣诞老人')]]) {
      if (sent && id !== s.letter.hello) continue;
      const b = button(heading, id, label, () => {
        editLetter(s, { hello: id });
        save();
        for (const item of heading.children) item.setAttribute('aria-pressed', item === b);
      });
      b.setAttribute('aria-pressed', id === s.letter.hello);
      b.disabled = sent;
    }
    const fields = {};
    function field(id, label, value, limit) {
      const row = append(sheet, 'label', label), input = append(row, 'input');
      fields[id] = input;
      input.value = value || '';
      input.readOnly = sent;
      input.autocomplete = 'off';
      input.dataset.letter = id;
      input.setAttribute('aria-label', label);
      function change(e) {
        if (e.isComposing || sent) return;
        if ([...input.value].length > limit) input.value = [...input.value].slice(0, limit).join('');
        write();
      }
      input.oninput = input.oncompositionend = change;
    }
    field('year', local('This year I…','今年我……'), s.letter.year, 80);
    for (let i = 0; i < 3; i++) field('wish' + i, i ? '＋ ' + (i + 1) : local('I wish for…','我想要……'), s.letter.wishes[i], 40);
    if (!sent) {
      const chips = append(sheet, 'div');
      chips.className = 'house-phrases';
      for (const text of [local('Christmas snow','一场圣诞雪'),local('a book','一本书'),local('a sled','雪橇'),local('everyone home','全家人都在家')]) {
        button(chips, 'wish', text, () => {
          const blank = [fields.wish0,fields.wish1,fields.wish2].find(f => !f.value.trim());
          if (blank) { blank.value = text; write(); }
        });
      }
    }
    field('others', local('For someone else…','我也替别人许个愿……'), s.letter.others, 160);
    field('sign', local('With love,','署名'), s.letter.sign || (!sent && s.stockings[0]?.name), 32);
    const foot = append(sheet, 'footer', local('Kept only in this browser','只存于这个浏览器'));
    if (sent) {
      button(foot, 'fly', local('Watch it fly','看信飞走'), fly);
      return;
    }
    const fold = button(foot, 'fold', local('Fold twice','折好'), () => {
      write();
      if (fold.disabled) return;
      audio.play('paper');
      sheet.classList.add('folding');
      sheet.inert = true;
      folding = performance.now();
    });
    fold.className = 'house-primary';
    fold.insertAdjacentHTML('beforeend', icon('next'));
    fold.disabled = !s.letter.wishes.some(w => w.trim());
    function write() {
      const wishes = [fields.wish0.value, fields.wish1.value, fields.wish2.value];
      if (!editLetter(s, { year: fields.year.value, wishes, others: fields.others.value, sign: fields.sign.value })) return;
      fold.disabled = !wishes.some(w => w.trim());
      save();
      audio.play('pencil');
    }
  }
  function render() {
    cancel();
    folding = undefined;
    if (view.help || !['letter','burn','sent','reply'].includes(view.task)) return;
    const goal = ui.querySelector('.house-goal');
    if (view.task === 'burn') {
      goal.textContent = local('Hold the letter over the fire for 2 seconds','把信放在火上，按住两秒');
      const b = button(ui, 'burn', '✉', () => {});
      b.setAttribute('aria-label', goal.textContent);
      b.onpointerdown = e => {
        if (e.button || held) return;
        b.setPointerCapture(e.pointerId);
        b.classList.add('burning');
        held = b;
        burning = performance.now();
        audio.play('burn');
      };
      b.onpointerup = () => { update(0, performance.now()); cancel(); };
      b.onpointercancel = b.onlostpointercapture = cancel;
      button(ui, 'edit', local('Back to the desk','回书桌修改'), () => task('letter'));
      return;
    }
    if (view.task === 'sent') {
      goal.textContent = local('Your letter is on its way north','你的信已飞向北方');
      const choice = append(ui, 'div');
      choice.className = 'house-sent';
      button(choice, 'fly', local('Watch it fly','看信飞走'), fly);
      button(choice, 'stay', local('Stay inside','留在屋里'), () => station(2));
      return;
    }
    const sheet = append(ui, 'article');
    sheet.className = 'house-letter';
    stamp(sheet, view.task === 'reply');
    if (view.task === 'letter') return desk(sheet, goal);
    sheet.classList.add('house-reply');
    const lines = reply(s, lang()).trimEnd().split('\n');
    const signature = lines.pop();
    append(sheet, 'p', lines.join('\n').trimEnd());
    append(sheet, 'p', signature).className = 'house-signature';
    button(sheet, 'close', local('Fold away','收好回信'), () => station(2)).className = 'house-link';
  }
  function update(dt, now) {
    if (folding != null && now - folding >= 780) task('burn');
    if (held && now - burning >= 2000) {
      cancel();
      if (!sendLetter(s, date())) return;
      save();
      fire.poke();
      audio.play('poke');
      task('sent');
    }
  }
  return { render, update, dispose: cancel };
}
