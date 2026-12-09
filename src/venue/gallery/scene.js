import { pickTarget } from '../interact.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { createAmbient, walk, work } from '../ambient.js';
import { eventKey } from '../hourly.js';
import { batch, cube, disposeMarket, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { createArtCache } from './art.js';
import { galleryRow, roomSeriesLabel, roomTitle } from './hud.js';
import { galleryInitial, galleryRooms, ROOM_LIMIT } from './rules.js';

const grade = { ...VENUE_GRADE, exposure: 1.11, bloom: [.36, .42, .87], vig: .44, contrast: 1.03 };
const clamp = THREE.MathUtils.clamp;
const ease = x => x * x * (3 - 2 * x);
const benchAt = [0, 0, 7.4];
const stepHeight = .58;
const duration = { take: 850, walk: 2200, hang: 1100, lit: 670, return: 2000 };

function pool(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, '#00000000');
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function buildRooms(scene) {
  const panel = new THREE.PlaneGeometry(), cans = new THREE.CylinderGeometry(.105, .14, .32, 10);
  const wall = surface('#362c35');
  const trim = surface('#513b32', { roughness: .38, metalness: .46 });
  const dark = surface('#161b24');
  const walnut = surface('#725145');
  const gold = lit('#b68a66');
  const lamp = lit('#ffdfab');
  const wallWash = canvasTexture(320, 256, (ctx, w, h) => {
    for (let i = 0; i < 4; i++) pool(ctx, 49 + i * 74, 80, 56, 152, '#f1b089b3');
    ctx.fillStyle = '#161522';
    ctx.fillRect(0, h - 6, w, 6);
  }).texture;
  const wash = new THREE.MeshBasicMaterial({ map: wallWash, transparent: true, depthWrite: false });
  const floorArt = canvasTexture(768, 640, (ctx, w, h) => {
    ctx.fillStyle = '#25242c';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 38) for (let y = 0; y < h; y += 64) {
      const tint = ((x * 17 + y * 19) % 19) + 27;
      ctx.fillStyle = `rgb(${tint},${tint - 1},${tint + 4})`;
      ctx.fillRect(x, y, 37, 63);
    }
    // 用地面贴图绘制灯带的柔和反光。
    for (let i = 0; i < 5; i++) pool(ctx, 123 + i * 130, 166 + (i - 2) ** 2 * 26, 82, 124, '#a16a4f94');
    pool(ctx, 388, 399, 147, 107, '#74627648');
    ctx.strokeStyle = '#8c65504d';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 53, w - 84, h - 106);
  }).texture;
  const floor = mesh(scene, panel, new THREE.MeshBasicMaterial({ map: floorArt }), 0, 0, 1.8, 38, 30);
  floor.rotation.x = -Math.PI / 2;
  const upper = surface('#292738', { emissive: '#332938', emissiveIntensity: .23 });
  mesh(scene, cube, upper, 0, 4.8, -9.8, 36.7, 9.6, .3);
  mesh(scene, cube, dark, 0, 8.9, -6.4, 36.7, .24, 7.2);
  for (const y of [6.72, 8.09]) mesh(scene, cube, trim, 0, y, -9.53, 36.7, .055, .12);
  for (const x of [-17.7, 17.7]) {
    mesh(scene, cube, dark, x, 2.65, 1.6, .34, 5.3, 22);
    mesh(scene, cube, gold, x * .998, .16, 1.6, .04, .034, 22);
  }

  function easel(root, x, z, width, height) {
    mesh(root, cube, trim, x, height - .09, z, width, .19, .56);
    for (const side of [-1, 1]) mesh(root, cube, dark, x + width * .37 * side, height * .4, z, .13, height * .8, .43);
  }

  easel(scene, benchAt[0], benchAt[2] - .7, 2, .73);
  const frames = batch(scene, cube, trim, 5 * ROOM_LIMIT);
  const mattes = batch(scene, panel, gold, 5 * ROOM_LIMIT);
  const emptyBacks = batch(scene, panel, lit('#2e252b'), 5 * ROOM_LIMIT);
  const rooms = Array.from({ length: 5 }, (_, i) => {
    const axis = i - 2;
    const room = new THREE.Group();
    room.position.set(axis * 6.18, 0, -8.1 + axis ** 2 * 1.18);
    room.rotation.y = -axis * .32;
    scene.add(room);
    mesh(room, cube, wall, 0, 2.62, -.27, 6.25, 5.24, .5);
    mesh(room, cube, upper, 0, 5.79, -.31, 6.28, 1.10, .44);
    mesh(room, cube, trim, 0, 6.31, .07, 6.28, .11, .78);
    mesh(room, panel, wash, 0, 2.54, .004, 6.22, 4.96);
    mesh(room, cube, trim, 0, 5.13, .25, 6.28, .25, 1.48);
    mesh(room, cube, trim, 0, .16, .10, 6.25, .31, .21);
    mesh(room, cube, gold, 0, 4.93, .48, 6.12, .039, .14);
    for (const x of [-3.06, 3.06]) mesh(room, cube, dark, x, 2.58, .09, .12, 5.04, .30);
    // 标题放到灯带上方的独立额板，避免灯罩和高光盖住笔画。
    const nameplate = sign(room, 5.94, .96, 0, 5.78, .12,
      { fill: '#211a23', ink: '#f7d6a3', border: '#866448', size: 172, aspectCorrect: true });
    nameplate.face.material.toneMapped = false;
    easel(room, .63, 2.97, 2.03, .55);
    mesh(room, cube, walnut, .63, .57, 2.97, 2.13, .075, .61);
    const slots = Array.from({ length: ROOM_LIMIT }, (_, slot) => {
      const x = -2.11 + slot % 4 * 1.41, y = slot < 4 ? 3.18 : 1.64;
      if (slot < 4) {
        mesh(room, cans, dark, x, 4.91, .63).rotation.x = -.52;
        mesh(room, panel, lamp, x, 4.77, .70, .20, .074);
      }
      return mesh(room, panel, lit('#fff8ec'), x, y, .163, .89, 1.1125);
    });
    return { room, nameplate, slots };
  });

  // 射灯在挂妥时打亮新作，平时由各厅固定暖光照明。
  const spot = new THREE.SpotLight('#ffe3bc', 0, 8, .34, .7, 1.3);
  scene.add(spot, spot.target);
  const rim = mesh(scene, panel, lamp, 0, 0, 0, .959, 1.201);
  rim.visible = false;
  const carrier = new THREE.Group();
  scene.add(carrier);
  mesh(carrier, cube, trim, 0, 0, 0, 1.04, 1.295, .15);
  mesh(carrier, panel, gold, 0, 0, .079, .958, 1.20);
  const carriedArt = mesh(carrier, panel, lit('#fff4e3'), 0, 0, .083, .89, 1.1125);
  const step = mesh(scene, cube, walnut, 0, 0, 0, .88, stepHeight, .74);
  step.visible = carrier.visible = false;
  scene.updateMatrixWorld(true);
  return { rooms, spot, rim, step, carrier, carriedArt, frames, mattes, emptyBacks };
}

