import { pixelHash, sheet } from './print-kit.js';
import { makePrintQueue } from './print-queue.js';
import './house-fonts.css';
import './house.css';
import { syncRadioButton, warmHouseFonts } from './interface.js';
import { drawHeirloom } from './tree/ornaments.js';
import { PerspectiveCamera, Scene, Vector3, WebGLRenderTarget } from 'three';
import { soundControls } from '../../../ui/sound.js';
import { bus } from '../../../bus.js';
import { lang, setLang } from '../../../i18n.js';
import { getSeasonState } from '../../state.js';
import { localDay, seasonWindow } from '../../calendar.js';
import { createRoom } from './scene.js';
import { installHousePost } from './post-focus.js';
import { createHouseAudio } from './audio.js';
import { createRadioControl } from './radio.js';
import { createFire } from './hearth/fireside.js';
import { createFir, sampleHeight } from './tree/fir.js';
import { takeReturn } from './entry.js';
import { readHouse, saveHouse } from './save.js';
import { eveStations } from './eve-guide.js';
import { createLetter } from './hearth/letter.js';
import { watchFlight } from './hearth/flight.js';
import { createMantel } from './hearth/mantel.js';
import { createCraft } from './craft/index.js';
import { createChestnuts } from './hearth/chestnuts.js';
import { createStory } from './sofa/story.js';
import { createGifts } from './gifts.js';
import { createCrackers } from './sofa/crackers.js';
import { createCards } from './cards.js';
import { createTakedown } from './takedown.js';
import { familyBox } from './packing.js';
import { canTakeDown, packingTree, visit, checklist, crossedMidnight, doors, fix, hang, houseClock, morningReady, opened, openDoor, plug, ready, treeList } from './state.js';
import { lessons, paint, progress, radioLabel } from './guide.js';
import { heirlooms } from './data/heirlooms.js';

function captureWindow(renderer, city, target) {
  const photo = new WebGLRenderTarget(256, 256);
  const data = new Uint8Array(photo.width * photo.height * 4);
  const shot = new PerspectiveCamera(39, 16 / 9, 1, city.camera.far);
  shot.position.set(target.x + 82, 62, target.z + 152);
  shot.lookAt(target.x - 28, 47, target.z);
  const previous = renderer.getRenderTarget();
  try {
    try {
      renderer.setRenderTarget(photo);
      city.aimCamera(shot);
      renderer.render(city.scene, shot);
      // 窗景只读回 256² 像素。立即取样避免旧驱动在无前台绘制时延迟处理读回围栏。
      renderer.readRenderTargetPixels(photo, 0, 0, photo.width, photo.height, data);
    } finally {
      renderer.setRenderTarget(previous);
      city.aimCamera(city.camera);
    }
    return { photo, paintingPixels: { data, width: photo.width, height: photo.height } };
  } catch (error) {
    photo.dispose();
    throw error;
  }
}

const ndc = e => ({ x: e.clientX * 2 / innerWidth - 1, y: 1 - e.clientY * 2 / innerHeight });
function position(node, point) {
  node.style.left = (1 + point.x) * 50 + '%';
  node.style.top = (1 - point.y) * 50 + '%';
}

