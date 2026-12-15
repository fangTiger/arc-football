import { Vector3 } from 'three';
import { lang } from '../../../../i18n.js';
import { crackerDays, pullCracker } from './cracker-state.js';
import { drawCrown, drawHand, drawWrapper, toyEdition } from './cracker-art.js';
import { edition } from '../print-kit.js';
import { withHouseType } from '../interface.js';
import { crackerModels, tubeSpot } from './cracker-models.js';
import './crackers.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
function append(parent, tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}

function tension(source, meter, audio, snap) {
  source.onpointerdown = e => {
    if (e.button || !e.isPrimary) return;
    source.setPointerCapture(e.pointerId);
    const distance = Math.max(1, Math.min(source.offsetWidth * .215, e.clientX * .84));
    let sound = 0;
    source.onpointermove = p => {
      if (p.pointerId !== e.pointerId) return;
      const progress = Math.max(0, Math.min(1, (e.clientX - p.clientX) / distance));
      source.style.setProperty('--pull', progress);
      meter.value = progress;
      if (progress > sound) { audio.play('paper'); sound = progress + .2; }
      if (progress === 1) {
        source.onpointermove = null;
        snap();
      }
    };
    source.onlostpointercapture = () => {
      source.style.setProperty('--pull', 0);
      source.onpointermove = null;
      meter.value = 0;
    };
  };
  // 键盘激活与拖到头走相同的编号与重复检查。
  source.onclick = e => { if (!e.detail && !e.pointerType) snap(); };
}

export function createCrackers({ scene, room, ui, view, s, save, date, refresh, audio, storage, station, camera, task }) {
  const models = crackerModels(scene, room.cat);
  const point = new Vector3();
  let selected, popped, hit;

  function update() {
    if (!hit) return;
    point.fromArray(tubeSpot).project(camera);
    hit.hidden = Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1;
    hit.style.left = (1 + point.x) * 50 + '%';
    hit.style.top = (1 - point.y) * 50 + '%';
  }

  function reveal(day, panel, goal) {
    goal.textContent = day.mine ? local('You got the long end!', '你拿到了大头！') :
      local('The other hand got the long end. “Here, you have it!”', '对面拿到了大头。“给，你拿吧！”');
    const slip = append(panel, 'article', 'cracker-slip');
    slip.dataset.crackerResult = day.key;
    const toy = append(slip, 'canvas', 'cracker-toy');
    toyEdition(toy,day.index);
    append(slip, 'h3', '', local(day.toy, day.toyZh));
    append(slip, 'p', 'cracker-joke', local(day.en, day.zh));
    const controls = append(slip, 'div', 'cracker-crown');
    const crown = append(controls,'canvas','cracker-paper-crown');
    edition('crown-'+day.index,104,68,c => drawCrown(c,day),crown);
    for (const [place, label] of [['cat', local('Crown the cat','给猫戴上')], ['frame', local('On the frame','放在相框上')]]) {
      const b = append(controls, 'button', '', label);
      b.dataset.cracker = place;
      b.setAttribute('aria-pressed', String(s.crown?.day === day.key && s.crown.place === place));
      b.onclick = () => {
        s.crown = { place, day: day.key };
        audio.play('paper');
        save();
        refresh();
      };
    }
    append(panel, 'button', 'cracker-visit', local('See the mantel →','去壁炉架看看 →')).onclick = () => station(6);
    if (!popped) return;
    popped = false;
    slip.classList.add(day.mine ? 'mine' : 'passed');
    if (!day.mine) {
      const hand = append(slip, 'div', 'cracker-offer-hand');
      hand.setAttribute('aria-hidden', 'true');
      const art = append(hand,'canvas','');
      edition('cracker-offer-hand',410,224,c => drawHand(c,true),art);
    }
    const foil = append(ui, 'div', 'cracker-confetti');
    for (let i = 0; i < 34; i++) {
      const bit = append(foil, 'i', '');
      bit.style.setProperty('--x', (i * 29 % 76 - 38) + 'vw');
      bit.style.setProperty('--y', -(i * 13 % 34 + 6) + 'vh');
      bit.style.background = [day.crown,day.paper,'#fff2b8','#7ec7ae'][i % 4];
      bit.style.animationDelay = (i % 5) * .035 + 's';
    }
  }

  function render() {
    const days = crackerDays(date());
    const available = days.find(d => !s.crackers[d.key]);
    models.sync(s, days.length > 0, available);
    if (view.task !== 'crackers') {
      selected = undefined;
      popped = false;
    }
    hit = null;
    if (!days.length || view.help) return;
    if (!view.task && available && [0,5].includes(view.station)) {
      hit = append(ui, 'button', 'cracker-hit');
      hit.dataset.cracker = 'table';
      hit.setAttribute('aria-label', local('Pull a cracker','拉一只圣诞拉炮'));
      hit.onclick = () => { selected = available.key; task('crackers'); };
      update();
    }
    if (view.task !== 'crackers') return;
    room.station(7);
    const goal = ui.querySelector('.house-goal'), panel = append(ui, 'section', 'cracker-table');
    const day = days.find(d => d.key === selected) ?? available ?? days[0];
    const calendar = append(panel, 'div', 'cracker-calendar');
    for (const item of days) {
      const label = local('No. ', '第 ') + (item.index + 1) + local('', ' 只');
      const button = append(calendar, 'button', '', (s.crackers[item.key] ? '✓ ' : '') + label);
      button.dataset.crackerDay = item.key;
      button.setAttribute('aria-pressed', String(item.key === day.key));
      button.onclick = () => { selected = item.key; refresh(); };
    }
    if (s.crackers[day.key]) return reveal(day, panel, goal);
    goal.textContent = local('Pull the cracker together','和对面一起拉响这只拉炮');
    const source = append(panel, 'button', 'cracker-pull');
    source.dataset.cracker = 'pull';
    source.setAttribute('aria-label', local('Hold the left end and pull all the way left','按住拉炮左端，向左拉到底'));
    const wrap = append(source,'canvas','cracker-paper');
    const sleeve = append(source,'canvas','cracker-sleeve');
    edition('cracker-sleeve',1280,370,c => drawHand(c),sleeve);
    withHouseType('"IM Fell English"',day.key,() => {
      if (!wrap.isConnected) return;
      edition('cracker-'+day.key,1280,370,c => drawWrapper(c,day),wrap);
      wrap.dataset.printReady = '';
    });
    const meter = append(panel, 'progress', 'cracker-tension');
    meter.max = 1;
    meter.value = 0;
    meter.setAttribute('aria-label', local('Tension','拉力'));
    tension(source, meter, audio, () => {
      // 另一标签页可能已经拉过同一只。
      const stamp = storage.get(date()).house?.crackers?.[day.key];
      selected = day.key;
      if (stamp) { s.crackers[day.key] = stamp; return refresh(); }
      if (!pullCracker(s, date(), day.key)) return;
      audio.play('cracker');
      room.cat.startle();
      popped = true;
      save();
      refresh();
    });
  }
  return { render, update, dispose: models.dispose };
}