function blendAt(from, to, x) {
  return from.map((value, index) => THREE.MathUtils.lerp(value, to[index], ease(clamp(x, 0, 1))));
}

export function createInterior({ engine, showDetail, markTransaction }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#171622');
  // 将主体对准抽屉左侧的可用区域。
  const camera = new THREE.PerspectiveCamera(55, 1, .1, 90);
  camera.position.set(6.7, 7.9, 27);
  camera.lookAt(6.7, 2.6, -2.5);
  scene.add(new THREE.HemisphereLight('#ffe0c8', '#564653', 1.76));
  const fill = new THREE.DirectionalLight('#c6d6f6', 1.25);
  fill.position.set(-3, 9, 7);
  scene.add(fill);

  const { rooms, carrier, carriedArt, spot, rim, step, frames, mattes, emptyBacks } = buildRooms(scene);
  // 五面展墙的外角先从各展厅的局部坐标转到世界坐标。
  const focusPoints = rooms.flatMap(({ room }) => [-3.14, 3.14].flatMap(x =>
    [0, 6.365].flatMap(y => [-.53, .99].map(z => room.localToWorld(new THREE.Vector3(x, y, z))))));
  const projected = new THREE.Vector3();
  function focusBounds() {
    const canvas = engine.renderer?.domElement;
    if (!canvas) return null;
    const { left, width } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const xs = focusPoints.map(point => left + (projected.copy(point).project(camera).x + 1) * width / 2);
    return { left: Math.min(...xs), right: Math.max(...xs) };
  }
  const cache = createArtCache();
  const queue = [];
  const world = new THREE.Vector3(), marker = new THREE.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let state = galleryInitial, exhibits = galleryRooms(state), current, phase = 'idle', hung = 0;
  let pose = { at: benchAt, yaw: Math.PI / 2, action: 'wait' };
  const visitors = rooms.flatMap(({ room }, index) => {
    // 长凳两侧各留一条通道。观众由前廊入内，在低排画框前停留。
    const worldAt = (x, z) => room.localToWorld(new THREE.Vector3(x, 0, z)).toArray();
    return [-1, 1].map((side, lane) => {
      const edge = side < 0 ? -2.0 : 2.32;
      const front = worldAt(edge, 5.65 + lane * .52);
      const promenade = lane ? [[front[0] - 1.8, 0, 3.6]] : [];
      const aisle = worldAt(edge, 2.12);
      const exhibit = worldAt(edge * .69, 1.45);
      return { scale: 1.23, phase: (index * .33 + lane * .47) % 1, pace: 1.02 + lane * .14,
        appearance: { hairStyle: (index + lane) % 5 },
        loop: [walk(...promenade, front, aisle, exhibit), work('wait', exhibit, Math.PI / 2 + room.rotation.y, [2.4, 4.2]),
          walk(exhibit, aisle, front, ...promenade), work('wait', promenade[0] ?? front, room.rotation.y - side * 1.2, [1.2, 2.2])],
      };
    });
  });
  const ambient = createAmbient({
    scene, seed: 219, minimum: visitors.length + 1, recent: () => state.recent,
    actors: [
      { pose: () => pose, carrying: () => phase === 'walk', appearance: { clothing: '#a2583c', faceDetails: true }, scale: 1.07 },
      ...visitors,
    ],
  });

  function setMap(object, work) {
    const map = work ? cache.get(work.series, work.tokenId) : null;
    if (object.material.map !== map) {
      if (Boolean(object.material.map) !== Boolean(map)) object.material.needsUpdate = true;
      object.material.map = map;
    }
  }

  function paint() {
    const active = current && phase !== 'return' ? current : undefined;
    cache.retain([...exhibits.flatMap(room => room.works), ...(active ? [active.work] : [])]);
    setMap(carriedArt, active?.work);
    frames.count = mattes.count = emptyBacks.count = 0;
    rooms.forEach(({ room, nameplate, slots }, index) => {
      const exhibit = exhibits[index];
      const { series, works, continued } = exhibit;
      nameplate.paint(roomTitle(index) + (series ? ' / ' + roomSeriesLabel(exhibit) : ''));
      const hangingHere = active?.index === index && !continued;
      const show = hangingHere
        ? [phase === 'lit' ? active.work : undefined, ...works.filter(work => eventKey(work) !== eventKey(active.work))]
        : works;
      slots.forEach((art, slot) => {
        const work = show[slot];
        art.visible = Boolean(work);
        art.userData.work = work;
        art.material.color.set(0xfff8ec).multiplyScalar(hangingHere && phase === 'lit' && slot === 0 ? 1.26 : 1.10);
        setMap(art, work);
        const { x, y } = art.position, yaw = room.rotation.y;
        room.localToWorld(world.set(x, y, .080));
        instance(frames, frames.count, world.x, world.y, world.z, 1.04, 1.295, .15, work ? 0xffffff : 0xb0a098, yaw);
        room.localToWorld(world.set(x, y, .159));
        instance(mattes, mattes.count, world.x, world.y, world.z, .958, 1.20, 1, work ? 0xffffff : 0x968371, yaw);
        if (!work) {
          room.localToWorld(world.copy(art.position));
          instance(emptyBacks, emptyBacks.count, world.x, world.y, world.z, .89, 1.1125, 1, undefined, yaw);
        }
      });
    });
  }

  function next(now) {
    const work = queue.shift();
    if (!work) return;
    let index = exhibits.findIndex(room => room.series === work.series && !room.continued);
    if (index < 0) index = 4;
    const { room, slots } = rooms[index];
    const wall = slots[0].position;
    const end = room.localToWorld(world.set(wall.x, 0, 1.1)).toArray();
    const target = room.localToWorld(world.set(wall.x, wall.y, wall.z + .13)).toArray();
    const yaw = Math.atan2(benchAt[2] - end[2], end[0] - benchAt[0]);
    current = { work, index, end, target, yaw, at: now };
    phase = 'take';
    spot.position.copy(room.localToWorld(world.set(wall.x, 4.79, 1.42)));
    spot.target.position.set(...target);
    rim.position.copy(room.localToWorld(world.copy(wall))).add(world.set(0, 0, -.002));
    rim.rotation.y = step.rotation.y = room.rotation.y;
    step.position.set(end[0], stepHeight / 2, end[2]);
    step.visible = true;
    current.row = galleryRow(work);
    paint();
  }

  function clear() {
    queue.length = 0;
    current = undefined;
    phase = 'idle';
    pose = { at: benchAt, yaw: Math.PI / 2, action: 'wait' };
    carrier.visible = rim.visible = step.visible = false;
    spot.intensity = 0;
  }

  function update() {
    if (!current) return;
    const now = performance.now(), span = reduced.matches ? 70 : duration[phase];
    const progress = clamp((now - current.at) / span, 0, 1);
    const { index, end, target, yaw } = current;
    let at = benchAt, carry, facing = yaw, action = 'carry', reach = 0;
    const facingWall = Math.PI / 2 + rooms[index].room.rotation.y;

    if (phase === 'take') {
      action = 'operate';
      reach = Math.sin(progress * Math.PI) * .64;
      carry = [benchAt[0] + .33, .81 + .63 * ease(progress), benchAt[2] - .58];
    } else if (phase === 'walk') {
      at = blendAt(benchAt, end, progress);
      action = 'walk';
      carry = [at[0] + .33, 1.44 + .045 * Math.sin(progress * 29), at[2] - .58];
    } else if (phase === 'hang') {
      at = [end[0], stepHeight * ease(clamp(progress * 3, 0, 1)), end[2]];
      facing = facingWall;
      reach = ease(progress);
      carry = blendAt([end[0] + .33, 1.44, end[2] - .58], target, progress);
    } else if (phase === 'lit') {
      at = [end[0], stepHeight, end[2]];
      facing = facingWall;
      action = 'wait';
      spot.intensity = 12 * (1 - progress * .52);
      markTransaction(current.row, marker.set(...target), 30, .6);
    } else {
      at = blendAt([end[0], stepHeight, end[2]], benchAt, progress);
      at[1] = stepHeight * (1 - ease(clamp(progress * 4, 0, 1)));
      facing = yaw + Math.PI;
      action = 'walk';
    }
    pose = { at, yaw: facing, action, reach, speed: 2.15 };
    carrier.visible = Boolean(carry);
    if (carry) {
      carrier.position.set(...carry);
      carrier.rotation.y = rooms[index].room.rotation.y * (phase === 'hang' ? 1 : phase === 'walk' ? ease(progress) : 0);
    }
    if (progress < 1) return;
    const nextPhase = { take: 'walk', walk: 'hang', hang: 'lit', lit: 'return' }[phase];
    phase = nextPhase ?? 'idle';
    current.at = now;
    if (phase === 'lit') {
      carrier.visible = false;
      rim.visible = true;
      spot.intensity = 12;
      hung++;
      paint();
      bus.emit('market:sound', { place: 'gallery', kind: 'galleryHang' });
    } else if (phase === 'return') {
      rim.visible = false;
      spot.intensity = 0;
      paint();
    } else if (phase === 'idle') {
      step.visible = false;
      current = undefined;
      next(now);
    }
  }

  return {
    scene, camera, ambient, grade, update,
    apply(actions, nextState, { active } = {}) {
      if (nextState === state) return;
      if (nextState.start !== state.start) clear();
      state = nextState;
      exhibits = galleryRooms(state);
      if (active) {
        for (const work of actions) {
          if (work.animate === false || queue.length >= 6 + Number(!current)) continue;
          queue.push(work);
        }
        if (!current) next(performance.now());
      }
      paint();
    },
    localize: paint,
    interaction: {
      targets: () => rooms.flatMap(room => room.slots.filter(art => art.visible)),
      resolve: hit => pickTarget(hit, hit.object.userData.work),
      onSelect: ({ value }) => showDetail(galleryRow(value)),
    },
    suspend() {
      clear();
      paint();
    },
    stats: () => ({ focusBounds: focusBounds(), rooms: exhibits.map(room => room.works.length), emptyFrames: emptyBacks.count,
      queued: queue.length, phase, hung, textures: cache.size,
      activeTokenId: current?.work.tokenId }),
    dispose() {
      carriedArt.material.map = null;
      for (const { slots } of rooms) for (const art of slots) art.material.map = null;
      cache.dispose();
      disposeMarket(scene);
    },
  };
}
