import * as THREE from 'three';
import { t } from '../../world/i18n-city.js';
import { bake } from '../../world/kit.js';
import { createAmbient } from '../ambient.js';
import { cube, disposeMarket, lit, mesh, pickMesh, sign, sparkField, surface } from '../market-scene.js';
import { addInteriorLights, createGlow, createWorker, VENUE_GRADE } from '../scene-kit.js';
import { RACK_CAPACITY } from './rules.js';

const BENCH = new THREE.Vector3(-1.9, 1.22, 1.3);
const RACK_X = 2.1;
const RACK_Z = -3.95;
const RACK_STEP = 2.06;
const RACK_Y = [1.17, 2.95];
const rackPosition = i => new THREE.Vector3(RACK_X + (i % 4) * RACK_STEP, RACK_Y[Math.floor(i / 4)], RACK_Z);
const LAUNCH = 'workshopLaunch';
const UPGRADE = 'workshopUpgrade';
const MAX_QUEUE = 6;
const ease = THREE.MathUtils.smoothstep;
const point = (color, intensity, pos) => {
  const light = new THREE.PointLight(color, intensity, 18, 1.5);
  light.position.set(...pos);
  return light;
};

function buildShop(scene, materials) {
  const { floor, steel, frame, brass, pale, warm, dark, teal, rust } = materials;
  const shell = new THREE.Group();
  const block = (...args) => mesh(shell, cube, ...args);
  block(floor, 0, -.18, .2, 30, .32, 26);
  block(steel, 0, 4.42, -7.4, 28, 8.8, .4);
  block(frame, -13.8, 4, -2.8, .34, 8, 9.7);
  block(frame, 13.8, 4, -4, .34, 8, 7);
  block(dark, 0, .32, -7.15, 28, .59, .17);
  block(dark, 0, 8.53, -4.1, 28, .47, 6.2);
  block(frame, 0, 4.65, -7.16, 28, .35, .23);
  for (const x of [-12.6, -6.2, .2, 6.6, 13]) {
    block(frame, x, 4.11, -6.97, .30, 8.18, .74);
    block(frame, x, 8.10, -3.52, .37, .32, 7.12);
    if (x === 13) continue;
    block(dark, x + 2.93, 6.83, -7.11, 5.41, 1.54, .18);
    for (const dx of [-1.72, 0, 1.72]) {
      block(teal, x + 2.93 + dx, 6.84, -6.99, 1.59, 1.31, .06);
      block(pale, x + 2.93 + dx, 7.43, -6.94, 1.58, .055, .04);
    }
  }
  for (const z of [-5.8, -2.6, 1.05, 4.55, 8.05]) block(frame, 0, .002, z, 27, .008, .024);
  for (const x of [-12, -8, -4, 0, 4, 8, 12]) block(frame, x, .002, 1.1, .025, .008, 20);
  for (const x of [-5.2, 1.02]) {
    block(brass, x, .014, 1.3, .085, .018, 5.9);
    for (let i = 0; i < 7; i++) {
      const stripe = block(brass, x + (x < 0 ? -.18 : .18), .014, 3.9 - i * .76, .26, .019, .065);
      stripe.rotation.y = Math.PI / 4;
    }
  }
  for (const z of [-5.45, 3.45]) {
    block(brass, 0, 5.91, z, 26.5, .23, .31);
    block(frame, 0, 6.09, z, 27, .16, .52);
    block(pale, -2.0, 5.77, z + .17, 5.6, .084, .17);
    block(pale, 5.6, 5.77, z + .17, 6.1, .084, .17);
  }
  for (const x of [-10.9, 11.3]) {
    for (const z of [-5.45, 3.45]) {
      block(frame, x, 3, z, .42, 5.92, .40);
      block(brass, x, .63, z, .53, 1.2, .48);
    }
  }

  // 装配台、低矮维修台、吊挂工具墙。
  block(frame, BENCH.x, .49, BENCH.z, 4.34, .91, 2.16);
  block(steel, BENCH.x, 1.105, BENCH.z, 4.66, .23, 2.38);
  block(brass, BENCH.x, 1.05, BENCH.z + 1.19, 4.63, .10, .06);
  for (const dx of [-1.45, 1.45]) {
    block(dark, BENCH.x + dx, .47, BENCH.z + 1.09, .96, .49, .14);
    block(pale, BENCH.x + dx, .58, BENCH.z + 1.18, .42, .055, .07);
  }
  block(teal, -3.62, 1.31, 1.22, .88, .14, .62);
  block(dark, -.53, 1.48, .32, .82, .52, .17);
  block(pale, -.53, 1.52, .416, .67, .29, .027);
  for (const x of [-3.76, -3.43, -.33]) block(brass, x, 1.28, 1.80, .19, .1, .43);

  block(frame, -5.7, 1.08, -5.45, 5.5, .24, 1.58);
  for (const x of [-8.18, -3.22]) block(frame, x, .56, -5.45, .2, 1.12, 1.36);
  block(dark, -5.7, 2.65, -6.74, 5.51, 2.41, .18);
  for (let i = 0; i < 14; i++) {
    const x = -8.13 + i * .37, y = 3.14 - i % 3 * .28;
    block(steel, x, y, -6.61, .12, .54, .095).rotation.z = i % 2 ? .26 : -.17;
    block(i % 3 ? brass : pale, x + .04, y - .18, -6.55, .14, .26, .076);
  }
  for (let i = 0; i < 5; i++) block(i % 2 ? teal : rust, -7.63 + i * .92, 1.38, -5.84, .76, .37, .54);

  // 零件架用不同组合的箱体与金属坯件表现库存。
  for (const y of [.42, 1.45, 2.48, 3.53]) block(steel, -9.05, y, -1.94, 3.21, .14, 1.47);
  for (const x of [-10.62, -7.48]) for (const z of [-2.64, -1.22]) block(frame, x, 1.82, z, .115, 3.62, .13);
  for (let i = 0; i < 9; i++) {
    const x = -10.03 + (i % 3) * .96, y = .73 + Math.floor(i / 3) * 1.03;
    block([rust, teal, steel][i % 3], x, y, -1.99, .72, .45, .87);
    block(brass, x, y + .073, -1.53, .26, .077, .04);
  }

  // 两排上线位保留空底座，机器数量只随真实上线增加。
  block(dark, 5.18, 2.73, -4.79, 8.25, 4.11, .18);
  for (const y of RACK_Y) {
    block(frame, 5.18, y - .145, RACK_Z, 8.59, .29, 1.7);
    block(pale, 5.18, y - .125, RACK_Z + .87, 8.46, .042, .044);
    for (let i = 0; i < 4; i++) {
      block(steel, RACK_X + i * RACK_STEP, y + .015, RACK_Z, 1.49, .032, 1.19);
      block(teal, RACK_X + i * RACK_STEP, y - .08, RACK_Z + .89, .29, .061, .048);
    }
  }
  for (const x of [.97, 3.14, 5.17, 7.22, 9.46]) {
    block(steel, x, 2.48, RACK_Z + .85, .12, 4.93, .17);
  }
  for (const x of [10.22, 11.28, 12.34]) {
    block(frame, x, 1.02, -5.50, .94, 2.04, .85);
    block(brass, x, 1.03, -5.04, .061, .46, .06);
    block(teal, x, 1.74, -5.04, .54, .18, .06);
  }
  block(steel, 7.68, 1.03, 5.3, 2.55, .23, 1.10);
  for (const x of [6.58, 8.78]) block(frame, x, .47, 5.3, .16, .95, .97);
  block(rust, 8.12, 1.33, 5.31, .74, .37, .52);
  block(pale, 8.12, 1.39, 5.59, .34, .11, .042);

  // 工位上方吊灯与铭牌分配冷暖光，主照明留在装配台。
  for (const x of [-9.1, -1.8, 5.35, 10.5]) {
    block(frame, x, 5.25, -.1, 2.52, .22, .72);
    block(x < 1 ? warm : pale, x, 5.10, -.06, 2.26, .085, .56);
    block(frame, x, 5.62, -.1, .045, .63, .042);
  }
  // 壳体采用独立合批几何，避免把动态设备和可点部件并入静态网格。
  bake(shell);
  scene.add(shell);
  for (const [name, width, x, y, z] of [
    ['workshopParts', 2.69, -9.05, 3.87, -1.24],
    // 招牌挂在货架立柱前面，避免默认机位被中间立柱挡住。
    ['workshopRack', 3.4, 5.2, 4.45, -2.55],
    ['workshopBench', 2.45, BENCH.x, .79, BENCH.z + 1.17],
  ]) {
    sign(scene, width, .43, x, y, z, { fill: '#15272a', border: '#608a83', ink: '#d7f3e7', size: 127 })
      .paint(() => t(name));
  }
  return sign(scene, 4.35, .61, -1.9, 4.57, -1.92,
    { fill: '#201c16', border: '#9a7955', ink: '#f9c988', size: 122 });
}

