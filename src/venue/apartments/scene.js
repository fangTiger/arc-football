import { cameraFollow } from '../camera-follow.js';
import { createAmbient, patrol, walk } from '../ambient.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { ZERO } from '../../config.js';
import { t } from '../../world/i18n-city.js';
import { batch, cube, disposeMarket, hash, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { COLUMNS, FLOORS, WINDOWS } from './rules.js';
import { buildStreet } from './street.js';

const pitch = { x: 2.48, y: 1.88 };
const base = 6.45;
const front = 5.45;
const buildingHeight = base + FLOORS * pitch.y;

function windowPosition(slot, vector = new THREE.Vector3()) {
  return vector.set((slot % COLUMNS - (COLUMNS - 1) / 2) * pitch.x, base + Math.floor(slot / COLUMNS) * pitch.y, front);
}

// 窗饰在同一张图里，由每扇窗的实例属性选择一格。
function windowMaterial() {
  const { texture } = canvasTexture(512, 128, ctx => {
    for (let style = 0; style < 4; style++) {
      ctx.save();
      ctx.translate(style * 128, 0);
      const light = ctx.createLinearGradient(0, 0, 0, 128);
      light.addColorStop(0, '#f4e1bb');
      light.addColorStop(1, '#fff3d7');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = ['#846f67', '#99948a', '#74615e', '#a68e77'][style];
      const drape = style % 2 ? 20 : 35;
      ctx.fillRect(0, 0, drape, 128);
      ctx.fillRect(128 - drape, 0, drape, 128);
      ctx.fillStyle = '#574948';
      if (style < 2) {
        for (let y = 12; y < 128; y += 13) ctx.fillRect(drape, y, 128 - drape * 2, 2);
      } else {
        const x = style === 2 ? 79 : 33;
        ctx.beginPath();
        ctx.arc(x, 72, 10, 0, Math.PI * 2);
        ctx.ellipse(x, 116, 17, 27, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  });
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float windowStyle; varying float vWindowStyle;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvWindowStyle = windowStyle;');
    shader.fragmentShader = 'varying float vWindowStyle;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor *= texture2D(map, vec2((vMapUv.x * 0.98 + 0.01 + vWindowStyle) * 0.25, vMapUv.y));');
  };
  return material;
}

function windowHalos(scene) {
  const art = canvasTexture(96, 96, (ctx, w) => {
    const glow = ctx.createRadialGradient(w / 2, w / 2, w * .07, w / 2, w / 2, w / 2);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(.47, 'rgba(255,255,255,.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, w);
  });
  const halos = batch(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: art.texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }), WINDOWS);
  halos.count = 0;
  halos.frustumCulled = false;
  return halos;
}

function building(scene) {
  const clay = surface('#5d6471', { roughness: .87 }), stone = surface('#546371'), concrete = surface('#8a8075'), metal = surface('#3b4a56');
  mesh(scene, cube, clay, 0, buildingHeight / 2, -2.35, 37.6, buildingHeight, 15.3);
  mesh(scene, cube, stone, -13.15, 41.4, -11.1, 16.7, 82, 11.3);
  mesh(scene, cube, clay, 9.2, 38.65, -10.2, 21.8, 77.3, 13.1);
  mesh(scene, cube, concrete, 0, 4.05, 5.18, 38, .73, 2.8);
  mesh(scene, cube, concrete, 0, buildingHeight + .12, -1.9, 39, 1.4, 16.8);
  mesh(scene, cube, stone, 0, buildingHeight + 1, -2.3, 36.5, .61, 14.8);
  const strips = batch(scene, cube, stone, COLUMNS + FLOORS);
  for (let col = 0; col < COLUMNS; col++) {
    instance(strips, col, (col - 7.5) * pitch.x, buildingHeight / 2 + 1.65, 5.22,
      col % 5 ? .175 : .39, buildingHeight - 2.6, .67, col % 5 ? '#96a2aa' : '#d0c4ae');
  }
  for (let floor = 0; floor < FLOORS; floor++) {
    instance(strips, COLUMNS + floor, 0, base + floor * pitch.y - .66, 5.42, 37.65, floor % 5 ? .074 : .14, .23);
  }

  const recess = batch(scene, cube, metal, WINDOWS);
  const glass = new THREE.PlaneGeometry();
  glass.setAttribute('windowStyle', new THREE.InstancedBufferAttribute(new Float32Array(WINDOWS), 1));
  const windows = batch(scene, glass, windowMaterial(), WINDOWS);
  windows.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const bars = batch(scene, cube, metal, WINDOWS * 3);
  const balconies = batch(scene, cube, stone, FLOORS * 6);
  const ac = batch(scene, cube, concrete, FLOORS * 5);
  const fan = batch(scene, new THREE.CylinderGeometry(.18, .18, .055, 22).rotateX(Math.PI / 2), metal, FLOORS * 5);
  const louvers = batch(scene, cube, metal, FLOORS * 5 * 3);
  const p = new THREE.Vector3();
  let deck = 0, air = 0;
  for (let i = 0; i < WINDOWS; i++) {
    const col = i % COLUMNS;
    const { x, y, z } = windowPosition(i, p);
    instance(recess, i, x, y, z, 1.8, 1.43, .22);
    instance(windows, i, x, y, z + .152, 1.64, 1.29, 1, '#182230');
    glass.attributes.windowStyle.setX(i, hash(String(i)) % 4);
    instance(bars, i * 3, x, y, z + .179, .056, 1.29, .034);
    instance(bars, i * 3 + 1, x, y + .26, z + .181, 1.65, .038, .035);
    instance(bars, i * 3 + 2, x, y - .67, z + .2, 1.8, .082, .18);
    if (col % 5 === 0) {
      instance(balconies, deck++, x + .33, y - .59, z + .53, 2.12, .138, 1.21, '#b4b3a8');
      instance(balconies, deck++, x + .33, y - .32, z + 1.12, 2.1, .35, .068, '#778492');
    }
    if (col % 3 === 1) {
      instance(ac, air, x + .99, y - .29, z + .27, .49, .42, .37, '#cacab9');
      instance(fan, air, x + .99, y - .29, z + .475, 1, 1, 1, '#5b6c71');
      for (let j = 0; j < 3; j++) instance(louvers, air * 3 + j, x + .99, y - .37 + j * .08, z + .52, .39, .031, .036);
      air++;
    }
  }
  windows.instanceColor.setUsage(THREE.DynamicDrawUsage);

  for (const [i, x] of [-9, 10].entries()) {
    mesh(scene, new THREE.CylinderGeometry(2.23, 2.23, 3.15, 52), metal, x, buildingHeight + 3.24, 3.45);
    for (const y of [2, 3, 4.33]) {
      const ring = mesh(scene, new THREE.TorusGeometry(2.24, .068, 10, 54), concrete, x, buildingHeight + y, 3.45);
      ring.rotation.x = Math.PI / 2;
    }
    mesh(scene, new THREE.SphereGeometry(1, 38, 20, 0, Math.PI * 2, 0, Math.PI / 2), stone,
      x, buildingHeight + 4.8, 3.45, 2.29, .78, 2.29);
    const mast = mesh(scene, cube, metal, x + 4, buildingHeight + 3.5 + i, 3.24, .13, 6 + i * 2, .13);
    for (let j = 0; j < 4; j++) mesh(scene, cube, metal, mast.position.x, buildingHeight + 3.87 + j * .8, 3.24, 2.3 - j * .26, .085, .095);
    mesh(scene, new THREE.SphereGeometry(.14, 10, 8), lit('#ff6e54'), mast.position.x, buildingHeight + 6.55 + i * 2, 3.24);
  }
  return windows;
}

function lobby(scene) {
  const light = lit('#b78355'), beam = surface('#6c675a'), dark = surface('#292e36');
  mesh(scene, cube, dark, 0, 1.77, 5.11, 27, 3.44, .42);
  const panes = batch(scene, cube, light, 13), frames = batch(scene, cube, beam, 13);
  for (let i = 0; i < 13; i++) {
    const center = Math.abs(i - 6) < 2;
    if (!center) instance(panes, i, (i - 6) * 1.94, 1.83, 5.34, 1.8, 2.91, .1,
      ['#ffe5b8', '#a59379', '#f9c989'][i % 3]);
    else instance(panes, i, 0, -10, .1, .01, .01, .01);
    instance(frames, i, (i - 6.5) * 1.94, 1.83, 5.46, .11, 3.1, .17);
  }
  mesh(scene, cube, beam, 0, 3.5, 6.46, 8.7, .28, 3.07);
  mesh(scene, cube, dark, 0, 1.73, 5.09, 5.72, 3.4, 2.1);
  mesh(scene, cube, light, 0, 1.65, 6.17, 5.59, 3.17, .061);
  mesh(scene, cube, dark, 0, 1.56, 6.22, .13, 3.11, .076);
  for (const x of [-3.8, 3.8]) mesh(scene, cube, beam, x, 1.7, 7.65, .21, 3.4, .21);
  const name = sign(scene, 10.4, 1.3, 0, 4.28, 7.96, { fill: '#172a33', ink: '#fbe8ba', border: '#969171', size: 82 });
  return { name };
}

function skyline(scene) {
  const houses = batch(scene, cube, surface('#3c4a5e'), 24), lamps = batch(scene, cube, lit('#a09e8a'), 168);
  for (let i = 0; i < 24; i++) {
    const x = (i - 11.5) * 6.1, z = -22 - i % 3 * 3.8, height = 13 + (i * 11 % 19);
    instance(houses, i, x, height / 2, z, 6.03, height, 7, i % 4 ? '#9ba5b4' : '#76889a');
    for (let j = 0; j < 7; j++) instance(lamps, i * 7 + j, x + (j % 3 - 1) * 1.65, height - 2.3 - Math.floor(j / 3) * 2.15,
      z + 3.53, .79, .75, .03, j % 2 ? '#696f81' : '#e1c58e');
  }
}

export function createInterior({ markTransaction }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#293b52');
  scene.fog = new THREE.FogExp2('#34465c', .0031);
  const camera = new THREE.PerspectiveCamera(49, 1, .25, 240);
  const initial = new THREE.Vector3(2.5, 16.6, 55), look = new THREE.Vector3(0, 10, 8);
  camera.position.copy(initial);
  camera.lookAt(look);
  scene.add(new THREE.HemisphereLight('#b4ccef', '#514230', 2.08));
  const main = new THREE.DirectionalLight('#c2d8ed', 1.31);
  main.position.set(-24, 48, 31);
  scene.add(main);
  const streetLight = new THREE.PointLight('#ffd6a2', 75, 25, 1.5);
  streetLight.position.set(-2, 6, 11);
  scene.add(streetLight);
  skyline(scene);
  const windows = building(scene), halos = windowHalos(scene);
  const { name } = lobby(scene);
  const van = buildStreet(scene);
  const bay = sign(scene, 4.45, 1.04, -6.8, 2.2, 10.3, { fill: '#1b2c35', ink: '#e8d9ac', border: '#7a94a2', size: 79 });
  const vanSign = sign(van, 2.56, .78, -.72, 1.72, -.973, { fill: '#1b3b47', ink: '#fff0cc', border: '#c5af7e', size: 84 });
  vanSign.face.rotation.y = Math.PI;
  const paperArt = canvasTexture(640, 240);
  const paper = new THREE.Sprite(new THREE.SpriteMaterial({ map: paperArt.texture, depthWrite: false, depthTest: false, transparent: true, fog: false }));
  paper.visible = false;
  paper.renderOrder = 2;
  scene.add(paper);

  const dark = new THREE.Color('#17222e'), warm = new THREE.Color('#a97c46');
  const porch = new THREE.Color('#8b7353');
  const schedule = Array.from({ length: WINDOWS }, (_, slot) => {
    const seed = hash('background-window:' + slot);
    return { period: 33 + (seed % 35), phase: ((seed >>> 10) % 1000) / 1000 };
  });
  const residents = new Map(), flashes = new Map(), arriving = new Map();
  const success = new THREE.Color('#ffe2a2').multiplyScalar(2.5), failure = new THREE.Color('#ff3c2a').multiplyScalar(2.3);
  const pending = [], moveIns = [];
  const colour = new THREE.Color(), haloTint = new THREE.Color(), p = new THREE.Vector3();
  const goal = new THREE.Vector3(), aim = new THREE.Vector3();
  const cameraTarget = look.clone();
  let now = performance.now(), last, follow, nextWave = 0, move, notice, nextFade = 0;

  let recent = [];
  const ambient = createAmbient({ scene, seed: 203, baseline: 16, minimum: 8, minimumTraffic: 6, recent: () => recent,
    actors: [
      { uniform: true, loop: patrol([-2.92, .18, 7.3], [-.1, .18, 7.35], [2.92, .18, 7.3]) },
      ...Array.from({ length: 7 }, (_, i) => {
        const z = i % 2 ? 8.55 : 9.46;
        const x = (i - 3) * 4.25;
        return { phase: .1 + (i % 4) * .22, speed: 1.22, scale: 1.11,
          loop: patrol([x - 1.68, .18, z], [x + 1.68, .18, z]) };
      }),
      ...Array.from({ length: 6 }, (_, i) => {
        const side = i % 2 ? 1 : -1, z = i % 2 ? 25.6 : 20.8;
        const edge = i % 2 ? 29 : 35;
        return { prop: 'car', phase: (i >> 1) / 3 + (i % 2) * .16, pace: 6.8, scale: 1.2, wrap: true, loop: [
          walk([side * edge, -.025, z], [-side * edge, -.025, z]),
        ] };
      }),
    ],
  });

  function warmth(slot, wallTime) {
    const resident = residents.get(slot);
    if (!resident || arriving.has(resident.sender)) return 0;
    return Math.min(1, Math.max(0, 1 - (wallTime - resident.at) / 600_000));
  }

  function baseTint(slot, wallTime) {
    const { period, phase } = schedule[slot];
    const u = (wallTime / (period * 1000) + phase) % 1;
    // 每户错峰开灯，亮度低于链上操作的闪窗，且从不绘制光晕。
    const light = THREE.MathUtils.smoothstep(u, 0, .025) * (1 - THREE.MathUtils.smoothstep(u, .39, .42));
    return colour.copy(dark).lerp(porch, light).lerp(warm, warmth(slot, wallTime) * .67);
  }

  function lightWindow(action, type) {
    const red = type === 'operation' && !action.success;
    const { slot, sender } = action;
    flashes.set(slot, { at: now, red, sender, action });
    last = { slot, success: !red, until: now + 6300 };
    const distance = camera.position.distanceToSquared(windowPosition(slot, p));
    if (!follow || follow.at !== now || distance < follow.distance) {
      follow = { slot, sender, at: now, distance, until: last.until };
    }
    bus.emit('market:sound', { place: 'apartments', kind: 'switch' });
    if (type === 'operation' && action.paymaster !== ZERO) notice = { slot, sender, at: now };
  }

  function updateStreet() {
    if (!move && moveIns.length) move = { action: moveIns.shift(), start: now, arrived: false };
    van.visible = !!move;
    if (!move) return;
    const age = (now - move.start) / 1000;
    if (age < 2.5) {
      const drive = Math.max(0, 1 - age / 2.5);
      van.position.set(24 * drive ** 1.6 - 1.8, .06, 15.15);
      van.rotation.y = Math.PI;
    } else {
      if (!move.arrived) {
        move.arrived = true;
        const { slot, sender } = move.action;
        const delayed = arriving.get(sender) ?? [];
        arriving.delete(sender);
        if (residents.get(slot)?.sender === sender) {
          lightWindow(move.action, 'deploy');
          pending.push(...delayed);
          if (delayed.length) nextWave = now + 850;
        }
      }
      van.position.x = -1.8 - Math.max(0, age - 5.3) ** 2 * 14;
    }
    if (age > 6.8) move = null;
  }

  function updateWindows() {
    if (pending.length && now >= nextWave) {
      // 每波最多四扇窗。同一扇窗的前一次表现结束后，再播放下一次。
      let litCount = 0;
      for (let i = 0; i < pending.length && litCount < 4;) {
        const { slot, sender } = pending[i];
        if (residents.get(slot)?.sender !== sender) {
          pending.splice(i, 1);
        } else if (flashes.has(slot) || arriving.has(sender)) {
          i++;
        } else {
          lightWindow(pending.splice(i, 1)[0], 'operation');
          litCount++;
        }
      }
      nextWave = now + (litCount ? 750 : 100);
    }
    const wallTime = Date.now();
    if (now >= nextFade) {
      for (let slot = 0; slot < WINDOWS; slot++) if (!flashes.has(slot)) windows.setColorAt(slot, baseTint(slot, wallTime));
      windows.instanceColor.needsUpdate = true;
      nextFade = now + 1000;
    }
    halos.count = 0;
    if (flashes.size) windows.instanceColor.needsUpdate = true;
    for (const [slot, flash] of flashes) {
      const age = now - flash.at;
      // 失败只闪三次。成功先保持三秒，随后平滑减弱。
      const pulse = flash.red
        ? (age < 1470 ? Math.sin(Math.PI * (age % 490) / 490) ** 2 : 0)
        : 1 - THREE.MathUtils.smoothstep(age, 3000, 4650);
      windows.setColorAt(slot, baseTint(slot, wallTime).lerp(flash.red ? failure : success, pulse));
      if (age >= (flash.red ? 1470 : 4650)) flashes.delete(slot);
      if (pulse > .01) {
        windowPosition(slot, p);
        haloTint.set(flash.red ? '#ff291b' : '#ffae54').multiplyScalar(pulse * .91);
        instance(halos, halos.count++, p.x, p.y, p.z + .25, 2.55, 2.05, 1, haloTint);
        markTransaction(flash.action, p, 56);
      }
    }
    paper.visible = !!notice && now - notice.at < 4000 && residents.get(notice.slot)?.sender === notice.sender;
    if (paper.visible) {
      const progress = (now - notice.at) / 4000;
      windowPosition(notice.slot, paper.position);
      const near = cameraFollow.get() && follow?.slot === notice.slot && follow.until > now;
      const width = near ? THREE.MathUtils.clamp(camera.position.distanceTo(paper.position) * .16, 5.1, 10.6) : 10.6;
      const side = paper.position.x > 8 ? -1 : 1;
      const rise = paper.position.y > 72 ? -1 : 1;
      paper.scale.set(width, width * .34, 1);
      paper.position.x += side * (width * .48 + progress * 1.75) * Math.min(1, progress * 12);
      paper.position.y += rise * (1.3 + progress * 3) * Math.min(1, progress * 12);
      paper.position.z += .38 + progress * 2.1;
      paper.material.opacity = Math.min(1, (1 - progress) * 2.8);
    }
  }

  function localize() {
    name.paint(t('aptLobby'));
    bay.paint(t('aptBay'));
    vanSign.paint(t('aptVan'));
    paperArt.redraw((ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f2ddae';
      ctx.fillRect(12, 20, w - 24, h - 63);
      ctx.beginPath();
      ctx.moveTo(38, h - 46);
      ctx.lineTo(38, h - 5);
      ctx.lineTo(102, h - 46);
      ctx.fill();
      ctx.fillStyle = '#251e15';
      ctx.font = '750 118px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t('aptSponsorNote'), w / 2, h * .44, w - 62);
    });
  }

  return {
    scene, camera, ambient, grade: { ...VENUE_GRADE, exposure: 1.08, vig: .54, bloom: [.25, .37, .86] },
    apply(actions, state, { active }) {
      recent = state.recent;
      if (!actions.length && residents.size === state.residents.size) return;
      residents.clear();
      state.activity.forEach((resident, slot) => residents.set(slot, resident));
      for (const [slot, flash] of flashes) if (residents.get(slot)?.sender !== flash.sender) flashes.delete(slot);
      if (follow && residents.get(follow.slot)?.sender !== follow.sender) follow = undefined;
      const animated = active ? actions.filter(action => action.animate !== false && residents.get(action.slot)?.sender === action.sender) : [];
      for (const action of animated) {
        if (action.type !== 'deploy' || arriving.has(action.sender)) continue;
        arriving.set(action.sender, []);
        moveIns.push(action);
      }
      for (const action of animated) {
        if (action.type === 'operation') (arriving.get(action.sender) ?? pending).push(action);
      }
      const wallTime = Date.now();
      for (let slot = 0; slot < WINDOWS; slot++) windows.setColorAt(slot, baseTint(slot, wallTime));
      windows.instanceColor.needsUpdate = true;
    },
    update(dt, time) {
      now = time;
      updateWindows();
      updateStreet();
      if (move && van.visible) markTransaction(move.action, van.position, 68, 1.6);
      goal.copy(initial);
      goal.x += Math.sin(time * .00035) * .85;
      goal.y += Math.cos(time * .00043) * .3;
      aim.copy(look);
      const following = cameraFollow.get() && follow && follow.until > now;
      if (following) {
        windowPosition(follow.slot, p);
        goal.set(p.x + .65, p.y - .45, 12.4);
        aim.copy(p);
      }
      const speed = 1 - Math.exp(-dt * (following ? 4.2 : 2.1));
      camera.position.lerp(goal, speed);
      cameraTarget.lerp(aim, speed);
      camera.lookAt(cameraTarget);
    },
    localize,
    suspend() {
      flashes.clear(); arriving.clear(); pending.length = 0; moveIns.length = 0; last = move = notice = follow = undefined;
      halos.count = 0;
      const wallTime = Date.now();
      for (let slot = 0; slot < WINDOWS; slot++) windows.setColorAt(slot, baseTint(slot, wallTime));
      windows.instanceColor.needsUpdate = true;
    },
    stats: () => ({ windows: WINDOWS, occupied: residents.size, flashing: [...flashes].map(([slot, { red }]) => ({ slot, red })),
      last, following: cameraFollow.get() && follow?.until > now ? follow.slot : null,
      warmWindows: [...residents.keys()].filter(slot => warmth(slot, Date.now()) > 0).length, sponsored: paper.visible, moving: move && { arrived: move.arrived, slot: move.action.slot, x: van.position.x } }),
    dispose() { disposeMarket(scene); },
  };
}