function visitHouse({ engine, go, route }, city, scene, camera, grade, prepared) {
  const { storage, focus, radio } = city.houseContext();
  const { room, photo, fir, s, tick } = prepared;
  const fire = createFire({ canvasPreview: false }), audio = createHouseAudio(soundControls, radio);
  const profiling = route.params.has('house-profile');
  const post = installHousePost(engine, scene, camera, profiling);
  const printSamples = new Map(), printHashes = new Map();
  const recordPrint = profiling ? (id,ms,thread,canvas,draw,hashes) => {
    printSamples.set(id,{ms,thread});
    const detail = id.match(/^(stocking-(?:palm|treasure)|cracker-(?:offer-hand|sleeve)|letter-(?:paper|wax))/);
    const category = detail?.[1] ?? id.split(/[-/]/)[0];
    if (printHashes.has(category)) return;
    if (!hashes && canvas && draw) {
      const replay = sheet(canvas.width,canvas.height);
      draw(replay.getContext('2d'),canvas.width,canvas.height);
      hashes = [pixelHash(canvas),pixelHash(replay)];
    }
    if (hashes) printHashes.set(category,hashes);
  } : undefined;
  if (profiling) {
    window.__debug.housePrintSample = recordPrint;
    window.__debug.houseVisual = () => ({ ...room.materials.stats(), ...post.stats(),
      prints:Object.fromEntries(printSamples), hashes:Object.fromEntries(printHashes) });
  }
  const radioControl = room.radioModel ? createRadioControl(room.radioModel, camera, radio) : null;
  let date = tick(getSeasonState().date, performance.now());
  function enter() {
    s.family = familyBox(storage,date);
    if (visit(s,date)) saveHouse(storage,date,s);
  }
  enter();
  const today = () => date;
  const view = { station: 0, task: '', count: 3, day: 0, style: s.topper?.style || 'straw' };
  const ui = document.createElement('div');
  ui.className = 'house-ui';
  document.body.append(ui);
  const events = new AbortController(), { signal } = events;
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal });
  const back = takeReturn();
  view.fromCinema = !!back;
  let drag, lift = 0, litSince, nextTime = 0, lastMove = performance.now(), repairAt, leaving = false;
  const save = () => saveHouse(storage, date, s);
  const size = () => s.lights.path.length;
  const nextTask = () => checklist(s, date).find(row => !row.done)?.id || (view.morning ? 'gifts' : 'power');
  let flight, sleeping, midnightSince, nextBar = 0;
  let shadowKey, exposure, night, paperOpen;
  let lastGoal, lastStation, boxTag, leader, leaderSize;
  const viewedStations = new Set();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const projected = new Vector3();
  const stationAnchors = [[1.9,.37,-.8], [1.45,1.02,-1.3], [-.51,1.43,-2.03],
    [2.95,.85,-2.27], [-2.97,.78,-2.04], [-1.55,.56,.16]];
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const thread = document.createElementNS(line.namespaceURI, 'path');
  line.setAttribute('class', 'house-leader');
  line.setAttribute('aria-hidden', 'true');
  line.append(thread);
  function attachPaper() {
    if (ui.hidden || (!boxTag && !leader)) return;
    if (boxTag) {
      room.treeRoot.localToWorld(projected.set(.94, .36, .61)).project(camera);
      const x = (1 + projected.x) * innerWidth / 2, y = (1 - projected.y) * innerHeight / 2;
      boxTag.hidden = projected.z > 1 || x < 0 || x > innerWidth || y < 0 || y > innerHeight;
      const left = Math.min(x + 18, innerWidth - 126), top = Math.min(y + 11, innerHeight - 150);
      boxTag.style.left = left + 'px';
      boxTag.style.top = top + 'px';
      thread.setAttribute('d', boxTag.hidden ? '' : `M${x} ${y}Q${x + 10} ${top + 23} ${left + 9} ${top + 20}`);
      return;
    }
    const anchor = stationAnchors[view.station];
    if (!anchor) return;
    projected.fromArray(anchor).project(camera);
    const x = (1 + projected.x) * innerWidth / 2, y = (1 - projected.y) * innerHeight / 2;
    const top = Math.max(76, Math.min(y - 145, innerHeight * .35));
    leader.style.setProperty('--anchor-y', Math.round(y) + 'px');
    const [width, height, right] = leaderSize ?? [264, 220, 28];
    const left = innerWidth - right - width;
    const endY = leader.classList.contains('house-tag') ? top + 32 :
      Math.min(top + height - 12, Math.max(top + 24, y));
    const onScreen = width > 0 && x > 0 && x < left - 12 && y > 0 && y < innerHeight && innerWidth > 590;
    thread.setAttribute('d', onScreen ? `M${x} ${y}h${Math.min(25, (left - x) / 3)}L${left + 4} ${endY}` : '');
  }
  const measureLeader = new ResizeObserver(entries => {
    const [entry] = entries;
    if (entry.target !== leader) return;
    const rect = leader.getBoundingClientRect();
    leaderSize = [rect.width, rect.height, innerWidth - rect.right];
  });
  function animateGuide() {
    const goal = ui.querySelector('.house-goal');
    const dial = ui.querySelector('.house-dial-pointer');
    const ease = 'cubic-bezier(.2,.7,.2,1)';
    if (dial && lastStation != null && lastStation < 6 && lastStation !== view.station && !reduced.matches) {
      dial.animate([{ transform: `translateX(${(lastStation - view.station) * 100}%)` },
        { transform: 'translateX(0)' }], { duration: 360, easing: ease });
    }
    lastStation = view.station;
    if (!goal) { lastGoal = undefined; return; }
    if (!viewedStations.has(view.station)) {
      viewedStations.add(view.station);
      goal.classList.add('house-goal-first');
    }
    const previous = lastGoal;
    lastGoal = goal.hidden ? undefined : goal.textContent;
    if (goal.hidden || previous === lastGoal) return;
    if (previous) {
      const outgoing = goal.cloneNode(false);
      outgoing.classList.replace('house-goal', 'house-goal-outgoing');
      outgoing.removeAttribute('aria-live');
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.textContent = previous;
      goal.before(outgoing);
      outgoing.animate([{ opacity: 1 }, { opacity: 0 }], 120).finished.then(() => outgoing.remove());
    }
    goal.animate(reduced.matches ? [{ opacity: 0 }, { opacity: 1 }] :
      [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: reduced.matches ? 120 : 280, delay: previous ? 120 : 0, easing: ease, fill: 'backwards' });
  }
  const print = makePrintQueue(signal,recordPrint);
  const ctx = { print, ui, s, view, scene, camera, room, save, refresh, audio, task, fire, date: today, signal, fly, fir, storage, exit, station };
  const activities = [createCraft, createMantel, createLetter, createChestnuts, createStory, createGifts, createCards, createCrackers, createTakedown].map(create => create(ctx));
  const goalWatcher = new MutationObserver(animateGuide);
  function land() {
    flight?.dispose();
    flight = undefined;
    exposure = undefined;
  }
  function fly() {
    if (flight || !s.letter.sentAt) return;
    flight = watchFlight({ engine, city, camera, scene, grade });
    audio.play('bell');
    refresh();
  }
  function sleep() {
    if (sleeping) return;
    s.bedAt = +date;
    save();
    sleeping = performance.now();
    station(0);
  }
  function shade(dawn) {
    const sheet = document.createElement('div');
    sheet.className = dawn ? 'house-night dawn' : 'house-night';
    if (!dawn) sheet.textContent = lang() === 'zh' ? '晚安，小屋。' : 'Good night, little house.';
    ui.append(sheet);
    // 系统减少动态效果时没有动画结束事件，清晨遮罩也应正常退场。
    if (dawn) void Promise.allSettled(sheet.getAnimations().map(animation => animation.finished)).then(() => sheet.remove());
  }
  function refresh() {
    audio.readStory(view.task === 'story' && !view.help && !view.midnight && !sleeping && !flight);
    goalWatcher.disconnect();
    if (flight) {
      const returnButton = document.createElement('button');
      returnButton.className = 'house-flight';
      const text = document.createElement('span');
      text.textContent = lang() === 'zh' ? '飞向北方 · 点任意处回小屋' : 'Northbound · Tap anywhere to return';
      returnButton.append(text);
      returnButton.onclick = () => { land(); station(2); };
      ui.replaceChildren(returnButton);
      return;
    }
    view.morning = !sleeping && morningReady(s);
    view.eve = !view.morning;
    view.muted = !soundControls.state().enabled;
    view.radioPaused = radioControl ? radio.paused : undefined;
    if (view.task === 'reply' && !view.help && !s.morning.read) {
      s.morning.read = true;
      save();
      audio.play('paper');
    }
    paint(ui, s, view, date);
    progress(ui, size());
    fir.localize();
    for (const activity of activities) activity.render();
    // 直接检查已展开的纸面，撤树完成时可以在同一玩法里进入回顾。
    paperOpen = !!ui.querySelector('.house-help,.house-letter,.house-book,.house-card-large,.pack-recap');
    if (radioControl && [0, 5].includes(view.station) && !view.help && !view.task && !view.midnight && !sleeping) {
      radioControl.localize();
      ui.append(radioControl.element);
      radioControl.update();
    }
    measureLeader.disconnect();
    leaderSize = undefined;
    boxTag = ui.querySelector('.house-box-tag');
    leader = ui.querySelector('[data-leader]:not([hidden])');
    if ((boxTag || leader) && !view.help) {
      ui.prepend(line);
      if (leader) measureLeader.observe(leader);
      attachPaper();
    } else boxTag = leader = null;
    animateGuide();
    const goal = ui.querySelector('.house-goal');
    if (goal) goalWatcher.observe(goal, { childList: true, characterData: true, subtree: true });
    warmHouseFonts(ui);
    if (sleeping) shade(false);
  }
  function exit(closed = false) {
    if (leaving) return;
    leaving = true;
    if (back && !closed) back();
    else go('map', { focus, replace: closed });
  }
  function stopDrag() {
    drag?.ghost?.remove();
    drag?.marker?.remove();
    drag = null;
  }
  function station(id, draw = true) {
    stopDrag();
    if (view.station === 6) { fire.stop(); if (view.music) audio.stopTune(); view.music = false; }
    if (id === 6) { lastMove = performance.now(); fire.start(); }
    room.station(id);
    Object.assign(view, { station: id, task: '', help: '', blocked: '', day: 0 });
    ui.classList.remove('idle');
    if (draw) refresh();
  }
  function task(id, explain = false) {
    if (id === 'bed') return sleep();
    if (sleeping) return;
    if (id === 'takedown' && !canTakeDown(date)) return;
    if ((s.takenDownAt || packingTree(s)) && ['lights','box','family','top','power','hunt'].includes(id))
      return task('takedown');
    if (['reply','unpack','gifts','hunt'].includes(id) && !morningReady(s)) return;
    if (eveStations[id]) {
      station(eveStations[id], false);
      view.task = id;
      if (lessons.includes(id) && (explain || !(s.seen & 1 << lessons.indexOf(id)))) view.help = id;
      return refresh();
    }
    station(1, false);
    if ((id === 'top' || id === 'power') && size() < 120) view.blocked = 'lights';
    else if (id === 'power' && !ready(s)) view.blocked = 'top';
    view.task = view.blocked || id;
    view.count = 3;
    if (explain || !(s.seen & 1 << lessons.indexOf(view.task))) view.help = view.task;
    refresh();
  }
  function finish() {
    save();
    audio.play('pencil');
    refresh();
  }
  function handle(action) {
    if (!action || sleeping || flight) return;
    if (action === 'lang') return setLang(lang() === 'en' ? 'zh' : 'en');
    if (action === 'exit') return exit();
    if (action === 'bed') return sleep();
    if (action === 'radio-next') return radio.next();
    if (action === 'radio-toggle') {
      radio.toggle();
      syncRadioButton(ui.querySelector('[data-house=radio-toggle]'), radio.paused, radioLabel(radio.paused));
      return;
    }
    if (action === 'start') {
      const lesson = view.help;
      s.seen |= 1 << lessons.indexOf(lesson);
      view.help = '';
      audio.play('click');
      save();
      if (!view.task) return task(lesson);
      return refresh();
    }
    if (view.help) return;
    if (action === 'help') {
      const defaults = view.morning ? ['', 'gifts', 'unpack', 'cards', 'craft', 'crackers'] :
        ['', 'lights', 'stockings', 'letter', 'craft', 'story'];
      if (packingTree(s) || s.takenDownAt) defaults[1] = 'takedown';
      const id = view.task || defaults[view.station] || nextTask();
      view.help = lessons.includes(id) ? id : id === 'bed' ? 'story' : 'letter';
      return refresh();
    }
    if (lessons.includes(action) || action === 'recap') return task(action);
    if (action === 'begin') return task(nextTask());
    if (action === 'next') return task(view.task === 'lights' ? 'box' : 'power');
    if (action.startsWith('station-')) return station(+action.slice(8));
    if (action === 'room') return station(0);
    if (action === 'fire') return station(6);
    if (action === 'music') { view.music = !view.music; if (!view.music) audio.stopTune(); nextBar = 0; return refresh(); }
    if (action === 'mute') { soundControls.enable(view.muted); return refresh(); }
    if (action === 'full') return void fire.fullscreen();
    if (action === 'poke') { fire.poke(); return audio.play('poke'); }
    if (action === 'log') { fire.addLog(); return audio.play('log'); }
    if (action === 'reset') {
      s.lights.path = [];
      s.plugged = s.on = false;
      litSince = undefined;
    } else if (['warm','vintage','bubble'].includes(action)) s.lights.style = action;
    else if (['straw','tin','glass'].includes(action)) view.style = action;
    else if (action === 'align' && s.topper) { s.topper.tilt = 0; audio.play('bell'); }
    else if (action === 'switch') s.on = !s.on;
    else if (action === 'count') { view.count--; audio.play('click'); }
    else if (action === 'doors') view.day = 0;
    else if (action.startsWith('door-')) {
      const day = +action.slice(5);
      if (day > doors(date)) return;
      view.day = day;
      view.paper = opened(s, day) ? 0 : 2;
      audio.play('paper');
    } else if (action === 'peel') {
      if (!--view.paper) openDoor(s, view.day, date);
      audio.play('paper');
    } else if (action === 'loose' && !repairAt) {
      repairAt = performance.now();
      ui.querySelector('.house-repair').classList.add('turning');
      return;
    } else return;
    save();
    refresh();
  }
  function beginLift(pointer) {
    if (drag || view.help || view.task !== 'top') return;
    const marker = document.createElement('span');
    marker.className = 'house-aim';
    const ghost = document.createElement('span');
    ghost.className = 'house-crown';
    ghost.textContent = view.style === 'glass' ? '♦' : view.style === 'tin' ? '☆' : '★';
    ui.append(marker, ghost);
    drag = { kind: 'lift', marker, ghost, pointer };
  }
  function drop() {
    if (!drag) return;
    const { kind, slot, id, pointer } = drag;
    stopDrag();
    if (kind === 'lift' && lift >= .96) {
      const tip = fir.point('tip');
      const dx = pointer ? pointer.x - tip.x : 0;
      const dy = pointer ? pointer.y - tip.y : 0;
      const tilt = Math.hypot(dx, dy) < .09 ? 0 : Math.sign(dx || dy) * -.19;
      s.topper = { style: view.style, tilt };
      audio.play('thump');
      if (!tilt) audio.play('bell');
      finish();
    } else if (kind === 'plug' && slot && plug(s)) {
      litSince = performance.now();
      audio.play('plug');
      audio.play('firstTune');
      finish();
    } else if (kind === 'ornament' && slot != null) {
      const result = hang(s, id, slot, date);
      if (!result) return;
      if (result.paw) room.paw();
      fir.swing(id, performance.now());
      audio.play(heirlooms[id - 1].sound);
      view.day = 0;
      finish();
    }
  }
  function move(e) {
    const pointer = ndc(e);
    room.pointer(pointer.x, pointer.y);
    lastMove = performance.now();
    ui.classList.remove('idle');
    if (!drag) return;
    const p = pointer;
    if (drag.kind === 'wind') {
      drag.offset = (p.y - drag.start - (size() % 60) / 60) * .13;
    } else if (drag.kind === 'lift') drag.pointer = p;
    else {
      position(drag.ghost, p);
      if (drag.kind === 'plug') {
        const rect = ui.querySelector('[data-house=socket]').getBoundingClientRect();
        drag.slot = Math.hypot(e.clientX - rect.x - rect.width / 2, e.clientY - rect.y - rect.height / 2) < 54;
      } else {
        drag.slot = fir.slotAt(p, drag.id);
        drag.marker.hidden = drag.slot == null;
        if (!drag.marker.hidden) position(drag.marker, fir.point(drag.slot));
      }
    }
  }
  function grab(kind, e, id) {
    const source = ui.querySelector('[data-house=' + kind + ']');
    const ghost = document.createElement('div'), marker = document.createElement('i');
    ghost.className = 'house-drag';
    marker.className = 'house-aim';
    marker.hidden = true;
    if (kind === 'plug') ghost.append(source.cloneNode(true));
    else {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      drawHeirloom(canvas.getContext('2d'), id);
      ghost.append(canvas);
    }
    ui.append(ghost, marker);
    drag = { kind, ghost, marker, id };
    move(e);
  }
  on(ui, 'pointerdown', e => {
    if (ui.classList.contains('idle')) return move(e);
    if (sleeping || flight || view.help || drag || e.button !== 0) return;
    const action = e.target.closest('button')?.dataset.house;
    if (action === 'plug' || action === 'ornament') return grab(action, e, view.day);
    if (e.target !== ui || ['hunt','gifts','takedown','family'].includes(view.task)) return;
    const p = ndc(e);
    if (view.station === 1) {
      if (view.task === 'lights' && size() < 120) {
        view.blocked = '';
        drag = { kind:'wind', start:p.y, offset:0, elapsed:0 };
        return;
      }
      if (view.task === 'top') {
        if (s.topper?.tilt && Math.abs(p.x) < .12 && p.y > .48) return handle('align');
        return beginLift(p);
      }
      if (!s.takenDownAt && !packingTree(s)) for (const o of s.ornaments) {
        const pos = fir.point(o.slot);
        if (Math.hypot((pos.x - p.x) * camera.aspect, pos.y - p.y) < .065) return grab('ornament', e, o.id);
      }
    }
    if (view.station === 6) return handle('poke');
    if (view.task === 'power' || view.station === 1 && s.plugged && !s.bulbFixed) return;
    const hit = room.pick(p);
    if (hit === 1) task(view.morning ? 'gifts' : treeList(s).find(row => !row.done)?.id || 'box');
    else if (hit === 2 && view.station === 2) handle('poke');
    else if (hit) station(hit);
  });
  on(window, 'pointermove', move);
  on(window, 'pointerup', e => { if (drag) { if (drag.kind !== 'lift') move(e); drop(); } });
  on(window, 'pointercancel', stopDrag);
  on(window, 'blur', stopDrag);
  on(ui, 'click', e => {
    const button = e.target.closest('button');
    if (button?.dataset.house) handle(button.dataset.house);
  });
  on(window, 'keydown', e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || sleeping ||
        e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (flight) { if (e.key === 'Escape') { land(); station(2); } return; }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (view.help) { view.help = ''; refresh(); }
      else if (view.station === 6 && route.params.has('yule')) exit();
      else if (view.station) station(0);
      else exit();
    } else if (!view.help && /^[1-5]$/.test(e.key)) station(+e.key);
    else if (e.code === 'Space' && view.task === 'top' && !view.help) { e.preventDefault(); beginLift(); }
  });
  on(window, 'keyup', e => { if (e.code === 'Space' && drag?.kind === 'lift') drop(); });
  function syncDate() {
    const state = getSeasonState();
    if (!state.enabled) {
      if (room.radioModel) room.radioModel.visible = false;
      radioControl?.element.remove();
      return exit(true);
    }
    state.date = tick(state.date, performance.now());
    if (seasonWindow(date).year !== seasonWindow(state.date).year) {
      land();
      view.midnight = false;
      sleeping = undefined;
      date = state.date;
      Object.assign(s, readHouse(storage, date));
      enter(); midnightSince = undefined;
      repairAt = 0;
      litSince = undefined;
      view.style = s.topper?.style || 'straw';
      return station(0);
    }
    const newDay = localDay(date) !== localDay(state.date);
    const bells = !sleeping && crossedMidnight(date, state.date);
    date = state.date;
    if (newDay && visit(s,date)) save();
    if (bells) {
      view.midnight = true;
      midnightSince = performance.now();
      audio.play('midnight');
      refresh();
    }
  }
  const offLang = bus.on('lang', refresh), offDate = bus.on('season:state', syncDate);
  station(route.params.has('yule') ? 6 : !packingTree(s) && s.plugged && !s.bulbFixed ? 1 : 0);
  function update(dt, now) {
    if (now > nextTime) { nextTime = now + 500; syncDate(); }
    if (leaving) return;
    if (ui.hidden !== !!engine.transitioning) ui.hidden = !!engine.transitioning;
    if (flight) {
      if (flight.update(now)) return;
      land();
      station(2);
    }
    if (sleeping && now - sleeping >= 1500) {
      sleeping = midnightSince = undefined;
      view.midnight = false;
      station(0);
      shade(true);
    } else if (midnightSince != null && now - midnightSince >= 4000) {
      midnightSince = undefined;
      view.midnight = false;
      refresh();
    }
    if (view.station === 6 && now - lastMove > 3000) ui.classList.add('idle');
    dt = Math.min(.15, dt);
    if (drag?.kind === 'wind') {
      drag.elapsed += dt;
      const before = size();
      while (drag.elapsed >= .066 && size() < 120) {
        s.lights.path.push(sampleHeight(size(), drag.offset));
        drag.elapsed -= .066;
        if (size() % 60 === 0) room.nod();
      }
      if (size() !== before) {
        audio.play('click');
        save();
        progress(ui, size());
        if (size() === 120) { stopDrag(); finish(); }
      }
    }
    lift = Math.max(0, Math.min(1, lift + dt * (drag?.kind === 'lift' ? .82 : -1.2)));
    const raised = lift === 1 ? 'up' : 'down';
    if (ui.dataset.lift !== raised) ui.dataset.lift = raised;
    if (repairAt && now - repairAt > 620) {
      repairAt = 0;
      if (fix(s, date)) { audio.play('lastTune'); finish(); }
    }
    const powered = s.plugged && (s.on || !s.bulbFixed) ?
      (litSince == null ? 120 : Math.min(120, Math.floor((now - litSince) / 17))) : 0;
    if (view.station === 6 && view.music && now >= nextBar) {
      audio.play('firstTune');
      audio.play('lastTune');
      nextBar = now + 6500;
    }
    fire.update(dt, now, !!(s.bankedAt || view.morning || view.midnight || sleeping));
    audio.update(dt, now);
    const dim = !!(sleeping || view.midnight || view.task === 'power' || s.litAt && !s.on);
    const paper = paperOpen;
    const takenDown = packingTree(s);
    if (!drag) shadowKey = [size(), s.topper?.style, s.topper?.tilt, s.ornaments.map(o => o.id + ':' + o.slot).join(),
      s.snowflakes.length, s.practiceFlake?.place, s.bauble?.at, Object.keys(s.familyHung).length,
      s.packed.length, s.morning.presents.join(), powered > 0, takenDown, view.morning].join('|');
    const visualHeat = view.morning && !s.bankedAt ? .64 : fire.heat;
    room.update(dt, now, { heat: visualHeat, lit: powered > 0, dim, radioPlaying: radio?.playing,
      lift, eve: view.eve, morning: view.morning, banked: !!s.bankedAt, takenDown: !!s.takenDownAt,
      firePulse: fire.pulse, station: view.station, style: s.lights.style, paper, drag: !!drag, shadowKey,
      pickle: opened(s, 23) && !view.morning && !s.takenDownAt });
    fir.update(now, { winding: view.task === 'lights', powered, offset: drag?.offset, rotate: view.unwinding || drag?.kind === 'wind' });
    const optics = room.optics;
    post.setFocus(optics.distance, optics.strength, optics.limit);
    if (!engine.transitioning) {
      const nextExposure = (view.morning || s.takenDownAt ? 1.02 : grade.exposure - (dim ? .10 : 0)) * optics.exposure;
      const nextNight = view.morning || s.takenDownAt ? .3 : grade.night;
      if (exposure !== nextExposure || night !== nextNight) {
        exposure = nextExposure;
        night = nextNight;
        engine.setGrade({ ...grade, exposure, night });
      }
    } else exposure = undefined;
    radioControl?.update();
    attachPaper();
    if (drag?.kind === 'lift') {
      const tip = fir.point('tip');
      position(drag.marker, tip);
      position(drag.ghost, drag.pointer || tip);
    }
    for (const activity of activities) activity.update(dt, now);
    const repair = ui.querySelector('.house-repair');
    if (repair) {
      repair.hidden = powered < 60;
      Array.from(repair.children).forEach((node, i) => position(node, fir.point('b' + (37 + i))));
    }
  }
  return {
    update,
    suspend() {
      land();
      post.dispose();
      if (profiling) {
        delete window.__debug.housePrintSample;
        delete window.__debug.houseVisual;
      }
      measureLeader.disconnect();
      goalWatcher.disconnect();
      events.abort();
      offLang(); offDate();
      ui.remove();
      fire.stop();
      audio.dispose();
    },
    dispose() {
      for (const activity of activities) activity.dispose();
      fir.dispose();
      room.dispose();
      fire.dispose();
      photo.dispose();
    },
  };
}