function machine(scene, materials, outlineGeometry) {
  const root = new THREE.Group();
  scene.add(root);
  const { frame, steel, dark, pale, teal, brass } = materials;
  const part = (...args) => mesh(root, cube, ...args);
  part(dark, 0, .10, 0, 1.53, .18, 1.14);
  const body = part(steel, 0, .59, 0, 1.38, .87, .96);
  part(frame, 0, .64, .5, 1.17, .72, .095);
  part(teal, -.225, .73, .555, .63, .27, .027);
  const lamp = part(pale.clone(), -.225, .77, .573, .51, .068, .035);
  part(brass, .37, .81, .558, .22, .20, .045);
  part(dark, .37, .81, .592, .091, .074, .022);
  for (let i = 0; i < 3; i++) part(dark, .38, .43 + i * .065, .562, .26, .025, .02);
  const lid = part(teal, 0, 1.06, 0, 1.42, .17, 1.03);
  for (const x of [-.51, .51]) part(brass, x, 1.125, 0, .09, .06, .81);
  const outline = new THREE.LineSegments(outlineGeometry, new THREE.LineBasicMaterial({ color: '#9affdc', transparent: true, depthWrite: false }));
  outline.position.y = .63;
  outline.scale.set(1.57, 1.14, 1.17);
  outline.visible = false;
  root.add(outline);
  root.visible = false;
  return { root, body, lid, lamp, outline, event: undefined, pulse: 0 };
}

