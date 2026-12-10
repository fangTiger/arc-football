import * as T from 'three';
import { createCoinSoldierGeometry, createCoinSoldierMaterial } from '../shared/u-teacher.js';
import { createRandom, formationCenter, formationSlot, formationSpacing, LIMIT, VISIBLE_SOLDIERS, DAMAGE_LABEL_LIFE, SHIELD_LINE, createDamageLabels, clamp, pool } from './rules.js';
import { gateNumber } from './copy.js';

const BRIDGE_WIDTH = 15.6, WHALE_SCALE = 1.28;
const GOLD = 0xffca75, CYAN = 0x5cebe4, PINK = 0xff537f;
const SIDES = [-1, 1];
const SHOT_LENGTHS = [.66, .49, .27, 1, .4];
const SHOT_COLORS = [0xffde50, 0x6defff, 0xff9857, 0xc9fdff, 0xefa7ff];
const FOE_COLORS = { scout: 0xa22954, brute: 0x4b347f, bomb: 0xe14624, boss: 0x443b64, whale: 0x464ca9, crate: 0xb2753f };
const FOE_RIMS = { scout: 0xff5c8f, brute: 0xbd89ff, bomb: 0xff9a3c, boss: 0xf78e50, whale: 0x81b7ff, crate: GOLD };
const WHALE_COLORS = { blue: 0x74bbff, white: 0xc5edff, gold: 0xffca75 };
const GATE_COLORS = { coins: 0x6ff1ba, rate: 0x67e5ff, damage: GOLD, pierce: 0xb9a1ff, spread: 0xf895f2 };

function nightBridge(add, seed) {
  const random = createRandom(seed);
  const river = add(new T.PlaneGeometry(880, 640), new T.MeshBasicMaterial({ color: 0x0b2140 }));
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -2.65, -132);
  const box = new T.BoxGeometry(1, 1, 1);
  const flat = new T.MeshBasicMaterial();
  const pieces = [], reflections = [];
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
          const neon = row % 2 ? 0xf174ac : 0x5acbdc;
          piece(x + width * .22, height * .72 - 2.6, z + 2.56, .29, height * .22, .07, neon);
          piece(x, height * .86 - 2.6, z + 2.57, width * .57, .1, .07, neon);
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

  function immutable(pieces) {
    const mesh = add(box, flat, pieces.length);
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
  const moon = add(new T.CircleGeometry(4.3, 38), new T.MeshBasicMaterial({ color: 0xffd5a0, fog: false }));
  moon.position.set(-37, 26, -140);

  const stars = new Float32Array(170 * 3);
  for (let i = 0; i < stars.length; i += 3) {
    stars[i] = (random() - .5) * 240;
    stars[i + 1] = 5 + random() * 72;
    stars[i + 2] = -150;
  }
  const dots = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(stars, 3));
  return { deck, waterLights, lampSpots, spotTexture, beacons, navigation, stars: new T.Points(dots, new T.PointsMaterial({ color: 0xffe3be, size: .15,
    transparent: true, opacity: .75, fog: false })) };
}

