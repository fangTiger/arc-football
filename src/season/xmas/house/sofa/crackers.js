import { Vector3 } from 'three';
import { lang } from '../../../../i18n.js';
import { crackerDays, pullCracker } from './cracker-state.js';
import { drawToy } from './cracker-art.js';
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

// 图形只使用本模块的路径、日期序号与固定色板，不接收用户文本。
function illustration(parent, svg) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  parent.append(document.importNode(doc.documentElement, true));
}

// 纸筒的刻花与纸冠取自同一天。右边是递来的毛衣袖口，拉开后大头留在日期指定的一端。
function wrapper(day) {
  const step = 22 + day.index % 4 * 5;
  const shapes = ['M0 8L6 0L12 8L6 16Z','M0 6H4V0H8V6H12V10H8V16H4V10H0Z','M0 15L6 0L12 15Z'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 185" aria-hidden="true">
    <defs>
      <pattern id="house-foil" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
        <rect width="100%" height="100%" fill="${day.paper}"/><path d="${shapes[day.index%3]}" fill="${day.crown}"/>
      </pattern>
      <pattern id="house-wool" width="16" height="22" patternUnits="userSpaceOnUse">
        <rect width="16" height="22" fill="#284e48"/><path d="M0 0L8 10L16 0M0 9L8 19L16 9" fill="none" stroke="#86a587" stroke-width="3"/>
      </pattern>
      <linearGradient id="house-crease" x2="0" y2="1">
        <stop stop-color="#fff6b2" stop-opacity=".1"/><stop offset=".2" stop-color="#ffffe4" stop-opacity=".46"/>
        <stop offset=".47" stop-color="#ffffe4" stop-opacity="0"/><stop offset="1" stop-color="#2b1010" stop-opacity=".72"/>
      </linearGradient>
    </defs>
    <g class="cracker-sleeve">
      <path fill="#d69268" d="M516 120L461 141L426 123L411 77L447 47L508 53L544 82Z"/>
      <path fill="url(#house-wool)" d="M509 40H650V164L504 138Z"/>
      <path fill="#a43d36" d="M486 41L520 37L530 145L496 141Z"/>
      <path stroke="#ffd292" stroke-width="5" d="M493 41L503 140M511 38L520 143"/>
    </g>
    <g class="cracker-paper">
      <path fill="url(#house-foil)" d="M46 47L139 77L164 46H383L416 76L474 48V140L415 107L383 141H164L138 108L46 141Z"/>
      <path fill="#f1bc58" d="M126 70H145V114H126ZM406 69H425V114H406ZM164 46H187V141H164ZM360 46H383V141H360Z"/>
      <path fill="#fff0ba" d="M192 46H197V141H192ZM350 46H355V141H350Z"/>
      <path fill="url(#house-crease)" d="M46 47L139 77L164 46H383L416 76L474 48V140L415 107L383 141H164L138 108L46 141Z"/>
      <path fill="#ffe1a0" stroke="#b5793d" stroke-width="4" d="M274 50L325 93L274 136L222 93Z"/>
      <text x="274" y="105" font-family="Georgia,serif" font-size="35" text-anchor="middle" fill="#70311f">${Number(day.key.slice(3))}</text>
    </g>
    <g class="cracker-sleeve">
      <path fill="#efb183" d="M501 69L473 52L446 51L430 66L446 78L463 72L477 87L470 102L447 101L439 119L449 137L475 141L498 119Z"/>
      <path fill="#c07a56" d="M444 113L475 115L487 106L476 120ZM449 127L475 130L486 121L477 135Z"/>
    </g>
  </svg>`;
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
  // 键盘激活与拖到头走相同的日期、重复检查。
  source.onclick = e => { if (!e.detail && !e.pointerType) snap(); };
}

export function createCrackers({ scene, room, ui, view, s, save, date, refresh, audio, storage, station, camera, task }) {
  const models = crackerModels(scene, room.cat);
  const point = new Vector3();
  let selected, today, popped, hit;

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
    toy.width = toy.height = 200;
    const c = toy.getContext('2d');
    c.scale(2, 2);
    drawToy(c, day.index);
    append(slip, 'h3', '', local(day.toy, day.toyZh));
    append(slip, 'p', 'cracker-joke', local(day.en, day.zh));
    const controls = append(slip, 'div', 'cracker-crown');
    append(controls, 'i', '').style.backgroundColor = day.crown;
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
      illustration(hand, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 205 112">
        <path fill="#d5855d" d="M32 29L91 21L115 40L120 89L41 102L26 80Z"/>
        <path fill="#efb183" d="M7 21L57 21L87 35L99 65L72 84L54 52L14 54L1 44Z"/>
        <path fill="#284e48" d="M87 10L205 1V111L89 92Z"/>
        <path fill="#a43d36" d="M77 11L116 8L123 99L82 94Z"/>
        <path fill="none" stroke="#ffd292" stroke-width="5" d="M83 12L89 94M107 10L114 96"/>
        <path fill="none" stroke="#86a587" stroke-width="7" d="M132 19L146 33L161 18L175 34L191 18M133 65L148 79L162 64L176 79L191 63"/>
      </svg>`);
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
    const days = crackerDays(date()), last = days.at(-1);
    const active = view.morning || !!(s.takenDownAt && last);
    const available = days.findLast(d => !s.crackers[d.key]);
    models.sync(s, active, available);
    if (view.task !== 'crackers' || today !== last?.key) {
      selected = today = last?.key;
      popped = false;
    }
    hit = null;
    if (!active || !last || view.help) return;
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
    const day = days.find(d => d.key === selected) ?? last;
    const calendar = append(panel, 'div', 'cracker-calendar');
    for (const item of days) {
      const dateLabel = (lang() === 'zh' ? (item.index < 7 ? '12月' : '1月') : (item.index < 7 ? 'Dec ' : 'Jan ')) + Number(item.key.slice(3));
      const button = append(calendar, 'button', '', (s.crackers[item.key] ? '✓ ' : '') + dateLabel);
      button.dataset.crackerDay = item.key;
      button.setAttribute('aria-pressed', String(item.key === day.key));
      button.onclick = () => { selected = item.key; refresh(); };
    }
    if (s.crackers[day.key]) return reveal(day, panel, goal);
    goal.textContent = local('Pull today’s cracker together','和对面一起拉响今天的拉炮');
    const source = append(panel, 'button', 'cracker-pull');
    source.dataset.cracker = 'pull';
    source.setAttribute('aria-label', local('Hold the left end and pull all the way left','按住拉炮左端，向左拉到底'));
    illustration(source, wrapper(day));
    const meter = append(panel, 'progress', 'cracker-tension');
    meter.max = 1;
    meter.value = 0;
    meter.setAttribute('aria-label', local('Tension','拉力'));
    tension(source, meter, audio, () => {
      // 另一标签页可能已经拉过同一只。
      const stamp = storage.get(date()).house?.crackers?.[day.key];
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
