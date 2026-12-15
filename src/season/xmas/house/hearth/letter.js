import { lang } from '../../../../i18n.js';
import { editLetter, reply, sendLetter } from './letter-state.js';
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
    const fold = button(foot, 'fold', local('Fold twice →','折好 →'), () => {
      write();
      if (fold.disabled) return;
      audio.play('paper');
      sheet.classList.add('folding');
      sheet.inert = true;
      folding = performance.now();
    });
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
    if (view.task === 'letter') return desk(sheet, goal);
    sheet.classList.add('house-reply');
    append(sheet, 'p', reply(s, lang()));
    button(sheet, 'close', local('Fold away','收好回信'), () => station(2));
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