export function createScene(stage, copy, lang, reduced, seed, teacher) {
  const renderer = new T.WebGLRenderer({ alpha: false, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x111b36);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x17213c, .0155);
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
  const enemies = {
    scout: add(new T.OctahedronGeometry(1), shell, LIMIT.enemies),
    brute: add(new T.BoxGeometry(2, 2, 2), shell, LIMIT.enemies),
    bomb: add(new T.IcosahedronGeometry(1), shell, LIMIT.enemies),
    boss: add(new T.IcosahedronGeometry(1), shell, 2),
    whale: add(new T.IcosahedronGeometry(1, 1), shell, 2),
    crate: add(new T.BoxGeometry(1, 1, 1), shell, 8),
  };
  const enemyGlow = add(new T.RingGeometry(.76, .87, 13).rotateX(-Math.PI / 2), basic, LIMIT.enemies);
  const fins = add(new T.IcosahedronGeometry(1), shell, 8);
  const whaleBelly = add(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({}), 1);
  const armor = add(new T.BoxGeometry(1, 1, 1), shell, LIMIT.enemies * 3);
  const horns = add(new T.CylinderGeometry(0, 1, 1, 3), basic, LIMIT.enemies * 2);
  const trims = add(new T.BoxGeometry(1, 1, 1), basic, LIMIT.enemies * 4 + VISIBLE_SOLDIERS);
  const chains = add(new T.TorusGeometry(.28, .062, 4, 8), shell, 16);
  const bullets = add(new T.CapsuleGeometry(1, .2, 2, 5).rotateX(Math.PI / 2), basic, LIMIT.shots);
  const beams = add(new T.BoxGeometry(1, 1, 1), basic, 5);
  const trails = add(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({
    transparent: true, opacity: .35, depthWrite: false, blending: T.AdditiveBlending,
  }), LIMIT.shots * 2 + 6);
  const sparks = add(new T.OctahedronGeometry(1), basic, LIMIT.particles + LIMIT.enemies);
  const debris = add(new T.BoxGeometry(1, 1, 1), basic, LIMIT.particles);
  const rain = add(createCoinSoldierGeometry(), basic, LIMIT.particles);
  const gatePanels = add(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({
    transparent: true, opacity: .25, depthWrite: false,
  }), 2);
  const gateLamps = add(new T.BoxGeometry(1, 1, 1), basic, 10);
  const fx = pool(LIMIT.particles), floats = pool(8), damage = createDamageLabels();
  const random = createRandom(seed ^ 0x7c690);
  const matrix = new T.Object3D(), color = new T.Color(), point = new T.Vector3();
  const slot = {}, whaleMatrix = new T.Matrix4();
  let drawnWhale;
  const format = new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 6 });
  let width = 0, height = 0, ratio = 1, time = 0, shake = 0, turn = 0, priorX = 0, cameraX = 0;
  let priorAmount, amountText, pulse = 0, danger = 0, upgrade = 0, shownUpgrade, spout = 0, moodTime = 0;
  let teacherY = 0;
  const edgeGlow = labels.createRadialGradient(.5, .49, .36, .5, .49, .69);
  edgeGlow.addColorStop(0, '#ff234600');
  edgeGlow.addColorStop(1, '#ff2346e8');

  function instance(mesh, x, y, z, sx, sy, sz, yaw, tint, roll = 0) {
    const i = mesh.count++;
    matrix.position.set(x, y, z);
    matrix.scale.set(sx, sy, sz);
    matrix.rotation.set(0, yaw, roll);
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
      shake = turn = cameraX = pulse = danger = upgrade = spout = moodTime = 0;
      shownUpgrade = null;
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
      if (kind === 'whale') {
        spout = .03;
        shake = .20;
      }
    } else if (type === 'kill') {
      const heavy = kind === 'whale' || kind === 'boss', bomb = kind === 'bomb';
      particleBurst(x, z, FOE_RIMS[kind], heavy ? 42 : bomb ? 22 : 5, heavy ? 1.8 : .75);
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
        else {
          danger = .46;
          react('hurt');
        }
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
    for (let i = 0; i < 2; i++) {
      const x = i ? 3.72 : -3.72, z = -gate.z;
      const { kind, value } = gate.options[i];
      const tint = value < 0 || (kind === 'rate' && value < 1) ? PINK : GATE_COLORS[kind];
      instance(gatePanels, x, 1.93, z, 7.07, 3.72, .09, 0, tint);
      instance(gateLamps, x - 3.53, 1.95, z, .105, 3.86, .19, 0, tint);
      instance(gateLamps, x + 3.53, 1.95, z, .105, 3.86, .19, 0, tint);
      instance(gateLamps, x, 3.86, z, 7.20, .105, .18, 0, tint);
      instance(gateLamps, x, .07, z, 7.20, .08, .31, 0, tint);
    }
  }

  function drawWhale(enemy, tint, rim) {
    const { x, z, flash, shieldFlash } = enemy;
    drawnWhale = enemy;
    const shape = (mesh, offset, y, depth, sx, sy, sz, yaw, color, roll) =>
      instance(mesh, x + offset * WHALE_SCALE, y, depth, sx * WHALE_SCALE, sy, sz, yaw, color, roll);
    const height = 2.62 + Math.sin(time * 2.5) * .24;
    const wag = Math.sin(time * 4);
    shape(enemies.whale, -.65, height, -z, 4, 1.72, 2.12, -.25, tint);
    shape(whaleBelly, -.75, height - .61, -z + .27, 3.45, 1.16, 1.98, -.25, shieldFlash ? 0x87caff : flash ? 0xffffff : 0x8d9afa);
    shape(fins, 2.85, height + .05, -z - .54, 2.15, .49, .62, -.25 + wag * .16, tint, wag * .12);
    for (const side of SIDES) {
      shape(fins, 4.52, height + .30 + wag * .34, -z - .74 + side * .73,
        1.28, .23, 1.26, side * .55 + wag * .23, rim, wag * .18);
      shape(fins, .27, height - .46, -z + side * 1.83, 1.5, .24, .94, side * .37, tint);
    }
    shape(fins, .14, height + 1.55, -z - .24, .95, .68, .24, -.23, tint, -.42);
    shape(trims, -3.13, height + .16, -z + 1.59, .34, .30, .12, -.30, 0x19213d);
    shape(trims, -3.19, height + .19, -z + 1.66, .12, .13, .05, -.30, 0xf2f5ff);
    shape(trims, -2.45, height - .61, -z + 1.78, 1.97, .06, .06, -.31, rim, .08);
    if (spout <= 0) {
      particleBurst(x - 1.28, z, 0x8ad5ff, 18, .86, 'water', height + 1.43);
      spout = .87;
    }
  }

  function drawEnemies(game) {
    for (let i = 0; i < game.enemies.count; i++) {
      const enemy = game.enemies.items[i], { kind, x, z, radius, flash } = enemy;
      const boss = kind === 'boss', brute = kind === 'brute', crate = kind === 'crate';
      const bomb = kind === 'bomb', whale = kind === 'whale';
      const rim = (whale ? WHALE_COLORS[enemy.tier] : FOE_RIMS[kind]) ?? FOE_RIMS.whale;
      const tint = enemy.shieldFlash ? 0x77bcff : flash ? 0xffffff : FOE_COLORS[kind];
      const y = crate ? .66 : boss ? 2.75 : radius + .10 + Math.sin(time * (bomb ? 13 : 8) + enemy.id) * .10;
      instance(enemyGlow, x, .03, -z, radius * 1.17, 1, radius * (whale ? .54 : 1.17), 0, rim);
      if ((boss || whale) && (enemy.attack === 'windup' || enemy.attack === 'charge')) {
        instance(trails, enemy.attackX, .005, -z / 2, whale ? 5.5 : 3.8, .035, z, 0, PINK);
      }
      if (whale) { drawWhale(enemy, tint, rim); continue; }
      if (boss) {
        instance(enemies.boss, x, y, -z, 2.01, 2.18, 1.38, .15, tint);
        instance(armor, x, y + 1.71, -z + .30, 1.53, 1.17, 1.24, 0, tint);
        instance(trims, x, y + 1.88, -z + .95, 1.24, .105, .08, 0, rim);
        for (const side of SIDES) {
          instance(armor, x + side * 1.94, y + .91, -z, 1.63, .75, 1.65, 0, tint, side * -.22);
          instance(trims, x + side * 1.98, y + .94, -z + .86, 1.35, .12, .08, 0, rim, side * -.22);
          for (let j = 0; j < 7; j++) {
            instance(chains, x + side * (2.28 + j * .14) + Math.sin(time * 5 + j * .48) * .17,
              y + .48 - j * .41, -z + .63, 1.04, 1, 1, j % 2 ? 1.18 : .19, 0xc4a093);
          }
        }
        continue;
      }
      if (brute) {
        instance(enemies.brute, x, y, -z, radius * 1.03, radius * .84, radius * .75, 0, tint);
        instance(armor, x, y + radius * .47, -z + .14, 1.73, .32, 1.47, 0, flash ? 0xffffff : 0x71589a);
        for (const side of SIDES) {
          instance(armor, x + side * .81, y + .25, -z + .16, .46, 1.34, 1.35, 0, tint, side * .17);
          instance(trims, x + side * .90, y + .36, -z + .88, .074, .89, .06, 0, rim, side * .17);
        }
        instance(trims, x, y + .21, -z + .69, .85, .115, .06, 0, rim);
        continue;
      }
      if (crate) {
        instance(enemies.crate, x, y, -z, 1.75, 1.26, 1.35, 0, tint);
        for (const side of SIDES) instance(trims, x + side * .52, y, -z + .69, .11, 1.24, .08, 0, GOLD);
        instance(trims, x, y, -z + .71, .42, .24, .08, 0, CYAN);
        continue;
      }
      if (bomb) {
        const lit = enemy.rushing && (reduced || Math.sin(time * 26) > 0);
        instance(enemies.bomb, x, y, -z, .70, .68, .70, time * 3, lit ? 0xffbe60 : tint);
        instance(trims, x + .16, y + .60, -z, .09, .40, .10, 0, rim, -.46);
        instance(sparks, x + .25, y + .81, -z, .12, lit ? .23 : .12, .12, time * 3, 0xffe49f);
        instance(trims, x, y - .04, -z + .65, .44, .08, .05, 0, rim);
        continue;
      }
      instance(enemies.scout, x, y - .065, -z, .45, .47, .45, .17, tint);
      for (const side of SIDES) {
        instance(horns, x + side * .26, y + .27, -z, .14, .40, .14, 0, rim, side * -.40);
        instance(trims, x + side * .14, y + .02, -z + .34, .17, .083, .09, 0, 0xffc0d6, side * .22);
      }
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
      const x = lane === 0 ? game.x : center + slot.x * compression;
      const start = lane === 0 ? .48 : slot.z * compression;
      let end = 43, aim = x;
      for (let i = 0; i < game.enemies.count; i++) {
        const enemy = game.enemies.items[i];
        if (enemy.z <= 1 || enemy.z >= end || Math.abs(enemy.x - x) > Math.max(1.15, enemy.radius)) continue;
        end = enemy.z;
        aim = clamp(enemy.x, x - 1.4, x + 1.4);
      }
      streak(beams, x, start, aim, end, .82, firing ? .060 : .036, SHOT_COLORS[3]);
      streak(trails, x, start, aim, end, .82, firing ? .23 : .10, CYAN);
    }
  }

  function drawUnits(game) {
    drawEnemies(game);
    const firing = game.firing > game.time;
    const center = formationCenter(game.x), count = Math.min(VISIBLE_SOLDIERS, game.coins - 1);
    const compression = formationSpacing(game.coins);
    if (game.weapon === 3) drawLaser(game, count, center, compression, firing);
    for (let i = 0; i < game.shots.count; i++) {
      const shot = game.shots.items[i], { kind, x, z } = shot;
      if (kind === 3 || !shot.visible || z < .38) continue;
      const y = .68 + kind * .04;
      const width = kind === 2 ? .076 : .055;
      instance(bullets, x, y, -z, width, width, SHOT_LENGTHS[kind] * .5,
        -Math.atan2(shot.dx, shot.v), shot.critical ? 0xfff7d7 : SHOT_COLORS[kind]);
      if (kind === 4 && shot.midZ > .38) {
        if (shot.prevZ > .38) streak(trails, shot.prevX, shot.prevZ, shot.midX, shot.midZ, y, .058, 0xa285ff);
        streak(trails, shot.midX, shot.midZ, x, z, y, .10, SHOT_COLORS[kind]);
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
      const { options, z } = game.gate;
      for (let i = 0; i < 2; i++) {
        const { kind, value } = options[i];
        if (!project(i ? 3.72 : -3.72, 2.2, z)) continue;
        const size = Math.min(50, Math.max(19, 51 - z * .92), width * .105);
        const tint = value < 0 || (kind === 'rate' && value < 1) ? '#ff98ad' : '#fff3d3';
        text(gateNumber(kind, value), point.x, point.y - size * .23, size, tint);
        text(copy.gates[kind], point.x, point.y + size * .53, Math.max(12, size * .41), tint);
      }
    }
    for (let i = 0; i < game.enemies.count; i++) {
      const { kind, x, z, hp, maxHp, amount } = game.enemies.items[i];
      if ((kind === 'brute' && z <= SHIELD_LINE || kind === 'crate') && project(x, kind === 'crate' ? 1.55 : 2.07, z)) {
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
    if (game.coins > 0 && project(game.x, 2.16, 0)) {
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
      if (project(item.squad ? game.x : item.x, y, item.squad ? 0 : item.z)) {
        labels.globalAlpha = Math.min(1, item.life * 3);
        text(item.text, point.x, point.y, Math.min(item.squad ? 20 : 24, width * .055), item.tint);
      }
    }
    labels.globalAlpha = 1;
    const warning = Math.max(0, game.whaleWarningUntil - game.time);
    if (warning || danger) {
      labels.save();
      labels.scale(width, height);
      labels.globalAlpha = warning ? (reduced ? .54 : .59 + Math.sin(warning * 12) * .22) : danger / .46;
      labels.fillStyle = edgeGlow;
      labels.fillRect(0, 0, 1, 1);
      labels.restore();
    }
    if (upgrade > 0 && game.notice === 'upgrade') {
      labels.globalAlpha = reduced ? .1 : .72 * (upgrade / .5) ** 2;
      labels.fillStyle = '#fff';
      labels.fillRect(0, 0, width, height);
      labels.globalAlpha = 1;
    }
  }

  const dynamic = [...Object.values(enemies), soldiers, enemyGlow, fins, whaleBelly, armor, horns, trims, chains,
    bullets, beams, trails, sparks, rain, debris, gatePanels, gateLamps, world.deck, world.lampSpots, world.beacons, world.navigation];

  function drawBridge(game) {
    const offset = game.time * 9 % 16;
    world.waterLights.position.z = Math.sin(time * .29) * .88;
    world.waterLights.position.x = Math.sin(time * .21) * .28;
    for (let i = 0; i < 13; i++) {
      const z = 13 - i * 8 + offset;
      instance(world.deck, 0, -.26, z, BRIDGE_WIDTH, .42, 8.02, 0, i % 2 ? 0x252c44 : 0x292f49);
      instance(world.deck, 0, -.044, z - 4, 15.1, .019, .082, 0, 0x121a31);
      instance(world.deck, 0, -.036, z, .092, .032, 3.5, 0, 0xa48765);
      for (const side of SIDES) {
        instance(world.deck, side * 7.14, -.037, z, .081, .031, 8.02, 0, 0x74738a);
        instance(world.deck, side * 7.50, .47, z, .23, .28, 8.02, 0, 0x40405c);
        instance(world.deck, side * 7.47, .63, z, .105, .074, 7.94, 0, 0xe1ad63);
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

  function draw(game, dt) {
    if (!width || !height) return;
    time += dt;
    shake = Math.max(0, shake - dt * 2.5);
    turn = Math.max(0, turn - dt);
    pulse = Math.max(0, pulse - dt);
    danger = Math.max(0, danger - dt);
    upgrade = Math.max(0, upgrade - dt);
    if (game.notice === 'upgrade' && shownUpgrade !== game.noticeDetail) {
      shownUpgrade = game.noticeDetail;
      upgrade = .5;
    }
    spout -= dt;
    if (moodTime > 0 && (moodTime -= dt) <= 0) teacher.setMood('idle');
    cameraX += (game.x * .37 - cameraX) * Math.min(1, dt * 5);
    const portrait = Math.max(1, .96 / camera.aspect);
    const jitter = reduced ? 0 : Math.sin(time * 103) * shake * .33;
    camera.position.set(cameraX + jitter, 10.9 * portrait, 18 * portrait);
    camera.lookAt(cameraX * .54, .05, -30 * portrait);
    camera.updateMatrixWorld();
    for (const mesh of dynamic) mesh.count = 0;
    drawBridge(game);
    teacher.group.position.x = game.x;
    const facing = reduced ? (turn > 0 ? 1 : 0) : clamp(Math.min(turn, .4 - turn) / .10, 0, 1);
    teacher.group.rotation.y = Math.PI * (1 - facing);
    // 按霓虹弧的顶部取保守投影，校验角色与桥面的可见区。
    project(game.x, 2.18, .16);
    teacherY = point.y / height;
    teacher.group.visible = game.coins > 0;
    motion.speed = reduced ? 0 : Math.min(1, .36 + Math.abs(game.x - priorX) * 4);
    motion.firing = game.firing > game.time;
    teacher.update(dt, motion);
    priorX = game.x;
    ring.position.set(game.x, -.023, 0);
    shadow.position.set(game.x, -.027, 0);
    ring.visible = shadow.visible = game.coins > 0;
    drawGate(game.gate);
    drawnWhale = null;
    drawUnits(game);
    drawEffects(dt);
    for (const mesh of dynamic) {
      if (mesh.count === 0) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
    drawLabels(game, dt);
  }

  function whaleWidthRatio() {
    if (!drawnWhale) return null;
    // 以同一深度的桥面边缘为参照，测量实际模型顶点的屏幕投影。
    const z = drawnWhale.z;
    project(-BRIDGE_WIDTH / 2, 0, z);
    const edge = point.x;
    project(BRIDGE_WIDTH / 2, 0, z);
    const bridgeWidth = point.x - edge;
    let left = Infinity, right = -Infinity;
    for (const mesh of [enemies.whale, fins]) {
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
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, quality: 'high', teacherY, soldiers: soldiers.count, damageLabels: damage.count, whaleWidthRatio: whaleWidthRatio() };
  } };
}
