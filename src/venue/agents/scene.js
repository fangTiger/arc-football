import { pickTarget } from '../interact.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang, t } from '../../world/i18n-city.js';
import { bake } from '../../world/static-batch.js';
import { createAmbient, work } from '../ambient.js';
import { eventKey } from '../hourly.js';
import { batch, cube, disposeMarket, hash, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { dressAgency, dressServiceWing } from './props.js';
import { dressRegistry } from './architecture.js';
import { DRAWER_LIMIT } from './rules.js';

const WINDOWS = [-1.5, 4.4, 10.3];
const CAPACITY = 8;
const WINDOW_FOR = { agentRegistration: 0, agentMetadata: 1, agentFeedback: 2, agentValidation: 2 };
const PALETTE = ['#f9aa66', '#79cbd4', '#db8d88', '#83c5a5', '#c9a7d5', '#e5c77e'];
const GRADE = { ...VENUE_GRADE, exposure: 1.04, bloom: [.28, .43, .94], vig: .38 };
const QUEUE_AT = [-5.3, 2.8];
const clamp = THREE.MathUtils.clamp;
const ease = value => value * value * (3 - 2 * value);
const drawerX = i => -12.2 + (i % 12) * .65;
const drawerY = i => 5.38 - Math.floor(i / 12) * .47;
const HALL = { left: -14.7, right: 20.9, back: -7.6, front: 34, height: 19.8 };

function floorTexture() {
  return canvasTexture(768, 512, (ctx, w, h) => {
    ctx.fillStyle = '#34312d';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) for (let y = 0; y < h; y += 51) {
      const shade = (x + y * 3) % 9 + 27;
      ctx.fillStyle = 'rgb(' + (shade + 18) + ',' + (shade + 13) + ',' + (shade + 8) + ')';
      ctx.fillRect(x + 1, y + 1, 63, 50);
    }
    // 贴图里的柔光模拟磨光石地面上的冷白和琥珀倒影。
    for (const [x, y, rx, ry, tint] of [[342, 139, 80, 166, '#d49b644e'], [490, 144, 78, 150, '#a9784b66'],
      [643, 147, 77, 160, '#d49b6458'], [162, 225, 119, 228, '#a4dce244'], [410, 367, 184, 122, '#8dafc738']]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      fade.addColorStop(0, tint);
      fade.addColorStop(1, '#00000000');
      ctx.fillStyle = fade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.strokeStyle = '#78a4a49e';
    ctx.lineWidth = 2;
    ctx.strokeRect(85, 78, w - 170, h - 140);
  }).texture;
}

function buildHall(scene) {
  const plane = new THREE.PlaneGeometry();
  const wall = surface('#5b5751'), dark = surface('#292d2c'), metal = surface('#536873', { metalness: .33, roughness: .33 });
  const ivory = surface('#a8c0ba'), desk = surface('#725345', { roughness: .42 });
  const ice = lit('#c8c5af'), warm = lit('#ffca8a'), pale = lit('#9cae9b'), unlit = lit('#ffffff');
  const place = (mat, x, y, z, w, h, d) => mesh(scene, cube, mat, x, y, z, w, h, d);
  const width = HALL.right - HALL.left, depth = HALL.front - HALL.back;
  const centerX = (HALL.right + HALL.left) / 2, centerZ = (HALL.front + HALL.back) / 2;
  const floor = mesh(scene, plane, new THREE.MeshBasicMaterial({ map: floorTexture() }), centerX, -.02, centerZ, width, depth);
  floor.rotation.x = -Math.PI / 2;
  for (const z of [HALL.back, HALL.front]) place(wall, centerX, HALL.height / 2, z, width, HALL.height, .35);
  place(dark, centerX, HALL.height, centerZ, width, .38, depth);
  place(metal, centerX, 8.07, -6.98, width, .15, .73);
  place(dark, centerX, .30, -7.35, width, .60, .28);
  place(dark, centerX, 7.41, -6.86, width, 1.2, 1.15);
  place(ice, centerX, 6.79, -6.35, width - .30, .047, .17);
  for (const x of [-14.6, -3.6, 13.8, 20.5]) {
    place(metal, x, 3.8, -6.98, .30, 7.6, .80);
    place(pale, x, 3.8, -6.54, .041, 7.3, .043);
  }
  place(wall, HALL.right, HALL.height / 2, centerZ, .35, HALL.height, depth);
  place(wall, HALL.left, (HALL.height + 8.1) / 2, centerZ, .35, HALL.height - 8.1, depth);
  place(wall, HALL.left, 4.07, -2.9, .35, 8.14, 9.4);
  place(wall, HALL.left, 4.07, (4.55 + HALL.front) / 2, .35, 8.14, HALL.front - 4.55);
  place(wall, HALL.left, 5.97, 3.16, .35, 4.35, 2.98);
  // 左侧前厅的进门通道在取号机与墙之间。
  place(metal, -14.7, 1.88, 4.55, .46, 3.76, .25);
  place(metal, -14.7, 3.82, 3.16, .46, .21, 2.98);
  place(pale, -14.44, 3.68, 3.16, .055, .062, 2.56);
  place(metal, -14.7, .027, 3.16, .65, .051, 2.62);

  place(dark, -8.62, 3.47, -7.12, 8.55, 4.60, .54);
  place(metal, -8.62, 1.31, -6.79, 8.42, .24, .52);
  place(ice, -8.62, 1.19, -6.45, 8.12, .042, .07);
  const archive = sign(scene, 7.80, .67, -8.62, 6.08, -6.66, { aspectCorrect: true, fill: '#142832', ink: '#cbe5dd', border: '#57817e', size: 99 });
  archive.paint(() => t('agentArchives'));
  const drawers = batch(scene, cube, unlit, DRAWER_LIMIT);
  const indicators = batch(scene, cube, unlit, DRAWER_LIMIT);
  const handles = batch(scene, cube, lit('#7b9a9e'), DRAWER_LIMIT);
  for (let i = 0; i < DRAWER_LIMIT; i++) {
    instance(handles, i, drawerX(i) -.14, drawerY(i) -.09, -6.51, .25, .042, .033);
  }

  const header = sign(scene, 10.75, .76, 4.4, 7.46, -6.21,
    { aspectCorrect: true, fill: '#15212a', ink: '#dcefe6', border: '#688585', size: 101 });
  header.paint(() => t('cityPlace_agents'));
  place(dark, 4.35, 5.98, -5.69, 11.15, 1.63, .33);
  const board = sign(scene, 10.95, 1.47, 4.35, 5.98, -5.50,
    { aspectCorrect: true, fill: '#102129', ink: '#ffcf8e', border: '#998166', size: 99 });
  const labels = ['agentRegistration', 'agentMetadata', 'agentFeedback'];
  for (const [i, x] of WINDOWS.entries()) {
    place(dark, x, 2.74, -5.86, 4.94, 4.14, .68);
    place(metal, x, 2.97, -5.48, 4.82, 3.49, .20);
    place(dark, x, 2.72, -5.32, 4.04, 2.39, .12);
    place(desk, x, 2.00, -5.18, 3.96, 1.2, .13);
    place(warm, x, 3.86, -5.19, 3.92, .095, .11);
    for (const outer of [-2.32, 2.32]) place(ivory, x + outer, 2.96, -4.87, .17, 3.2, 1.04);
    place(dark, x, .58, -3.64, 4.72, 1.15, 1.33);
    place(desk, x, 1.27, -3.64, 4.95, .27, 1.58);
    place(warm, x, 1.14, -2.82, 4.62, .071, .058);
    place(metal, x, .61, -2.94, 4.10, .66, .12);
    place(dark, x - 1.22, 1.48, -3.52, .92, .16, .55);
    const terminal = place(dark, x - 1.22, 1.79, -3.71, .93, .60, .14);
    terminal.rotation.x = -.16;
    const plaque = sign(scene, 3.70, .56, x, 4.53, -5.32,
      { aspectCorrect: true, fill: '#282524', ink: '#ffddb2', border: '#a6835b', size: 111 });
    plaque.paint(() => '0' + (i + 1) + '  ' + t(labels[i]));
  }
  const stars = sign(scene, 3.20, .48, WINDOWS[2], 3.46, -5.17,
    { aspectCorrect: true, fill: '#242625', ink: '#ffb761', border: '#534438', size: 135 });
  stars.paint('★ ★ ★ ★ ★');
  stars.face.material.color.setScalar(.39);

  place(dark, -9.5, .66, 4.15, 1.19, 1.32, .94);
  place(metal, -9.5, 1.47, 4.07, 1.28, .42, .99);
  place(ice, -9.5, .86, 4.66, .71, .055, .036);
  sign(scene, 1.19, .42, -9.5, 1.53, 4.577, { aspectCorrect: true, fill: '#15313a', ink: '#b8ecea', border: '#66827d', size: 121 })
    .paint(() => t('agentQueue'));
  const post = new THREE.CylinderGeometry(.065, .09, 1, 10), base = new THREE.CylinderGeometry(.24, .24, 1, 12);
  for (const z of [.2, 2.4, 4.6]) for (const x of [-4.15, -6.45]) {
    mesh(scene, base, dark, x, .06, z, 1, .12);
    mesh(scene, post, metal, x, .47, z, 1, .91);
    place(warm, x, .96, z, .16, .058, .16);
    if (z < 4.6) place(ivory, x, .84, z + 1.1, .051, .071, 2.2);
  }

  return { board, drawers, indicators, stars };
}

function buildRobots(scene) {
  const body = new THREE.SphereGeometry(1, 16, 10);
  const joint = new THREE.SphereGeometry(1, 12, 8);
  const rubber = surface('#222d36'), eye = lit('#cbffff'), face = surface('#182c35', { roughness: .25 });
  const enamel = surface('#a5d4ce', { metalness: .22, roughness: .37 });
  const model = new THREE.Group();
  mesh(model, body, enamel, 0, .56, 0, .46, .48, .35);
  mesh(model, cube, enamel, 0, 1.22, 0, .76, .57, .57);
  mesh(model, cube, face, 0, 1.25, .303, .61, .33, .039);
  for (const x of [-.13, .13]) mesh(model, joint, eye, x, 1.27, .336, .059, .058, .024);
  for (const x of [-.45, .45]) mesh(model, joint, rubber, x, .65, 0, .12, .19, .12);
  mesh(model, cube, rubber, .14, 1.57, 0, .044, .2, .042);
  mesh(model, joint, eye, .14, 1.70, 0, .071, .071, .071);
  // 合批并共用机身几何，每台只保留独立的釉面颜色和行走部件。
  bake(model);
  body.dispose();
  joint.dispose();
  const robots = Array.from({ length: CAPACITY }, () => {
    const root = model.clone(), finish = enamel.clone();
    root.children.find(part => part.material === enamel).material = finish;
    scene.add(root);
    const feet = [-.22, .22].map(x => mesh(root, cube, rubber, x, .12, 0, .21, .21, .37));
    root.visible = false;
    return { root, enamel: finish, feet };
  });
  enamel.dispose();
  return robots;
}

const CALL_INTERVAL = 8;
const VISITORS = 7;
const LOBBY_CYCLE = VISITORS * CALL_INTERVAL;
const ENTRY = [-15.5, 0, 3.15];
const QUEUE_TAIL = [-7.75, 0, 6.6];
const QUEUE_FRONT = [-7.75, 0, -.28];
const EXIT = [-3, 0, 14.3];

function lobbyVisitors() {
  return Array.from({ length: VISITORS }, (_, index) => {
    const robot = index % 2 === 1;
    const feet = [];
    const actor = {
      scale: robot ? 1.45 : 1.25,
      pose(clock) {
        const pose = visitorPose(clock, index);
        if (robot) {
          const step = pose.action === 'walk' ? Math.sin(clock * 9 + index) * .12 : 0;
          pose.at = [pose.at[0], Math.abs(step) * .28, pose.at[2]];
          feet.forEach(({ node }, side) => { node.position.z = .035 + (side ? step : -step); });
        } else {
          pose.yaw -= Math.PI / 2;
        }
        return pose;
      },
    };
    if (robot) actor.model = add => {
      const torso = add('round', 0, .62, 0, .69, .83, .59, '#80938c');
      const head = add('box', 0, 1.33, 0, .68, .44, .53, '#8b9b94');
      torso.mesh.name = 'torso';
      head.mesh.name = 'head';
      feet.push(...[-1, 1].map(side => add('box', side * .22, .14, .035, .21, .26, .43, '#435253')));
      return [torso, head, add('box', 0, 1.34, .27, .55, .25, .04, '#394b4e'), ...feet,
        ...[-1, 1].flatMap(side => [
          add('box', side * .13, 1.35, .298, .09, .071, .026, '#afd0c8'),
          add('ball', side * .38, .69, 0, .22, .36, .22, '#546664'),
        ])];
    };
    return actor;
  });
}

function visitorPose(clock, index) {
  const elapsed = clock + index * CALL_INTERVAL + 1.5;
  const age = elapsed % LOBBY_CYCLE;
  const window = (Math.floor(elapsed / LOBBY_CYCLE) + index) % WINDOWS.length;
  const counter = [WINDOWS[window] + 1.15, 0, -1.85];
  const aisle = [counter[0] + .45, 0, 4.2];
  const move = (from, to, progress, speed) => ({
    at: from.map((value, axis) => THREE.MathUtils.lerp(value, to[axis], progress)),
    yaw: Math.atan2(to[0] - from[0], to[2] - from[2]), action: 'walk', speed,
  });
  if (age < 4) return move(ENTRY, QUEUE_TAIL, age / 4, 2.1);
  if (age < 36) {
    const tick = (age - 4) % CALL_INTERVAL;
    const progress = (Math.floor((age - 4) / CALL_INTERVAL) + ease(clamp(tick / 2.3, 0, 1))) / 4;
    const pose = move(QUEUE_TAIL, QUEUE_FRONT, progress, 1.5);
    if (tick >= 2.3) pose.action = 'wait';
    return pose;
  }
  if (age < 40) return move(QUEUE_FRONT, counter, (age - 36) / 4, 2.7);
  if (age < 43) return { at: counter, yaw: Math.PI, action: 'inspect' };
  if (age < 46) return move(counter, aisle, (age - 43) / 3, 2.7);
  return move(aisle, EXIT, (age - 46) / (LOBBY_CYCLE - 46), 2.6);
}

export function createInterior({ engine, showDetail, markTransaction }) {
  const observeRegistration = globalThis.window?.__debug?.promoObserveEvent;
  const registrationMarker = observeRegistration && new THREE.Vector3();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#262624');
  // 保留右侧流水抽屉的可用区域，同时收进上层档案和顶光。
  const camera = new THREE.PerspectiveCamera(49, 1, .1, 90);
  camera.position.set(10.6, 8.25, 31.7);
  camera.lookAt(6.3, 8.8, -5.12);
  scene.add(new THREE.HemisphereLight('#ffead1', '#61554b', 1.73));
  const fill = new THREE.DirectionalLight('#ffe6cc', 1.36);
  fill.position.set(1, 7, 5);
  scene.add(fill);
  for (const [x, z] of [[-8.8, -1.3], [-1.8, 2.25], [3.1, .05], [9.55, .15]]) {
    const lamp = new THREE.PointLight('#ffca93', 32, 11, 2);
    lamp.position.set(x, x === -1.8 ? 6.37 : 5.97, z);
    scene.add(lamp);
  }
  for (const [x, z] of [[16.8, -3.1], [15.5, 6.7], [15.0, 13.0]]) {
    const pool = new THREE.PointLight('#ffd39c', 42, 13, 2);
    pool.position.set(x, 5.47, z);
    scene.add(pool);
  }
  const { board, drawers, indicators, stars } = buildHall(scene);
  dressAgency(scene, WINDOWS, { drawerX, drawerY, drawerLimit: DRAWER_LIMIT });
  dressServiceWing(scene, HALL.right);
  dressRegistry(scene, HALL);
  // 档案墙、取号机以及三个窗口（含向前伸出的台面）的外角。
  const focusPoints = [
    [[-12.895, -4.345], [1.1, 6.415], [-7.39, -6.41]],
    [[-10.14, -8.86], [0, 1.74], [3.575, 4.678]],
    ...WINDOWS.map(x => [[x - 2.475, x + 2.475], [0, 4.81], [-6.2, -2.79]]),
  ].flatMap(([xs, ys, zs]) => xs.flatMap(x => ys.flatMap(y => zs.map(z => new THREE.Vector3(x, y, z)))));
  const projected = new THREE.Vector3();
  function focusBounds() {
    const canvas = engine.renderer?.domElement;
    if (!canvas) return null;
    const { left, width } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const xs = focusPoints.map(point => left + (projected.copy(point).project(camera).x + 1) * width / 2);
    return { left: Math.min(...xs), right: Math.max(...xs) };
  }
  const robots = buildRobots(scene);
  const archiveAt = [-10.5, 0, -5.16];
  const ambient = createAmbient({ scene, seed: 64, minimum: WINDOWS.length + 1 + VISITORS,
    actors: [
      ...WINDOWS.map((x, index) => ({
        scale: 1.24, appearance: { clothing: '#617a78', hairStyle: index },
        loop: [work('operate', [x + .16, 0, -4.73], -Math.PI / 2), work('stamp', [x + .16, 0, -4.73], -1.83)],
      })),
      { scale: 1.22, loop: [work('sort', archiveAt, Math.PI / 2, [3, 4]), work('read', archiveAt, 1.05)],
        held: [['sort', 'box', [.25, .045, .32], '#a99d83'], ['read', 'box', [.25, .045, .32], '#a99d83']] },
      ...lobbyVisitors(),
    ],
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const jobs = [];
  let state, current, called, phase = 'idle', installed = 0, flashes = 0, flashUntil = 0;
  let notice, lobbyClock = 0, lobbyCall = 0;
  const waiting = new Map();

  function paintWall() {
    const records = state?.drawers ?? [];
    for (let i = 0; i < DRAWER_LIMIT; i++) {
      const event = records[i], recent = i === records.length - 1;
      const active = event && waiting.has(eventKey(event));
      const body = !event || active ? '#31424c' : event.batch ? '#828a90' : recent ? '#3a8990' : '#377678';
      const light = !event || active ? '#415766' : event.batch ? '#a3adaf' : '#90f1da';
      instance(drawers, i, drawerX(i), drawerY(i), -6.62, .60, .40, .20, body);
      instance(indicators, i, drawerX(i) + .155, drawerY(i) + .041, -6.495, .19, .078, .045, light);
    }
  }

  function localize() {
    const ticket = 21 + lobbyCall % 68;
    board.paint(current ? t('agentCall', { id: current.event.agentId, window: current.window + 1 })
      : lang() === 'zh' ? '请 ' + ticket + ' 号' : 'Ticket ' + ticket + ', please');
    if (notice) notice.textContent = t('agentNotice');
  }

  function setPose(job, x, z, directionX, directionZ, stride, now) {
    const { root, feet } = job.robot;
    if (directionX || directionZ) {
      const angle = Math.atan2(directionX, directionZ);
      const delta = Math.atan2(Math.sin(angle - root.rotation.y), Math.cos(angle - root.rotation.y));
      root.rotation.y += delta * .23;
    }
    const step = (reduced.matches ? 0 : stride) * Math.sin(now / 78);
    root.position.set(x, Math.abs(step) * .036, z);
    feet[0].position.z = step * .16;
    feet[1].position.z = -step * .16;
  }

  function move(job, from, to, progress, now) {
    const ratio = ease(clamp(progress, 0, 1));
    setPose(job, THREE.MathUtils.lerp(from[0], to[0], ratio), THREE.MathUtils.lerp(from[1], to[1], ratio),
      to[0] - from[0], to[1] - from[1], progress < 1 ? 1 : 0, now);
  }

  function update(dt, now) {
    if (registrationMarker) {
      const job = [current, ...jobs].find(value => value?.event.kind === 'agentRegistration');
      if (job) markTransaction(job.event, job.robot.root.getWorldPosition(registrationMarker), 70, 1.3);
    }
    lobbyClock += Math.min(.1, dt);
    const nextCall = Math.floor((lobbyClock + 5.5) / CALL_INTERVAL);
    if (lobbyCall !== nextCall) {
      lobbyCall = nextCall;
      if (!current) localize();
    }
    stars.face.material.color.setScalar(now < flashUntil ? 2.0 : .39);
    jobs.forEach((job, index) => {
      const [x, z] = QUEUE_AT;
      const destination = [x - index * .26, z + index * .70];
      const { position } = job.robot.root;
      const dx = destination[0] - position.x, dz = destination[1] - position.z;
      const blend = 1 - Math.exp(-Math.min(now - job.frame, 44) / 330);
      setPose(job, position.x + dx * blend, position.z + dz * blend, dx, dz, Math.min(1, Math.hypot(dx, dz)), now);
      job.frame = now;
    });
    if (!current && jobs.length && now - jobs[0].queuedAt > 720) {
      current = jobs.shift();
      const { x, z } = current.robot.root.position;
      current.from = [x, z];
      current.at = now;
      called = current;
      phase = 'walk';
      localize();
      bus.emit('market:sound', { place: 'agents', kind: 'agentsCall' });
    }
    if (!current) return;
    const age = now - current.at, atWindow = [WINDOWS[current.window], -1.98];
    if (age < 1750) return move(current, current.from, atWindow, age / 1750, now);
    if (phase === 'walk') {
      phase = 'serve';
      if (waiting.delete(eventKey(current.event))) {
        installed++;
        paintWall();
      }
    }
    if (age < 2910) return setPose(current, ...atWindow, 0, -1, 0, now);
    phase = 'leave';
    if (age < 4930) return move(current, atWindow, [13.0, 5.7], (age - 2910) / 2020, now);
    current.robot.root.visible = false;
    current = undefined;
    phase = 'idle';
    localize();
  }

  function suspend() {
    jobs.length = 0;
    waiting.clear();
    current = called = undefined;
    phase = 'idle';
    flashUntil = 0;
    for (const robot of robots) robot.root.visible = false;
    paintWall();
    localize();
  }

  return {
    scene, camera, ambient, grade: GRADE, update,
    apply(actions, nextState, { active } = {}) {
      if (state === nextState) return;
      state = nextState;
      // 先给登记分配机器人，同笔交易的资料事件不能挤掉登记叫号。
      const ordered = [...actions.filter(event => event.kind === 'agentRegistration'),
        ...actions.filter(event => event.kind !== 'agentRegistration')];
      if (active) for (const event of ordered) {
        if (event.animate === false) continue;
        const now = performance.now();
        if (event.kind === 'agentFeedback') {
          if (now >= flashUntil) flashes++;
          flashUntil = now + 940;
        }
        const robot = robots.find(({ root }) => !root.visible);
        if (!robot || event.agentId == null) continue;
        robot.root.visible = true;
        robot.root.position.set(-9.1 - jobs.length * .40, 0, 5.65);
        robot.root.rotation.y = Math.PI / 2;
        robot.enamel.color.set(PALETTE[hash(event.agentId) % PALETTE.length]);
        jobs.push({ event, robot, window: WINDOW_FOR[event.kind], frame: now, queuedAt: now });
        if (event.kind === 'agentRegistration') {
          waiting.set(eventKey(event), event);
          observeRegistration?.(event);
        }
      }
      paintWall();
    },
    mountHud(overlay) {
      notice = overlay.ownerDocument.createElement('p');
      notice.className = 'agents-notice';
      overlay.append(notice);
      localize();
    },
    localize,
    interaction: {
      targets: () => drawers.count ? [drawers] : [],
      resolve: hit => pickTarget(hit, state?.drawers[hit.instanceId]),
      onSelect: ({ value }) => showDetail(value),
    },
    suspend,
    stats: () => ({ focusBounds: focusBounds(), drawers: state?.drawers.length ?? 0, grayDrawers: state?.drawers.filter(event => event.batch).length ?? 0,
      queued: jobs.length, robots: jobs.length + Number(Boolean(current)), phase, installed, flashes, called: called?.event.agentId }),
    dispose() { disposeMarket(scene); },
  };
}
