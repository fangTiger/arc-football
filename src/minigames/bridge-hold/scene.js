import * as T from 'three';
import { createCoinSoldierGeometry, createCoinSoldierMaterial } from '../shared/u-teacher.js';
import { createRandom, formationCenter, formationSlot, formationSpacing, STEP, THREAT_LINE, LIMIT, VISIBLE_SOLDIERS, DAMAGE_LABEL_LIFE, SHIELD_LINE, createDamageLabels, gateVisibility, threatVignette, clamp, lerp, pool } from './rules.js';
import { gateNumber } from './copy.js';
import { dressNight } from '../shared/night-loader.js';

const BRIDGE_WIDTH = 15.6;
const GOLD = 0xffca75, CYAN = 0x5cebe4, PINK = 0xff537f;
const SIDES = [-1, 1];
const SHOT_LENGTHS = [.66, .49, .27, 1, .4];
const SHOT_COLORS = [0xffde50, 0x6defff, 0xff9857, 0xc9fdff, 0xefa7ff];
const NIGHT = 0x100e1c;
const HIDES = { scout: 0x120d1a, brute: 0x14141b, bomb: 0x1c1016, boss: 0x170f1b, whale: 0x171a28, crate: 0xb2753f };
const EYES = { scout: 0xff3b14, brute: 0xff4913, bomb: 0xff8a20, boss: 0xff3311, whale: 0x57bfff };
const BONE = 0xc6ad9a, MOUTH = 0xad210e;
const SCOUT_SCALE = 1.4, BRUTE_SCALE = 1.3, BOSS_SCALE = 2.08;
const WHALE_COLORS = { blue: 0x74bbff, white: 0xc5edff, gold: 0xffca75 };
const GATE_COLORS = { coins: 0x6ff1ba, rate: 0x67e5ff, damage: GOLD, pierce: 0xb9a1ff, spread: 0xf895f2 };

function nightBridge(add, seed) {
  const random = createRandom(seed);
  const river = add(new T.PlaneGeometry(880, 640), new T.MeshBasicMaterial({ color: 0x0b2140 }));
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -2.65, -132);
  const box = new T.BoxGeometry(1, 1, 1);
  const flat = new T.MeshBasicMaterial();
  const pieces = [], reflections = [], signs = [];
  const piece = (x, y, z, w, h, l, color) => pieces.push([x, y, z, w, h, l, color]);
  for (let side = -1; side <= 1; side += 2) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 24; i++) {
        const width = 2.6 + random() * 4.6, height = 3 + random() ** 2 * (22 + row * 8);
        const x = side * (18 + row * 17 + i * 5.8), z = -66 - row * 21 - random() * 11;
        const tint = [0x17243e, 0x202645, 0x172d4c, 0x262b49][i % 4];
        piece(x, height / 2 - 2.6, z, width, height, 5, tint);
        piece(x, height - 2.48, z, width * .65, .10, 3, i % 5 ? 0x416a85 : GOLD);
        if (i % 6 === 1) {
          const neon = row % 2 ? 0xa44370 : 0x32838e;
          signs.push([x + width * .22, height * .72 - 2.6, z + 2.56, .29, height * .22, .07, neon]);
          signs.push([x, height * .86 - 2.6, z + 2.57, width * .57, .1, .07, neon]);
        }
        for (let floor = 1; floor < height - 1; floor += 1.48) {
          for (let column = -.28; column <= .28; column += .28) {
            if (random() < .48) continue;
            piece(x + width * column, floor - 2.6, z + 2.54, width * .15, .22, .04,
              random() < .84 ? 0xe3a471 : 0x6acbd0);
          }
        }
      }
    }
    for (let i = 0; i < 94; i++) {
      const x = side * (9 + random() * 54), z = 18 - random() * 114;
      reflections.push([x, -2.61 + i * .0001, z, .08 + random() * .28, .012, 1.8 + random() * 7,
        [0x193756, 0x315266, 0x1c4165, 0x624654, 0x625156][i % 5]]);
    }
  }

  function immutable(pieces, material = flat) {
    const mesh = add(box, material, pieces.length);
    mesh.count = pieces.length;
    const dummy = new T.Object3D(), color = new T.Color();
    for (let i = 0; i < pieces.length; i++) {
      const [x, y, z, w, h, l, tint] = pieces[i];
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, l);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(tint));
    }
    return mesh;
  }
  immutable(pieces);
  immutable(signs, new T.MeshBasicMaterial({ fog: false }));
  const waterLights = immutable(reflections);

  const deck = add(box, flat, 13 * 12);
  const spot = document.createElement('canvas');
  spot.width = spot.height = 32;
  const brush = spot.getContext('2d');
  const halo = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(.52, '#ffffff62');
  halo.addColorStop(1, '#ffffff00');
  brush.fillStyle = halo;
  brush.fillRect(0, 0, 32, 32);
  const spotTexture = new T.CanvasTexture(spot);
  const lampSpots = add(new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({
    map: spotTexture, transparent: true, opacity: .36, depthWrite: false, blending: T.AdditiveBlending,
  }), 26);
  const beacons = add(box, flat, 4);
  const navigation = add(box, flat, 8);

  const towerParts = [];
  const pylonBox = (x, y, z, w, h, l, tint) => towerParts.push([x, y, z, w, h, l, tint]);
  const cableMat = new T.MeshBasicMaterial({ color: 0x9a6b4b });
  const cable = new T.CylinderGeometry(.029, .029, 1, 4);
  const cables = add(cable, cableMat, 24);
  const line = new T.Object3D();
  const up = new T.Vector3(0, 1, 0), delta = new T.Vector3();
  for (const z of [-30, -69]) {
    for (const side of SIDES) {
      const x = side * 8.61;
      pylonBox(x, 4.5, z, .58, 10.8, .72, 0x493f53);
      pylonBox(x - side * .34, 4.5, z + .38, .09, 10.8, .10, 0xf4b56b);
      pylonBox(x, 10, z, .85, .26, .98, GOLD);
      for (const offset of [-19, -13, -7, 7, 13, 19]) {
        delta.set(side * -1.04, -7.75, offset);
        line.position.set(x + delta.x / 2, 8.6 + delta.y / 2, z + delta.z / 2);
        line.scale.y = delta.length();
        line.quaternion.setFromUnitVectors(up, delta.normalize());
        line.updateMatrix();
        cables.setMatrixAt(cables.count++, line.matrix);
      }
    }
    pylonBox(0, 9, z, 17.9, .52, .72, 0x4a425b);
    pylonBox(0, 9.31, z + .34, 17.4, .06, .12, 0xdfa36c);
  }
  immutable(towerParts);
  const moon = add(new T.CircleGeometry(3.8, 38), new T.MeshBasicMaterial({ color: 0x67586b, fog: false }));
  moon.position.set(-37, 26, -140);

  const stars = new Float32Array(170 * 3);
  for (let i = 0; i < stars.length; i += 3) {
    stars[i] = (random() - .5) * 240;
    stars[i + 1] = 5 + random() * 72;
    stars[i + 2] = -150;
  }
  const dots = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(stars, 3));
  return { deck, waterLights, lampSpots, spotTexture, beacons, navigation, stars: new T.Points(dots, new T.PointsMaterial({ color: 0xffe3be, size: .15,
    transparent: true, opacity: .50, fog: false })) };
}