function crane(scene, materials) {
  const { brass, frame, dark } = materials;
  const beam = new THREE.Group(), sled = new THREE.Group(), payload = new THREE.Group();
  scene.add(beam);
  beam.add(sled);
  mesh(beam, cube, brass, 0, 5.51, -1, .42, .34, 9.35);
  mesh(beam, cube, frame, 0, 5.33, -1, .33, .085, 9.41);
  mesh(sled, cube, brass, 0, 5.12, 0, .92, .41, .76);
  const cable = mesh(sled, cube, dark, 0, 4.85, 0, .043, 1, .05);
  sled.add(payload);
  mesh(payload, cube, brass, 0, .06, 0, .43, .14, .35);
  const part = mesh(payload, cube, materials.teal, 0, -.25, 0, .79, .45, .63);
  const socket = mesh(payload, cube, materials.brass, 0, -.25, 0, .60, .36, .54);
  return {
    place(x, z, height, carrying, replacement = false) {
      beam.position.x = x;
      sled.position.z = z;
      cable.scale.y = 4.93 - height;
      cable.position.y = (height + 4.93) / 2;
      payload.position.y = height;
      part.visible = carrying && !replacement;
      socket.visible = carrying && replacement;
    },
  };
}

export function createInterior({ engine, showDetail }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#192b31');
  scene.fog = new THREE.Fog('#263940', 22, 60);
  addInteriorLights(scene);
  scene.add(point('#ffc18c', 86, [-2.0, 5.25, 1.1]), point('#aee7df', 91, [5.5, 5.45, -2.1]),
    point('#ffd0a1', 53, [-9.5, 3.55, -3.45]), point('#ccf4ef', 28, [6.9, 4.45, 6.5]));
  const camera = new THREE.PerspectiveCamera(49, 1, .12, 85);
  camera.position.set(5.6, 7.4, 19.1);
  camera.lookAt(4.42, 2.43, -1);
  const grade = { ...VENUE_GRADE, exposure: 1.16, bloom: [.32, .40, .83], vig: .37 };
  const materials = {
    floor: surface('#40535a', { roughness: .64 }), steel: surface('#64868a', { metalness: .28 }),
    frame: surface('#334952'), dark: surface('#202d36'), teal: surface('#447c80', { metalness: .18 }),
    brass: surface('#c18c44'), rust: surface('#986347'), pale: lit('#a6e6d9'), warm: lit('#ffcc8a'),
  };
  const board = buildShop(scene, materials);
  const gantry = crane(scene, materials);
  const outline = new THREE.EdgesGeometry(cube);
  const racks = Array.from({ length: RACK_CAPACITY }, () => machine(scene, materials, outline));
  const bench = machine(scene, materials, outline);
  const oldModule = mesh(scene, cube, materials.rust, BENCH.x, 2.26, BENCH.z, .53, .24, .53);
  oldModule.visible = false;
  const demo = machine(scene, materials, outline);
  demo.root.position.set(7.21, 1.15, 5.27);
  demo.root.scale.setScalar(.61);
  demo.root.visible = true;
  const workers = ['#ce9c56', '#798c79'].map((clothing, index) => {
    const worker = createWorker({ clothing, helmet: '#d8ae78', seed: 42 + index, lowPoly: true });
    worker.root.scale.setScalar(1.27);
    scene.add(worker.root);
    worker.root.visible = false;
    return worker;
  });
  const key = new THREE.Group();
  key.add(new THREE.Mesh(new THREE.TorusGeometry(.20, .047, 7, 14), materials.warm));
  mesh(key, cube, materials.warm, .35, 0, 0, .45, .07, .08);
  mesh(key, cube, materials.warm, .49, -.074, 0, .07, .15, .07);
  scene.add(key);
  key.visible = false;

  const sparks = sparkField(scene, 120);
  const weld = createGlow('#8ee8ff', { size: 1.75, opacity: .0 });
  weld.position.set(6.90, 1.91, 5.74);
  scene.add(weld);
  const jobs = [];
  let state, current, age = 0, clock = 0, nextSpark = 0, idle = false, installed = 0;
  let phase = 'workshopIdle', listening, hover, welding, suspended = true;
  const focusPoints = [
    new THREE.Vector3(-10.7, 3.87, -1.24), new THREE.Vector3(-4.2, 2.5, 2.5),
    new THREE.Vector3(9.5, 4.9, -3.1), new THREE.Vector3(9.5, 3.3, -2.7),
  ];
  const projected = new THREE.Vector3();
  const leftHand = new THREE.Vector3(), rightHand = new THREE.Vector3();
  const ambient = createAmbient({ scene, seed: 345, minimum: 4,
    actors: [
      { uniform: true, scale: 1.42, loop: [{ at: [-7.25, 0, -4.31], yaw: Math.PI, action: 'operate' }] },
      { uniform: true, scale: 1.42, loop: [{ at: [-9.36, 0, .01], yaw: Math.PI, action: 'inspect' }] },
      { uniform: true, scale: 1.41, loop: [{ at: [7.88, 0, 6.24], yaw: -2.36, action: 'operate' }] },
      { uniform: true, scale: 1.42, loop: [{ path: [[2.8, 0, -1.72], [6.4, 0, -1.69]] },
        { at: [6.4, 0, -1.69], yaw: Math.PI, action: 'inspect' }, { path: [[6.4, 0, -1.69], [2.8, 0, -1.72]] }] },
    ],
  });
  const canvas = engine.renderer.domElement;
  const interactive = [bench, ...racks];

  function refreshRack() {
    const pending = new Set([current, ...jobs].filter(event => event?.kind === LAUNCH).map(event => event.ref.tx));
    const display = state.rack.filter(event => !pending.has(event.ref.tx));
    const source = new Map(display.map(event => [event.ref.tx, event]));
    // 满架时沿既有槽位循环替换最旧的一台，其余机器留在原位。
    for (const event of display) {
      if (racks.some(item => item.event?.ref.tx === event.ref.tx)) continue;
      const slot = racks.find(item => !item.event || !source.has(item.event.ref.tx));
      if (slot) slot.event = event;
    }
    for (const [i, item] of racks.entries()) {
      item.event = source.get(item.event?.ref.tx);
      item.root.visible = !!item.event;
      item.root.position.copy(rackPosition(i));
      item.lamp.material.color.set(i % 3 === 0 ? '#ffd285' : '#83e6cc');
    }
    if (hover && !hover.event) setHover();
  }

  function setHover(item) {
    hover = item;
    canvas.style.cursor = item ? 'pointer' : '';
  }

  function animateMachine(item, dt) {
    item.pulse = Math.max(0, item.pulse - dt);
    item.outline.visible = item.root.visible && (hover === item || item.pulse > 0 || item === bench && age < .5);
    item.outline.material.color.set(item.pulse > 0 ? '#fff5c0' : '#74ffca');
    const bounce = Math.sin((item.pulse / .32) * Math.PI) * .115;
    item.root.scale.setScalar(1 + bounce);
  }

  function work(dt) {
    if (!current && jobs.length) {
      current = jobs.shift();
      age = 0;
      bench.event = current;
      bench.root.visible = true;
      bench.root.position.copy(BENCH);
    }
    if (!current) {
      phase = 'workshopIdle';
      gantry.place(-5.7 + Math.sin(clock * .39) * .34, -.1, 4.28 + Math.sin(clock * .8) * .12, false);
      return;
    }

    age += dt;
    const launch = current.kind === LAUNCH, upgrade = current.kind === UPGRADE;
    const duration = launch ? 6.4 : 4.5;
    const attach = ease(age, .25, launch ? 2.65 : 1.85);
    const powered = age >= (launch ? 3.22 : 2.42);
    const moving = launch && age >= 4.1;
    phase = moving ? 'workshopMove' : powered && launch ? 'workshopTest' : launch ? 'workshopAssembly' : current.kind;
    const x = THREE.MathUtils.lerp(launch ? -8.35 : -4.17, BENCH.x, attach);
    const height = THREE.MathUtils.lerp(4.31, 2.54, ease(age, .72, 2.8)) + 1.63 * ease(age, 3.0, 4.03);
    gantry.place(launch || upgrade ? x : -6, BENCH.z, launch || upgrade ? height : 4.3, (launch || upgrade) && age < 2.85, upgrade);
    oldModule.visible = upgrade && age < 2.02;
    if (oldModule.visible) {
      const remove = ease(age, .22, 2.02);
      oldModule.position.set(BENCH.x - 1.16 * remove, 2.24 + .46 * Math.sin(remove * Math.PI), BENCH.z + .62 * remove);
    }
    bench.lid.position.y = 1.06 + (powered ? 0 : .15 + .25 * (1 - attach));
    bench.lamp.material.color.set(powered ? '#bcffdc' : upgrade ? '#ffbd68' : '#467475');
    if (moving) {
      const destination = racks.findIndex(item => !item.event || !state.rack.some(event => event.ref.tx === item.event.ref.tx));
      const target = rackPosition(Math.max(0, destination));
      const transfer = (age - 4.1) / (duration - 4.1);
      if (transfer < .70) {
        bench.root.position.copy(BENCH).lerp(new THREE.Vector3(target.x, BENCH.y, target.z + 1.63), ease(transfer, 0, .70));
      } else {
        bench.root.position.set(target.x, THREE.MathUtils.lerp(BENCH.y, target.y, ease(transfer, .70, 1)),
          THREE.MathUtils.lerp(target.z + 1.63, target.z, ease(transfer, .70, 1)));
      }
    }
    for (const [i, worker] of workers.entries()) {
      const { root } = worker;
      root.visible = i === 0 || (!launch && !upgrade);
      if (!root.visible) continue;
      const side = i === 0 ? -1 : 1;
      root.position.copy(bench.root.position);
      root.position.y = 0;
      root.position.x += side * 1.1;
      root.position.z += .62;
      root.rotation.y = i === 0 ? 2.08 : -2.08;
      worker.update(dt, clock, moving ? 3.2 : 0);
      worker.ambientPose(moving ? 'push' : 'operate', clock + i * .2, dt);
      if (!launch && !upgrade) worker.reach(Math.sin(Math.PI * ease(age, .18, 4.24)), 1);
    }
    key.visible = !launch && !upgrade;
    if (key.visible) {
      workers[0].hand.getWorldPosition(leftHand);
      workers[1].hand.getWorldPosition(rightHand);
      const handoff = ease(age, .8, 3.45);
      key.position.copy(leftHand).lerp(rightHand, handoff);
      key.position.y += .1 + .29 * Math.sin(Math.PI * handoff);
      key.rotation.set(.23, age * 1.24, -.12);
    }
    if (age >= duration) {
      if (launch) installed++;
      clearJob();
      refreshRack();
    }
  }

  function clearJob() {
    current = undefined;
    bench.event = undefined;
    bench.root.visible = key.visible = oldModule.visible = false;
    for (const worker of workers) worker.root.visible = false;
    if (hover === bench) setHover();
  }

  function focusBounds() {
    const { left, width } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const xs = focusPoints.map(point => left + (projected.copy(point).project(camera).x + 1) * width / 2);
    return { left: Math.min(...xs), right: Math.max(...xs) };
  }

  function machinePoint() {
    const item = current ? bench : state?.rack.length ? racks.find(slot => slot.event?.ref.tx === state.rack.at(-1).ref.tx) : undefined;
    if (!item?.root.visible) return;
    item.body.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    const point = new THREE.Vector3().setFromMatrixPosition(item.body.matrixWorld).project(camera);
    const rect = canvas.getBoundingClientRect();
    return [rect.left + (point.x + 1) * rect.width / 2, rect.top + (1 - point.y) * rect.height / 2];
  }

  return {
    scene, camera, grade, ambient,
    setQuiet({ idle: value }) { idle = value; },
    apply(actions, next, { active }) {
      state = next;
      if (active) for (const event of actions) {
        if (event.animate === false || jobs.length + Number(!!current) >= MAX_QUEUE) continue;
        jobs.push(event);
      }
      refreshRack();
    },
    resume() {
      suspended = false;
      listening = pickMesh(canvas, camera,
        () => engine.transitioning || document.body.classList.contains('tv')
          ? [] : interactive.filter(item => item.root.visible && item.event).map(item => item.body),
        ({ object }) => {
          const item = interactive.find(item => item.body === object);
          item.pulse = .32;
          showDetail(item.event);
        },
        object => setHover(interactive.find(item => item.body === object)));
    },
    suspend() {
      suspended = true;
      listening?.();
      setHover();
      jobs.length = 0;
      clearJob();
      if (state) refreshRack();
    },
    update(dt) {
      if (suspended) return;
      clock += dt;
      work(dt);
      board.paint(t(phase));
      for (const item of interactive) animateMachine(item, dt);
      demo.lamp.material.color.setScalar(.60 + .38 * Math.sin(clock * 4) ** 2);
      welding = idle && !current && Math.sin(clock * 3.8) > -.2;
      weld.material.opacity = welding ? .38 + .40 * Math.sin(clock * 46) ** 2 : 0;
      if ((welding || current?.kind === LAUNCH && age > 2.62 && age < 3.51) && clock >= nextSpark) {
        nextSpark = clock + .095;
        const origin = welding ? weld.position.toArray() : [-1.94, 2.28, 1.51];
        for (let i = 0; i < 7; i++) sparks.emit(origin,
          [Math.cos(clock * 6 + i * 2.4) * (1.01 + i * .09), .7 + i * .13, Math.sin(i * 3.1 + clock) * .98],
          i % 3 ? '#f5ac55' : '#9bf0ff', clock);
      }
      sparks.update(clock * 1000);
    },
    stats: () => ({ activeKind: current?.kind, phase, quiet: idle && !current, queued: jobs.length, installed,
      rack: racks.filter(item => item.root.visible).length, focusBounds: focusBounds(), welding, machinePoint: machinePoint(), hovering: !!hover, sparks: sparks.total }),
    dispose() {
      listening?.();
      disposeMarket(scene);
    },
  };
}
