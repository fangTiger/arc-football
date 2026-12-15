import * as THREE from 'three';
import { episodeBySlug } from '../../cinema/catalog.js';
import { recordSeasonVisit } from './house/cards-state.js';
import { lang } from '../../i18n.js';
import { adventSundays, localDay, seasonWindow } from '../calendar.js';
import { DISTRICTS } from '../../world/catalog.js';
import { starGeometry } from './star-geometry.js';
import { name } from '../../world/readouts.js';
import { ADVENT, SAFETY_DOORS } from './advent-content.js';
import { createTwelveCalendar } from './twelve-calendar.js';
import { createStockings } from './stocking.js';
import { daysMoment } from './days-rules.js';
import { doorStatus } from './clock-rules.js';

const copy = (zh, en) => lang() === 'zh' ? zh : en;
const districts = ['finance', 'harbor', 'market', 'civic'];
const text = (tag, value, className) => {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  if (className) el.className = className;
  return el;
};

export function createAdvent({ hud, world, scene, storage, metric, net, tree, focusSeasonPoint }) {
  const dialog = text('dialog', null, 'xmas-advent');
  const title = text('h2');
  title.id = 'xmas-advent-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = text('button', null, 'xmas-close'), grid = text('div', null, 'xmas-door-grid');
  const detail = text('section', null, 'xmas-door-detail');
  const candles = text('ol', null, 'xmas-advent-candles');
  const facts = text('p');
  const source = text('p', '', 'xmas-advent-source');
  const heading = text('h3'), lesson = text('a'), visit = text('button');
  detail.append(heading, facts, source, lesson, visit);
  dialog.append(title, close, candles, grid, detail);
  document.body.append(dialog);
  const twelve = createTwelveCalendar({ hud, tree, focusSeasonPoint, storage, dialog, metric });

  const panel = text('section', null, 'xmas-clock-panel');
  const open = text('button', null, 'xmas-advent-open'), ringing = text('p', null, 'xmas-ringing');
  const plaques = text('div', null, 'xmas-plaques');
  const openTwelve = text('button', null, 'xmas-twelve-open');
  const shows = ['christmas', 'new-year'].map(kind => {
    const button = text('button', null, 'xmas-replay-open');
    button.type = 'button';
    button.dataset.replay = kind;
    return button;
  });
  panel.append(open, openTwelve, ...shows, ringing, plaques);
  const stockings = createStockings(panel, net.key);
  const detachPanel = hud.attachClockSeason(panel);
  // 钟楼没有独立室内，打开节日日历即为进场。
  let twelveMode = false;
  function openCalendar(showTwelve) {
    twelveMode = showTwelve;
    paint();
    dialog.showModal();
    recordSeasonVisit('clock');
  }
  open.onclick = () => openCalendar(false);
  openTwelve.onclick = () => openCalendar(true);
  close.onclick = () => dialog.close();
  dialog.addEventListener('keydown', event => event.stopPropagation());
  const days = ADVENT.map((_, i) => {
    const day = i + 1, door = text('button', day, 'xmas-door');
    door.dataset.door = day;
    door.onclick = () => {
      if (!storage.openDoor(date, day)) return;
      selected = day;
      paint();
      hud.focusSeasonPlace(ADVENT[day - 1][0]);
      detail.scrollIntoView({ block: 'nearest' });
    };
    grid.append(door);
    return door;
  });
  const rows = districts.map(() => {
    const li = text('li');
    candles.append(li);
    return li;
  });
  visit.onclick = () => {
    dialog.close();
    hud.focusSeasonPlace(ADVENT[selected - 1][0]);
  };

  const clock = world.places.clock;
  const group = new THREE.Group();
  clock.group.add(group);
  const resources = new Set();
  const own = resource => (resources.add(resource), resource);
  const material = (color, unlit = false) => own(unlit ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshStandardMaterial({ color, roughness: .78 }));
  function mesh(geometry, surface, x, y, z) {
    const object = new THREE.Mesh(geometry, surface);
    object.position.set(x, y, z);
    group.add(object);
    return object;
  }
  const green = material('#184b36'), fir = material('#27714d');
  const wood = material('#754930'), closedWood = material('#412e29'), openWood = material('#321b20');
  const gold = material('#ffd483', true), wax = material('#fff0d1');
  const crown = clock.hub.y + 17;
  const wreath = mesh(own(new THREE.TorusGeometry(13.4, 2.1, 7, 40)), green, 0, crown, 0);
  wreath.rotation.x = Math.PI / 2;
  const branch = own(new THREE.ConeGeometry(1.35, 4.8, 5));
  for (let i = 0; i < 28; i++) {
    const a = i * Math.PI / 14;
    mesh(branch, i % 2 ? fir : green, 13.4 * Math.cos(a), crown + .9, 13.4 * Math.sin(a))
      .rotation.set(Math.cos(a) * .9, a, Math.sin(a) * .9);
  }
  const holder = own(new THREE.CylinderGeometry(1.45, 1.8, 1.1, 10));
  const candle = own(new THREE.CylinderGeometry(.82, .9, 3.9, 10));
  const flame = own(new THREE.SphereGeometry(.86, 8, 6));
  const flames = districts.map((id, i) => {
    const color = DISTRICTS[id].color;
    const a = (.5 + i) * Math.PI / 2, x = 11 * Math.cos(a), z = 11 * Math.sin(a);
    mesh(holder, material(color), x, crown + 1.8, z);
    mesh(candle, wax, x, crown + 4.2, z);
    return mesh(flame, gold, x, crown + 7, z);
  });

  const panelGeo = own(new THREE.BoxGeometry(1.64, 2.35, .38));
  const knobGeo = own(new THREE.SphereGeometry(.17, 6, 4));
  const doors = days.map((_, i) => {
    const side = i < 12 ? 1 : -1, n = i % 12;
    const z = side * 6.75, x = (n % 4 - 1.5) * 2.15, y = 11 + Math.floor(n / 4) * 3;
    const frame = mesh(panelGeo, closedWood, x, y, z);
    const door = mesh(panelGeo, wood, x, y, z + .25 * side);
    const knob = mesh(knobGeo, gold, x + .51, y, z + .52 * side);
    return { frame, door, knob, side };
  });

  const starMaterial = own(new THREE.MeshBasicMaterial({ color: '#ffe2a3', side: THREE.DoubleSide, toneMapped: false }));
  const star = new THREE.Mesh(own(starGeometry(5)), starMaterial);
  scene.add(star);
  star.visible = false;

  let date = new Date(), dayKey, selected, opened, ring, nextMetric = 0, detachStar;
  let sundays = adventSundays(seasonWindow(date).year);
  function paintMetric() {
    if (selected) source.textContent = metric(ADVENT[selected - 1][0], selected) || '—';
  }
  function paint() {
    open.textContent = copy('降临节日历', 'Advent calendar');
    openTwelve.textContent = copy('十二日圣诞', 'Twelve Days of Christmas');
    title.textContent = twelveMode ? openTwelve.textContent : open.textContent;
    shows[0].textContent = copy('现在看平安夜演出', 'Watch Silent Night now');
    shows[1].textContent = copy('现在看跨年演出', 'Watch New Year now');
    candles.hidden = grid.hidden = twelveMode;
    twelve.update(date, twelveMode);
    close.textContent = copy('关闭', 'Close');
    visit.textContent = copy('去场所看看', 'Visit this place');
    close.type = open.type = openTwelve.type = visit.type = 'button';
    paintRing();
    rows.forEach((row, i) => {
      const id = districts[i], { color } = DISTRICTS[id];
      const lit = date >= sundays[i];
      row.dataset.lit = String(lit);
      row.style.setProperty('--district-color', color);
      row.textContent = name(id);
      row.title = copy(lit ? '已点亮' : '点灯日', lit ? 'Lit' : 'Lights on') + ' · ' +
        sundays[i].toLocaleDateString(lang(), { month: 'short', day: 'numeric' });
    });
    opened = new Set(storage.doors(date));
    days.forEach((button, i) => {
      const day = i + 1, state = doorStatus(day, date);
      button.disabled = state === 'locked';
      button.dataset.state = state;
      button.dataset.open = String(opened.has(day));
      button.setAttribute('aria-pressed', String(day === selected));
      button.setAttribute('aria-label', copy(`12 月 ${day} 日`, `December ${day}`) + ' · ' +
        (button.disabled ? copy('未开放', 'Locked') : state === 'today' ? copy('今日之门', 'Today’s door')
          : opened.has(day) ? copy('已打开', 'Opened') : copy('可打开', 'Available')));
      const { door, frame, knob, side } = doors[i];
      door.rotation.y = opened.has(day) ? side * -.65 : 0;
      door.material = state === 'locked' ? closedWood : wood;
      frame.material = opened.has(day) ? openWood : closedWood;
      knob.visible = !opened.has(day);
    });
    detail.hidden = twelveMode || !selected;
    if (!selected) return;
    const [place, slug, zh, en] = ADVENT[selected - 1];
    heading.textContent = name(place) + (SAFETY_DOORS.has(selected) ? copy(' · 节日防骗', ' · Stay safe') : '');
    facts.textContent = copy(zh, en);
    paintMetric();
    const params = new URLSearchParams(location.search);
    params.set('place', 'cinema');
    params.set('ep', slug);
    params.delete('focus');
    lesson.href = '?' + params;
    lesson.textContent = copy('放映厅', 'Screening Room') + ' · ' + episodeBySlug(slug).title[lang()];
  }

  function paintRing() {
    ringing.hidden = !ring;
    if (ring) ringing.textContent = copy('为区块鸣钟', 'Rung for block') + ' #' + ring.height.toLocaleString(lang()) +
      ' · ' + ring.hash.slice(0, 10) + '…';
    ringing.title = ring?.hash ?? '';
  }

  function placeStar(day) {
    detachStar?.();
    detachStar = undefined;
    star.visible = Boolean(day);
    if (!day) return;
    const [id, , zh, en] = ADVENT[day - 1], place = world.places[id];
    const point = id === 'bridge' ? world.bridgeTops[0]?.clone()
      : place?.world(place.anchor ?? place.hub) ?? place?.group.position.clone();
    if (!point) { star.visible = false; return; }
    star.position.copy(point);
    star.position.y += 3;
    const starLabel = text('button', '', 'city-pin xmas-star-label');
    const card = text('p', null, 'city-glass xmas-star-tip');
    const localize = () => {
      starLabel.textContent = copy('✦ 今日之门', '✦ Today’s door');
      starLabel.title = card.textContent = copy(zh, en);
    };
    detachStar = hud.attachSeasonLabel({ id: 'advent-star', focusPlace: id, el: starLabel, point, card, onLocalize: localize });
    starLabel.onclick = () => hud.focusSeasonPlace(id);
  }

  return {
    plaques,
    onReplay(play) {
      shows.forEach(button => {
        button.onclick = () => { recordSeasonVisit('clock'); play(button.dataset.replay); };
      });
    },
    ring(value) { ring = value; paintRing(); },
    localize: paint,
    update(now, nextDate, seconds, camera) {
      date = nextDate;
      const key = localDay(date);
      if (key !== dayKey) {
        dayKey = key;
        sundays = adventSundays(seasonWindow(date).year);
        if (selected && doorStatus(selected, date) === 'locked') selected = undefined;
        paint();
        placeStar(date.getMonth() === 11 && date.getDate() <= 24 ? date.getDate() : 0);
      }
      if (now >= nextMetric) {
        nextMetric = now + 500;
        stockings.update(daysMoment(date), now);
        if (dialog.open) paintMetric();
      }
      flames.forEach((object, i) => {
        object.visible = date >= sundays[i];
        const interval = Math.max(.3, seconds || .55);
        object.scale.set(.7, (.92 + .15 * Math.sin(now / (interval * 160) + i)) * Math.min(1.35, .8 / interval), .7);
      });
      if (star.visible) star.quaternion.copy(camera.quaternion);
    },
    dispose() {
      stockings.dispose();
      detachPanel();
      detachStar?.();
      dialog.remove();
      group.removeFromParent();
      star.removeFromParent();
      for (const resource of resources) resource.dispose();
    },
  };
}