// 一排尖牙共用一次实例变换。较长的外侧獠牙压出不规则的咬合轮廓。
function teethGeometry() {
  const vertices = [];
  for (let i = -2; i <= 2; i++) {
    const x = i * .2, tip = Math.abs(i) === 2 ? -.98 : -.62 - i * .05;
    const a = [x - .073, 0, 0], b = [x + .073, 0, 0];
    const c = [x, 0, -.10], d = [x - i * .025, tip, .026];
    vertices.push(...a, ...d, ...b, ...b, ...d, ...c, ...c, ...d, ...a);
  }
  const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createScene(stage, copy, lang, reduced, seed, teacher, winter) {
  const renderer = new T.WebGLRenderer({ alpha: false, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(NIGHT);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(NIGHT, .0185);
  const camera = new T.PerspectiveCamera(48, 1, .1, 225);
  const overlay = document.createElement('canvas');
  const labels = overlay.getContext('2d');
  overlay.className = 'bridge-labels';
  overlay.setAttribute('aria-hidden', 'true');
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.append(renderer.domElement, overlay);

  const geometries = new Set(), materials = new Set();
  function add(geometry, material, capacity) {
    geometries.add(geometry);
    materials.add(material);
    const mesh = capacity ? new T.InstancedMesh(geometry, material, capacity) : new T.Mesh(geometry, material);
    if (capacity) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    scene.add(mesh);
    return mesh;
  }

  const world = nightBridge(add, 11879);
  scene.add(world.stars);
  const night = dressNight('bridge-hold', { renderer, scene, camera, hide: [...scene.children], high: new URLSearchParams(location.search).get('quality') !== 'low' });
  scene.add(teacher.group);
  const motion = { speed: 0, firing: false };
  const ring = add(new T.RingGeometry(.92, 1.01, 32).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: .82 }));
  const shadow = add(new T.CircleGeometry(.98, 32).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x171932, transparent: true, opacity: .77 }));
  const soldiers = add(createCoinSoldierGeometry(), createCoinSoldierMaterial(), VISIBLE_SOLDIERS);
  const basic = new T.MeshBasicMaterial({ color: 0xffffff });
  const shell = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const ambient = new T.HemisphereLight(0xdbe7ff, 0x6a3567, 1.55);
  const sunlight = new T.DirectionalLight(0xffdfac, 1.4);
  sunlight.position.set(-5, 11, 6);
  scene.add(ambient, sunlight);
  const hide = add(new T.IcosahedronGeometry(1), shell, LIMIT.enemies * 7);
  const limbs = add(new T.CylinderGeometry(.43, 1, 1, 4), shell, LIMIT.enemies * 8);
  const spike = add(new T.CylinderGeometry(0, 1, 1, 3), shell, LIMIT.enemies * 8);
  const teeth = add(teethGeometry(), shell, LIMIT.enemies * 2);
  // 不规则裂口共用一个面片，红光只留在上下两排牙之间。
  const rift = add(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -1, .2, 0, -.53, -.77, 0, -.72, 1, 0,
    -.72, 1, 0, -.53, -.77, 0, .16, -.96, 0,
    -.72, 1, 0, .16, -.96, 0, .51, .66, 0,
    .51, .66, 0, .16, -.96, 0, .81, -.64, 0,
    .51, .66, 0, .81, -.64, 0, 1, .35, 0,
  ], 3)), basic, LIMIT.enemies);
  const crateBody = add(new T.BoxGeometry(1, 1, 1), shell, LIMIT.enemies);
  const whaleBody = add(new T.IcosahedronGeometry(1, 1), shell, 2);
  const fins = add(hide.geometry, shell, 8);
  const trims = add(crateBody.geometry, basic, LIMIT.enemies * 3 + VISIBLE_SOLDIERS);
  const chains = add(new T.TorusGeometry(.28, .062, 4, 8), shell, 16);
  const glow = add(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({
    fog: false, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }), LIMIT.enemies * 8 + LIMIT.particles);
  const halos = add(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
    map: world.spotTexture, fog: false, transparent: true, opacity: .63,
    depthWrite: false, blending: T.AdditiveBlending,
  }), LIMIT.enemies * 2 + LIMIT.particles + 12);
  const bullets = add(new T.CapsuleGeometry(1, .2, 2, 5).rotateX(Math.PI / 2), basic, LIMIT.shots);
  const beams = add(new T.BoxGeometry(1, 1, 1), basic, 5);
  const trails = add(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({
    transparent: true, opacity: .35, depthWrite: false, blending: T.AdditiveBlending,
  }), LIMIT.shots * 2 + 6);
  const sparks = add(new T.OctahedronGeometry(1), basic, LIMIT.particles);
  const debris = add(hide.geometry, shell, LIMIT.particles);
  const rain = add(createCoinSoldierGeometry(), basic, LIMIT.particles);
  const gatePanels = add(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({
    transparent: true, depthWrite: false,
  }), 2);
  const gateLamps = add(crateBody.geometry, new T.MeshBasicMaterial({
    transparent: true, depthWrite: false,
  }), 10);
  gateLamps.renderOrder = 1;
  const squadLight = add(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({
    map: world.spotTexture, color: 0xe9a963, opacity: .23, transparent: true,
    depthWrite: false, blending: T.AdditiveBlending,
  }));
  squadLight.scale.set(4.3, 1, 3.5);
  const fx = pool(LIMIT.particles), floats = pool(8), damage = createDamageLabels();
  const random = createRandom(seed ^ 0x7c690);
  const matrix = new T.Object3D(), color = new T.Color(), point = new T.Vector3();
  const slot = {}, whaleMatrix = new T.Matrix4();
  let alpha = 1, runTime = 0, squadX = 0, gateDepth = 0, threatShade = 0;
  let foeX, foeY, foeZ, lean, bodyTint;
  let drawnWhale;
  const format = new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 6 });
  let width = 0, height = 0, ratio = 1, time = 0, shake = 0, turn = 0, priorX = 0, cameraX = 0;
  let priorAmount, amountText, pulse = 0, spout = 0, moodTime = 0;
  let teacherY = 0;
  const edgeGlow = labels.createRadialGradient(.5, .49, .44, .5, .49, .70);
  edgeGlow.addColorStop(0, '#d1132700');
  edgeGlow.addColorStop(1, '#b71024d0');

  function instance(mesh, x, y, z, sx, sy, sz, yaw, tint, roll = 0, pitch = 0) {
    const i = mesh.count++;
    matrix.position.set(x, y, z);
    matrix.scale.set(sx, sy, sz);
    matrix.rotation.set(pitch, yaw, roll);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    if (tint != null) mesh.setColorAt(i, color.set(tint));
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    ratio = Math.min(devicePixelRatio || 1, 1.35);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    overlay.width = Math.round(width * ratio);
    overlay.height = Math.round(height * ratio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function project(x, y, z) {
    point.set(x, y, -z).project(camera);
    point.x = (point.x * .5 + .5) * width;
    point.y = (.5 - point.y * .5) * height;
    return point.z <= 1;
  }

  function text(value, x, y, size, fill = '#fff0c7', align = 'center', stroke = '#111830') {
    size = Math.round(size);
    labels.font = '900 ' + size + 'px "Arial Narrow", "PingFang SC", sans-serif';
    labels.textAlign = align;
    labels.textBaseline = 'middle';
    labels.lineJoin = 'round';
    labels.strokeStyle = stroke;
    labels.lineWidth = Math.max(2, size * .15);
    labels.strokeText(value, x, y);
    labels.fillStyle = fill;
    labels.fillText(value, x, y);
  }

  function particleBurst(x, z, tint, count, scale, shape = 'spark', y = .45) {
    for (let i = 0; i < count; i++) {
      const part = fx.take();
      if (!part) break;
      part.x = x;
      part.y = y + random() * scale;
      part.z = -z;
      part.vx = (random() - .5) * 10 * scale;
      part.vz = (random() - .5) * 9 * scale;
      part.vy = (1 + random() * 4) * scale;
      part.life = .24 + random() * .53;
      part.size = (.05 + random() * .14) * scale;
      part.tint = tint;
      part.shape = shape;
      if (shape === 'water') part.vy += 3.9;
    }
  }

  function label(value, x, z, tint, squad = false) {
    const item = floats.take();
    if (!item) return;
    item.text = value;
    item.x = x;
    item.z = z;
    item.life = .85;
    item.tint = tint;
    item.squad = squad;
  }

  function react(mood, showFace = false) {
    teacher.setMood(mood);
    moodTime = .65;
    if (showFace) turn = .4;
  }

  function event(type, x, z, kind, value, detail, critical) {
    if (type === 'reset') {
      fx.clear();
      floats.clear();
      damage.clear();
      shake = turn = cameraX = pulse = threatShade = spout = moodTime = 0;
      teacher.setMood('idle');
    } else if (type === 'shield') {
      particleBurst(x, z, 0x71caff, 2, .59);
    } else if (type === 'charge' || type === 'summon') {
      particleBurst(x, z, type === 'charge' ? 0xff7d91 : 0x74bbff, 18, 1.15);
    } else if (type === 'hit') {
      damage.hit(detail, kind, value, critical, x, z);
      particleBurst(x, z, critical ? GOLD : 0xffecde, critical ? 3 : 1, .45);
    } else if (type === 'boss') {
      react('surprised');
      shake = .23;
      if (kind === 'whale') spout = .03;
    } else if (type === 'footstep') {
      shake = Math.max(shake, .095);
    } else if (type === 'kill' || type === 'shatter') {
      const heavy = kind === 'whale' || kind === 'boss', bomb = kind === 'bomb';
      const height = heavy ? 3.8 : kind === 'brute' ? 2 : .65;
      for (const side of SIDES) {
        const eye = fx.take();
        if (eye) Object.assign(eye, { x: x + side * height * .16, y: height,
          z: -z + .55, vx: side * .06, vy: .45, vz: 0, life: .87, size: .12, tint: EYES[kind], shape: 'ember' });
      }
      particleBurst(x, z, HIDES[kind], heavy ? 36 : bomb ? 19 : 7, heavy ? 1.6 : .8, 'shard', height * .5);
      if (heavy || bomb) shake = heavy ? .44 : .18;
      if (heavy) react('happy', true);
      if (kind === 'whale') particleBurst(x, z, 0xffd366, 72, 2, 'coin', 5);
    } else if (type === 'hurt') {
      shake = .28;
      react('hurt');
      teacher.flash();
      label('−' + value, x, z, '#ffa6b0');
      particleBurst(x, z, PINK, 18, 1);
    } else if (type === 'gate' || type === 'reward') {
      const positive = kind === 'rate' ? value >= 1 : value > 0;
      label(gateNumber(kind, value) + ' ' + copy.gates[kind], x, z, positive ? '#a8ffe0' : '#ffb3bc', true);
      pulse = .46;
      if (type === 'gate') {
        if (positive) react('happy', true);
        else react('hurt');
        detail.forEach(({ kind, value }, index) => {
          const tint = value < 0 || (kind === 'rate' && value < 1) ? PINK : GATE_COLORS[kind];
          const center = index ? 3.72 : -3.72;
          for (const offset of [-2.65, -.9, .9, 2.65]) particleBurst(center + offset, z, tint, 6, 1.35, 'shard', .6);
        });
      } else particleBurst(x, z, GOLD, 16, 1, 'coin', 1.6);
    } else if (type === 'upgrade') {
      react('happy', true);
      particleBurst(x, z, GOLD, 31, 1.4);
    } else if (type === 'shoot') {
      particleBurst(x, .85, SHOT_COLORS[kind], 2, .58);
    }
  }

  function drawGate(gate) {
    if (!gate) return;
    const visibility = gateVisibility(gateDepth);
    if (!visibility) return;
    gatePanels.material.opacity = .19 * visibility;
    gateLamps.material.opacity = .92 * visibility;
    for (let i = 0; i < 2; i++) {
      const x = i ? 3.72 : -3.72, z = -gateDepth;
      const { kind, value } = gate.options[i];
      const tint = value < 0 || (kind === 'rate' && value < 1) ? PINK : GATE_COLORS[kind];
      instance(gatePanels, x, 1.93, z, 7.07, 3.72, .09, 0, tint);
      instance(gateLamps, x - 3.53, 1.95, z, .105, 3.86, .19, 0, tint);
      instance(gateLamps, x + 3.53, 1.95, z, .105, 3.86, .19, 0, tint);
      instance(gateLamps, x, 3.86, z, 7.20, .105, .18, 0, tint);
      instance(gateLamps, x, .07, z, 7.20, .08, .31, 0, tint);
    }
  }

  function eye(x, y, z, size, tint, slant = 0) {
    instance(halos, x, y, z - .025, size * 2.85, size * 1.65, 1, 0, tint, slant);
    instance(glow, x, y, z, size, size * .24, size * .24, 0, tint, slant);
  }

  // 敌人沿桥向镜头前进。裂口居中，上下尖牙随颚分开。
  function jaw(x, y, z, width, open, spread = 1) {
    instance(hide, x, y - open * .5, z, width * 1.12, .15 + open * .62, spread * .42, 0, 0x220810);
    instance(hide, x, y - open - .08, z + spread * .17, width, .14 * spread, spread * .40, 0, bodyTint, 0, -.30 - lean);
    instance(rift, x, y - open * .50, z + spread * .435, width, open * .55 + .041, 1, 0, MOUTH);
    instance(teeth, x, y + .035, z + spread * .46, width * 1.92, (.09 + open * .24), spread, 0, BONE);
    instance(teeth, x, y - open - .035, z + spread * .49, width * 1.76, (.065 + open * .19), spread, 0, BONE, Math.PI);
  }

  function body(mesh, x, y, z, sx, sy, sz, roll = 0, pitch = lean, tint = bodyTint) {
    instance(mesh, foeX + x, foeY + y - z * lean, foeZ + z, sx, sy, sz, 0, tint, roll, pitch);
  }

  function drawWhale(enemy, z, gait, roar, lunge, windup) {
    const x = foeX;
    const tint = WHALE_COLORS[enemy.tier] ?? EYES.whale;
    const height = 2.64 + gait * .25 + roar * .72 - windup * .56;
    const wag = Math.sin(runTime * 4);
    drawnWhale = z;
    instance(whaleBody, x - .9, height, -z, 5.15, 1.98, 2.25, -.24, bodyTint, wag * .05, lean);
    instance(fins, x + 3.65, height + .2, -z - .68, 2.75, .53, .71, -.32 + wag * .16, bodyTint, wag * .12);
    for (const side of SIDES) {
      instance(fins, x + 5.58, height + .28 + wag * .36, -z - .89 + side * .72,
        1.78, .29, 1.42, side * .58 + wag * .23, bodyTint, wag * .18);
      instance(fins, x + .04, height - .57, -z + side * 2, 2, .24, 1.03, side * .55, bodyTint);
    }
    instance(fins, x + .74, height + 1.47, -z - .34, 1.25, .84, .25, -.23, bodyTint, -.48);
    jaw(x - 2.88, height - .40, -z + 1.92, 2.53, .52 + roar * .89 + lunge * .50, 1.48);
    for (let i = 0; i < 6; i++) {
      eye(x - 4.43 + i * .52, height + .24 + Math.sin(i * .58) * .42, -z + 1.62 + i * .13, .145, tint);
    }
    for (let i = 0; i < 4; i++) {
      instance(glow, x - .82 + i * .48, height + .06 + i * .18, -z + 2.12 - i * .17,
        .07, .43 - i * .045, .07, 0, enemy.flash ? 0xffffff : tint, -.4);
    }
    if (spout <= 0) {
      particleBurst(x - 1.28, z, 0x8ad5ff, 18, .86, 'water', height + 1.43);
      spout = .87;
    }
  }

  function drawWalker(enemy, age, stride, roar, lunge, windup) {
    const boss = enemy.kind === 'boss', scale = boss ? BOSS_SCALE : BRUTE_SCALE;
    const tilt = Math.sin(stride), eyeTint = EYES[enemy.kind];
    foeY = scale * (1.56 + Math.abs(tilt) * .25 + roar * .4 - windup * .46);
    body(hide, 0, 0, -.18 * scale, 1.03 * scale, 1.09 * scale, .68 * scale);
    body(hide, 0, .51 * scale, -.29 * scale, 1.19 * scale, .79 * scale, .86 * scale);
    const head = foeY + (.45 + roar * .32) * scale, nose = foeZ + (.94 + lunge * .76) * scale;
    instance(hide, foeX, head + .22 * scale, nose - .14, .58 * scale, .49 * scale, .47 * scale, 0, bodyTint, 0, lean);
    jaw(foeX, head - .10 * scale, nose + .17 * scale, .54 * scale, (.17 + lunge * .60 + roar * .49) * scale, .96 * scale);
    body(spike, 0, 1.03 * scale, -.59 * scale, .34 * scale, 1.05 * scale, .33 * scale, 0, -.43);
    for (const side of SIDES) {
      eye(foeX + side * .245 * scale, head + .29 * scale, nose + .34 * scale, .18 * scale, eyeTint, side * .36);
      const swing = tilt * side, foot = foeZ - swing * .43 * scale;
      body(hide, side * .94 * scale, .53 * scale, -.14 * scale, .55 * scale, .54 * scale, .56 * scale, side * .46);
      body(limbs, side * .50 * scale, -.98 * scale, -swing * .27 * scale, .28 * scale, 1.16 * scale,
        .33 * scale, side * .16, swing * .31);
      body(limbs, side * 1.14 * scale, -.08 * scale, swing * .31 * scale, .37 * scale, 1.28 * scale,
        .33 * scale, -side * .36, swing * .52 - .28 - lunge * .32);
      body(limbs, side * 1.41 * scale, -.91 * scale, (.23 + swing * .47 + lunge * .45) * scale, .28 * scale,
        1.23 * scale, .26 * scale, -side * .1, -.48 + swing * .5 - lunge * .34);
      instance(spike, foeX + side * 1.48 * scale, Math.max(.12, foeY - 1.27 * scale),
        foot + (.61 + swing * .82 + lunge * .55) * scale, .21 * scale, .55 * scale, .22 * scale, 0, BONE, 0, 1.78);
      body(spike, side * .88 * scale, .90 * scale, -.39 * scale, .29 * scale, .94 * scale, .33 * scale, -side * .37, -.4);
      if (boss) {
        for (let j = 0; j < 7; j++) {
          instance(chains, foeX + side * (2.0 + j * .095) + Math.sin(age * 5 + j * .48) * .18,
            foeY + .72 - j * .50, foeZ + .84 + swing * .24, 1.17, 1.17, 1.1, j % 2 ? 1.3 : .15, 0x977981);
        }
      }
    }
    // 斜向折线绕着胸口的核心，受击时沿整条裂口闪白。
    for (let j = -1; j <= 1; j++) {
      body(glow, j * .17 * scale, j * .23 * scale, (.47 - Math.abs(j) * .02) * scale,
        (.095 + (boss ? .06 : 0)) * scale, .27 * scale, .085 * scale, j ? -.63 : .42, lean,
        enemy.flash ? 0xffffff : eyeTint);
    }
  }

  function drawCrawler(enemy, stride, lunge) {
    const bomb = enemy.kind === 'bomb', tint = EYES[enemy.kind];
    const size = bomb ? 1.52 : SCOUT_SCALE;
    // 远处仍保留斜眼、步态和背刺，接近后才绘制齿排与爪尖。
    const nearDetail = foeZ > -40;
    const beat = Math.sin(stride), lift = Math.abs(beat);
    const breath = !enemy.rushing ? 0 : reduced ? .48 : .5 + Math.sin(runTime * 27) * .5;
    foeY = (.77 + lift * .22 + lunge * .35) * size;
    body(hide, 0, .10 * size, -.40 * size, (.50 + breath * .15) * size,
      (.47 + breath * .24) * size, (.91 + breath * .13) * size);
    if (bomb) {
      body(glow, 0, (.36 + breath * .15) * size, -.46 * size, (.34 + breath * .14) * size,
        (.35 + breath * .21) * size, (.56 + breath * .18) * size, 0, lean, breath > .61 ? 0xffa63d : 0xce3b0c);
    }
    const muzzle = foeZ + (.59 + lunge * .86) * size;
    const head = foeY + (.13 - lean * .32) * size;
    instance(hide, foeX, head + .12 * size, muzzle - .23 * size, .57 * size, .36 * size, .46 * size, 0, bodyTint, 0, lean);
    if (nearDetail) jaw(foeX, head - .112 * size, muzzle + .03 * size, .49 * size,
      (.10 + lift * .10 + lunge * .52) * size, .70 * size);
    for (const side of SIDES) {
      body(hide, side * .38 * size, .16 * size, -.10 * size, .31 * size, .36 * size, .43 * size, side * .42);
      eye(foeX + side * .245 * size, head + .15 * size, muzzle + .23 * size, .168 * size, tint, side * .38);
      for (const front of SIDES) {
        const strideOffset = beat * side * front;
        const reach = front > 0 ? lunge * .60 : -lunge * .20;
        const depth = (front * .54 + strideOffset * .40 + reach) * size;
        body(limbs, side * .51 * size, (-.26 + strideOffset * .12) * size, depth,
          (bomb ? .09 : .15) * size, .73 * size, .15 * size, side * .82, -strideOffset * .70 - lunge * .49);
        if (nearDetail) body(spike, side * .76 * size, (-.49 + strideOffset * .12) * size,
          depth + .16 * size, .11 * size, .47 * size, .12 * size, side * .30, 2.35 - strideOffset * .38);
      }
    }
    for (let i = 0; i < 3; i++) {
      body(spike, 0, (.59 + i * .025 + breath * .14) * size, (-.14 - i * .34) * size,
        .19 * size, (.71 - i * .10) * size, .23 * size, 0, -.64);
    }
  }

  function drawEnemies(game) {
    for (let i = 0; i < game.enemies.count; i++) {
      const enemy = game.enemies.items[i], { kind, flash } = enemy;
      const z = lerp(enemy.prevZ, enemy.z, alpha);
      foeX = lerp(enemy.prevX, enemy.x, alpha);
      foeZ = -z;
      bodyTint = enemy.shieldFlash ? 0x324466 : flash ? (kind === 'crate' ? 0xffebbe : 0x593044) : HIDES[kind];
      if (kind === 'crate') {
        instance(crateBody, foeX, .66, foeZ, 1.75, 1.26, 1.35, 0, bodyTint);
        for (const side of SIDES) instance(trims, foeX + side * .52, .66, foeZ + .69, .11, 1.24, .08, 0, GOLD);
        instance(trims, foeX, .66, foeZ + .71, .42, .24, .08, 0, CYAN);
        continue;
      }
      const age = Math.max(0, runTime - enemy.born);
      const stride = age * (kind === 'brute' || kind === 'boss' ? Math.PI * 2.2 : kind === 'bomb' ? 17 : 13);
      const giant = kind === 'whale' || kind === 'boss';
      const roar = giant ? Math.sin(Math.PI * clamp(age / 1.34, 0, 1)) : 0;
      const charging = giant && enemy.attack === 'charge';
      const winding = giant && enemy.attack === 'windup';
      const windup = winding ? clamp(1 - (enemy.attackAt - runTime) / .72, 0, 1) : 0;
      const near = clamp(1 - z / THREAT_LINE, 0, 1);
      const lunge = charging ? 1 : near ** .55 * (.73 + .27 * Math.sin(stride));
      lean = .25 + Math.sin(stride) * .16 + .67 * lunge + windup * .24 - roar * .38 - flash * 2.3;
      if (charging || winding) instance(trails, enemy.attackX, .005, -z / 2, kind === 'whale' ? 5.5 : 3.8, .035, z, 0, PINK);
      if (kind === 'whale') drawWhale(enemy, z, Math.sin(age * 2.5), roar, lunge, windup);
      else if (kind === 'boss' || kind === 'brute') drawWalker(enemy, age, stride, roar, lunge, windup);
      else drawCrawler(enemy, stride + enemy.id * .73, lunge);
    }
  }

  function streak(mesh, ax, az, bx, bz, y, width, tint) {
    const dx = bx - ax, dz = bz - az;
    instance(mesh, (ax + bx) * .5, y, -(az + bz) * .5, width, width, Math.hypot(dx, dz),
      -Math.atan2(dx, dz), tint);
  }

  function drawLaser(game, count, center, compression, firing) {
    // 持续显示老师与前排四条火线，伤害仍由固定步长里的射弹结算。
    for (let lane = 0; lane < Math.min(count + 1, 5); lane++) {
      if (lane > 0) formationSlot(lane - 1, count, slot);
      const x = lane === 0 ? squadX : center + slot.x * compression;
      const start = lane === 0 ? .48 : slot.z * compression;
      let end = 43, aim = x;
      for (let i = 0; i < game.enemies.count; i++) {
        const enemy = game.enemies.items[i];
        const z = lerp(enemy.prevZ, enemy.z, alpha), targetX = lerp(enemy.prevX, enemy.x, alpha);
        if (z <= 1 || z >= end || Math.abs(targetX - x) > Math.max(1.15, enemy.radius)) continue;
        end = z;
        aim = clamp(targetX, x - 1.4, x + 1.4);
      }
      streak(beams, x, start, aim, end, .82, firing ? .060 : .036, SHOT_COLORS[3]);
      streak(trails, x, start, aim, end, .82, firing ? .23 : .10, CYAN);
    }
  }

  function drawUnits(game) {
    drawEnemies(game);
    const firing = game.firing > game.time;
    const center = formationCenter(squadX), count = Math.min(VISIBLE_SOLDIERS, game.coins - 1);
    const compression = formationSpacing(game.coins);
    if (game.weapon === 3) drawLaser(game, count, center, compression, firing);
    for (let i = 0; i < game.shots.count; i++) {
      const shot = game.shots.items[i], { kind } = shot;
      const x = lerp(shot.renderX, shot.x, alpha), z = lerp(shot.renderZ, shot.z, alpha);
      if (kind === 3 || !shot.visible || z < .38) continue;
      const y = .68 + kind * .04;
      const width = kind === 2 ? .076 : .055;
      instance(bullets, x, y, -z, width, width, SHOT_LENGTHS[kind] * .5,
        -Math.atan2(shot.dx, shot.v), shot.critical ? 0xfff7d7 : SHOT_COLORS[kind]);
      if (kind === 4) {
        const midZ = lerp(shot.renderMidZ, shot.midZ, alpha);
        if (midZ <= .38) continue;
        const midX = lerp(shot.renderMidX, shot.midX, alpha);
        const tailZ = lerp(shot.renderTailZ, shot.tailZ, alpha);
        if (tailZ > .38) streak(trails, lerp(shot.renderTailX, shot.tailX, alpha), tailZ, midX, midZ, y, .058, 0xa285ff);
        streak(trails, midX, midZ, x, z, y, .10, SHOT_COLORS[kind]);
      }
    }
    for (let i = 0; i < count; i++) {
      formationSlot(i, count, slot);
      const y = reduced ? 0 : Math.abs(Math.sin(time * 9 + i * .88)) * .092;
      const flash = firing && (i + Math.floor(game.firing * 60)) % 3 !== 0;
      const x = center + slot.x * compression, z = -slot.z * compression;
      instance(soldiers, x, y, z, .59, .69, .69, Math.PI, flash ? 0xffffd6 : 0xd5eaff);
      if (flash) instance(trims, x, y + .47, z - .13, .12, .08, .11, 0, GOLD);
    }
  }

  function drawEffects(dt) {
    for (let i = fx.count - 1; i >= 0; i--) {
      const part = fx.items[i];
      part.life -= dt;
      if (part.life <= 0) { fx.remove(i); continue; }
      if (part.shape === 'ember') {
        part.y += part.vy * dt;
        part.x += part.vx * dt;
        eye(part.x, part.y, part.z, part.size * Math.min(1, part.life * 3), part.tint);
        continue;
      }
      part.vy -= dt * 10;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.z += part.vz * dt;
      const coin = part.shape === 'coin';
      const mesh = coin ? rain : part.shape === 'shard' ? debris : sparks;
      instance(mesh, part.x, part.y, part.z, part.size * (coin ? 3.2 : 1),
        part.size * (coin ? 3.2 : part.shape === 'water' ? 1.6 : 1), part.size,
        time * 4 + i, part.tint, time * 3 + i);
    }
  }

  function drawLabels(game, dt) {
    labels.setTransform(ratio, 0, 0, ratio, 0, 0);
    labels.clearRect(0, 0, width, height);
    if (game.gate) {
      const { options } = game.gate, z = gateDepth;
      labels.globalAlpha = gateVisibility(z);
      for (let i = 0; i < 2; i++) {
        const { kind, value } = options[i];
        if (!project(i ? 3.72 : -3.72, 2.2, z)) continue;
        const size = Math.min(50, Math.max(19, 51 - z * .92), width * .105);
        const tint = value < 0 || (kind === 'rate' && value < 1) ? '#ff98ad' : '#fff3d3';
        text(gateNumber(kind, value), point.x, point.y - size * .23, size, tint);
        text(copy.gates[kind], point.x, point.y + size * .53, Math.max(12, size * .41), tint);
      }
      labels.globalAlpha = 1;
    }
    for (let i = 0; i < game.enemies.count; i++) {
      const enemy = game.enemies.items[i], { kind, hp, maxHp, amount } = enemy;
      const x = lerp(enemy.prevX, enemy.x, alpha), z = lerp(enemy.prevZ, enemy.z, alpha);
      if ((kind === 'brute' && z <= SHIELD_LINE || kind === 'crate') && project(x, kind === 'crate' ? 1.55 : 4.75, z)) {
        const length = clamp(48 - z * .62, 17, 41);
        labels.fillStyle = '#1b1730';
        labels.fillRect(point.x - length / 2 - 1, point.y - 1, length + 2, 6);
        labels.fillStyle = kind === 'brute' ? '#d6a4ff' : '#ffd585';
        labels.fillRect(point.x - length / 2, point.y, length * hp / maxHp, 4);
      }
      if (kind === 'whale' && amount > 0 && project(x, 5.43, z)) {
        if (priorAmount !== amount) {
          priorAmount = amount;
          amountText = format.format(amount) + ' USDC';
        }
        const size = Math.round(Math.min(width * .073, Math.max(25, 44 - z * .28)));
        labels.font = '900 ' + size + 'px "Arial Narrow", sans-serif';
        const length = Math.min(width - 10, labels.measureText(amountText).width + 34);
        const center = clamp(point.x, length / 2 + 4, width - length / 2 - 4);
        const top = Math.max(height * .18, point.y - size * .73);
        const tall = size * 1.45;
        labels.fillStyle = '#17182dee';
        labels.fillRect(center - length / 2, top, length, tall);
        labels.lineWidth = 2;
        labels.strokeStyle = '#e9b25d';
        labels.strokeRect(center - length / 2, top, length, tall);
        text(amountText, center, top + tall * .50, size, '#ffdf91', 'center', '#683e27');
      }
    }
    if (game.coins > 0 && project(squadX, 2.16, 0)) {
      const bump = reduced ? 0 : Math.sin(Math.PI * pulse / .46) * .48;
      text(game.coins, point.x, point.y, Math.min(36, width * .09) * (1 + bump), '#ffdc8f');
    }
    damage.advance(dt);
    for (let i = 0; i < damage.count; i++) {
      const number = damage.items[i];
      if (!project(number.x, 1.42 + (DAMAGE_LABEL_LIFE - number.life) * 1.7, number.z)) continue;
      labels.globalAlpha = Math.min(1, number.life * 4);
      text('−' + number.damage, point.x, point.y, Math.min(number.critical ? 24 : 18, width * .050),
        number.critical ? '#ffd678' : '#ffebce');
    }
    for (let i = floats.count - 1; i >= 0; i--) {
      const item = floats.items[i];
      item.life -= dt;
      if (item.life <= 0) { floats.remove(i); continue; }
      const y = item.squad ? 2.95 + (.85 - item.life) * 1.2 : 1.1 + (.85 - item.life) * 2.5;
      if (project(item.squad ? squadX : item.x, y, item.squad ? 0 : item.z)) {
        labels.globalAlpha = Math.min(1, item.life * 3);
        text(item.text, point.x, point.y, Math.min(item.squad ? 20 : 24, width * .055), item.tint);
      }
    }
    labels.globalAlpha = 1;
    if (threatShade > 0) {
      labels.save();
      labels.scale(width, height);
      labels.globalAlpha = threatShade;
      labels.fillStyle = edgeGlow;
      labels.fillRect(0, 0, 1, 1);
      labels.restore();
    }
  }

  const dynamic = [hide, limbs, spike, teeth, rift, whaleBody, crateBody, soldiers, fins, glow, halos, trims, chains,
    bullets, beams, trails, sparks, rain, debris, gatePanels, gateLamps, world.deck, world.lampSpots, world.beacons, world.navigation];

  function drawBridge() {
    const ice = winter?.();
    const offset = runTime * 9 % 16;
    world.waterLights.position.z = Math.sin(time * .29) * .88;
    world.waterLights.position.x = Math.sin(time * .21) * .28;
    for (let i = 0; i < 13; i++) {
      const z = 13 - i * 8 + offset;
      instance(world.deck, 0, -.26, z, BRIDGE_WIDTH, .42, 8.02, 0, ice ? (i % 2 ? 0x41677c : 0x466b7c) : (i % 2 ? 0x222437 : 0x25283e));
      instance(world.deck, 0, -.044, z - 4, 15.1, .019, .082, 0, 0x121a31);
      instance(world.deck, 0, -.036, z, .092, .032, 3.5, 0, 0xa48765);
      for (const side of SIDES) {
        instance(world.deck, side * 7.14, -.037, z, .081, .031, 8.02, 0, 0x74738a);
        instance(world.deck, side * 7.50, .47, z, .23, .28, 8.02, 0, 0x40405c);
        instance(world.deck, side * 7.47, .63, z, .105, .074, 7.94, 0, ice ? 0xd7e9ef : 0xe1ad63);
        instance(world.deck, side * 7.48, 1.04, z + 2.64, .20, 2.19, .21, 0, 0x77647a);
        if (i % 2) {
          instance(world.deck, side * 7.18, 2.12, z + 2.64, .73, .15, .38, 0, 0xffd897);
          instance(world.lampSpots, side * 5.87, -.024, z + 2.64, 1.64, 1, 2.61, 0, 0xeeb575);
        }
      }
    }
    for (const side of SIDES) {
      for (const z of [-30, -69]) {
        const on = reduced || (time + z * .03 + side * .15) % 2.4 < .83;
        instance(world.beacons, side * 8.61, 10.3, z, .32, .38, .35, 0, on ? 0xff4d74 : 0x754157);
      }
      for (let i = 0; i < 3; i++) {
        const drift = reduced ? 0 : (time * .43 + i * 21) % 75;
        instance(world.navigation, side * (15 + i * 12 + drift), -2.12, -37 - i * 12, .48, .22, .21,
          0, i % 2 ? 0x77eadb : 0xf78ead);
      }
    }
  }

  function draw(game, dt, fraction = 1) {
    if (!width || !height) return;
    alpha = fraction;
    squadX = lerp(game.prevX, game.x, alpha);
    runTime = Math.max(0, game.time - (1 - alpha) * STEP);
    gateDepth = game.gate ? lerp(game.gate.prevZ, game.gate.z, alpha) : 0;
    threatShade = threatVignette(game.enemies, alpha, threatShade, dt);
    time += dt;
    shake = Math.max(0, shake - dt * 2.5);
    turn = Math.max(0, turn - dt);
    pulse = Math.max(0, pulse - dt);
    spout -= dt;
    if (moodTime > 0 && (moodTime -= dt) <= 0) teacher.setMood('idle');
    cameraX += (squadX * .37 - cameraX) * Math.min(1, dt * 5);
    const portrait = Math.max(1, .96 / camera.aspect);
    const jitter = reduced ? 0 : Math.sin(time * 103) * shake * .33;
    camera.position.set(cameraX + jitter, 10.9 * portrait, 18 * portrait);
    camera.lookAt(cameraX * .54, .05, -30 * portrait);
    camera.updateMatrixWorld();
    for (const mesh of dynamic) mesh.count = 0;
    drawBridge();
    teacher.group.position.x = squadX;
    const facing = reduced ? (turn > 0 ? 1 : 0) : clamp(Math.min(turn, .4 - turn) / .10, 0, 1);
    teacher.group.rotation.y = Math.PI * (1 - facing);
    // 按霓虹弧的顶部取保守投影，校验角色与桥面的可见区。
    project(squadX, 2.18, .16);
    teacherY = point.y / height;
    teacher.group.visible = game.coins > 0;
    motion.speed = reduced ? 0 : Math.min(1, .36 + Math.abs(squadX - priorX) * 4);
    motion.firing = game.firing > game.time;
    teacher.update(dt, motion);
    priorX = squadX;
    ring.position.set(squadX, -.023, 0);
    shadow.position.set(squadX, -.027, 0);
    squadLight.position.set(squadX, -.017, -.75);
    squadLight.visible = ring.visible = shadow.visible = game.coins > 0;
    drawGate(game.gate);
    drawnWhale = null;
    drawUnits(game);
    drawEffects(dt);
    for (const mesh of dynamic) {
      if (mesh.count === 0) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
        mesh.instanceColor.needsUpdate = true;
      }
    }
    night.update({ time, distance: runTime * 9, ice: Boolean(winter?.()), reduced });
    renderer.render(scene, camera);
    drawLabels(game, dt);
  }

  function whaleWidthRatio() {
    if (drawnWhale == null) return null;
    // 以同一深度的桥面边缘为参照，测量实际模型顶点的屏幕投影。
    const z = drawnWhale;
    project(-BRIDGE_WIDTH / 2, 0, z);
    const edge = point.x;
    project(BRIDGE_WIDTH / 2, 0, z);
    const bridgeWidth = point.x - edge;
    let left = Infinity, right = -Infinity;
    for (const mesh of [whaleBody, fins]) {
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, whaleMatrix);
        for (let j = 0; j < vertices.count; j++) {
          point.fromBufferAttribute(vertices, j).applyMatrix4(whaleMatrix).project(camera);
          left = Math.min(left, point.x);
          right = Math.max(right, point.x);
        }
      }
    }
    return (right - left) * width / (2 * bridgeWidth);
  }

  function dispose() {
    night.dispose();
    teacher.dispose();
    world.spotTexture.dispose();
    geometries.add(world.stars.geometry);
    materials.add(world.stars.material);
    scene.traverse(node => { if (node.isInstancedMesh) node.dispose(); });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  resize();
  return { draw, resize, event, dispose, get render() {
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, quality: 'high', night: night.active, teacherY, threatShade, soldiers: soldiers.count, damageLabels: damage.count, whaleWidthRatio: whaleWidthRatio() };
  } };
}