export function loadHouse(city) {
  let visit, prepared;
  const house = {
    id: 'xmas-house', disposeOnLeave: true,
    grade: {
      toneMapping: 'agx', exposure: .96, bloom: [.30, .50, .92],
      bloomTint: [[1,.93,.84], [1,.88,.74], [1,.84,.66], [1,.80,.60], [1,.78,.56]].map(rgb => new Vector3(...rgb)),
      contrast: 1.02, toe: .009, vig: .63, vigInner: .26,
      grain: .032, grainLuma: 1, grainSize: 1.6, grainFps: 24, night: .85, focus: true,
    },
    async prepareEntry(context) {
      const { engine, signal, stage, frame } = context;
      const scene = new Scene(), camera = new PerspectiveCamera(48, innerWidth / innerHeight);
      const { renderer, sceneTarget } = engine;
      const { storage, target, radio } = city.houseContext();
      if (!target || !getSeasonState().enabled) throw new Error('圣诞小屋当前未开放');
      stage('window');
      await frame();
      signal.throwIfAborted();
      const { photo, paintingPixels } = captureWindow(renderer, city, target);
      let room, fir;
      function dispose() {
        fir?.dispose();
        room?.dispose();
        photo.dispose();
      }
      try {
        stage('room');
        await frame();
        signal.throwIfAborted();
        const tick = houseClock();
        const s = readHouse(storage, tick(getSeasonState().date, performance.now()));
        room = createRoom({ scene, camera, renderer, windowTexture: photo.texture, paintingPixels,
          radioEnabled: !!radio && getSeasonState().enabled });
        fir = createFir(room.treeRoot, camera, s, room.materials);
        const { lighting, textures } = room.materials.ready();
        const rasterized = Promise.resolve(textures);
        const precompile = async () => {
          // 反射环境先完成，贴图栅格化与着色器编译可以并行推进。
          await lighting;
          signal.throwIfAborted();
          stage('shaders');
          await frame();
          signal.throwIfAborted();
          const previous = renderer.getRenderTarget();
          let compiling;
          try {
            renderer.setRenderTarget(sceneTarget);
            compiling = renderer.compileAsync(scene, camera);
            renderer.getContext().flush();
          } finally {
            renderer.setRenderTarget(previous);
          }
          let pending = true;
          const compiled = compiling.finally(() => { pending = false; });
          // 若贴图先于编译完成，实际提交一次离屏绘制，推动部分驱动完成链接。
          // 即使发生取消，也等编译完成再释放关联材质。
          try {
            await rasterized;
            if (pending && !signal.aborted) {
              renderer.setRenderTarget(sceneTarget);
              try { renderer.render(scene, camera); }
              finally { renderer.setRenderTarget(previous); }
            }
          } finally {
            await compiled;
          }
        };
        const ready = await Promise.allSettled([rasterized, precompile()]);
        for (const result of ready) if (result.status === 'rejected') throw result.reason;
        signal.throwIfAborted();
        return {
          activate() {
            if (!getSeasonState().enabled) throw new Error('圣诞小屋当前未开放');
            const next = visitHouse(context, city, scene, camera, house.grade, { room, fir, photo, s, tick });
            prepared = { scene, camera, next };
          },
          dispose,
        };
      } catch (error) {
        dispose();
        throw error;
      }
    },
    async warmEntry({ signal, stage, frame }, draw) {
      stage('frames');
      await frame();
      signal.throwIfAborted();
      draw();
      await frame();
      signal.throwIfAborted();
      draw();
      await frame();
    },
    mount(ctx) {
      visit = prepared.next;
      house.scene = prepared.scene;
      house.camera = prepared.camera;
      prepared = null;
      ctx.engine.setGrade(house.grade);
    },
    resume(ctx) { visit.dispose(); house.mount(ctx); },
    update(dt, now) { visit.update(dt, now); },
    suspend() { visit.suspend(); },
    dispose() { visit.dispose(); visit = null; },
  };
  return house;
}
