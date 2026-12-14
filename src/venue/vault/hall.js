import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { rng } from '../../render/textures.js';
import { t } from '../../world/i18n-city.js';
import { sign } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { addVaultCart, addVaultCounterProps, addVaultSecurity } from './props.js';
import { money } from './report.js';
import { vaultCurve as path, vaultTube } from './curve.js';

const { Vector3, BoxGeometry, CylinderGeometry, TorusGeometry } = THREE;
const tau = Math.PI * 2;
export const REFLECTION = 1;
export const VAULT_DOOR_CENTER = [0, 5.91, -5.49];
export const VAULT_DOOR_SCALE = 1.4;
const center = VAULT_DOOR_CENTER, doorScale = VAULT_DOOR_SCALE;
const doorPoint = (x, y, z) => [center[0] + x * doorScale, center[1] + y * doorScale, center[2] + z * doorScale];

export const depositPath = path([[6.1, 1.26, -2.7], [4.7, 1.26, -2.7], [3.15, 1.38, -3.15], [2.92, 1.83, -4.34], doorPoint(1.57, -2.63, .65)]);
export const tubePath = path([doorPoint(-2.27, -2.28, .63), [-4.65, 2, -4.95], [-5.6, 2.70, -5.17],
  [-5.60, 4.3, -5.40], [-6.6, 4.95, -5.46], [-9.8, 4.95, -5.45], [-10.65, 4.15, -5.19], [-10.65, 2.6, -4.71]]);
// 两条车道虚线和车辆共用弧线。车从卷帘门驶出，在大厅左侧转入侧墙通道。
export const roadPath = path([[-8.35, .08, -10.2], [-8.35, .08, -6.1], [-8.37, .08, -3.5],
  [-9.25, .08, -1.55], [-11.7, .08, -.10], [-16.7, .08, -.10], [-21.5, .08, -.10]]);
// 通道延长后，仍在原来的装卸点停车。
export const creditStop = .311;
const cargoAxis = roadPath.getTangentAt(creditStop);
const cargoHatch = roadPath.getPointAt(creditStop).addScaledVector(cargoAxis, 3.30);
export const creditCapsulePath = path([[cargoHatch.x, 1.62, cargoHatch.z],
  [cargoHatch.x + .65 * cargoAxis.x, 1.68, cargoHatch.z + .65 * cargoAxis.z], [-8.4, 1.70, .3],
  [-5.55, 1.61, -.3], [-2.90, 1.47, -2.6], doorPoint(-.74, -2.83, .53)]);

const metal = (color, metalness = .58, roughness = .42, extras) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extras });
const basic = (color, extras) => new THREE.MeshBasicMaterial({ color, ...extras });
const glow = (color, strength) => metal(color, .18, .5, { emissive: color, emissiveIntensity: strength });

function mesh(root, geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  root.add(object);
  return object;
}

function box(root, material, x, y, z, w, h, d) {
  return mesh(root, new BoxGeometry(w, h, d), material, x, y, z);
}

function instances(root, geometry, material, items) {
  const batch = new THREE.InstancedMesh(geometry, material, items.length);
  const pose = new THREE.Object3D();
  for (const [i, item] of items.entries()) {
    const { position, rotation = [0, 0, 0], scale = [1, 1, 1], color } = item;
    pose.position.set(...position);
    pose.rotation.set(...rotation);
    pose.scale.set(...scale);
    pose.updateMatrix();
    batch.setMatrixAt(i, pose.matrix);
    if (color) batch.setColorAt(i, new THREE.Color(color));
  }
  root.add(batch);
  return batch;
}

function textureNoise(concrete) {
  const random = rng(concrete ? 74 : 16);
  const { texture } = canvasTexture(512, 512, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const brush = random() * 24;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const cloud = Math.sin(.031 * x + Math.cos(.025 * y) * 2) * 10 + Math.cos(.048 * y - .011 * x) * 9;
        const light = concrete ? 138 + cloud + (random() - .5) * 39 : 155 + brush + random() * 18;
        image.data.set([light, light + 2, light + 3, 255], i);
      }
    }
    ctx.putImageData(image, 0, 0);
    if (!concrete) return;
    for (let i = 0; i < 130; i++) {
      const x = random() * w, y = random() * h;
      ctx.fillStyle = random() < .5 ? '#252b2a28' : '#dce0da31';
      ctx.fillRect(x, y, 1 + random() * 4, 1 + random() * 2);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(concrete ? 4 : 2, concrete ? 3 : 2);
  texture.anisotropy = 4;
  return texture;
}

const font = 'system-ui, "PingFang SC", sans-serif';

function placard(root, w, h, position, { ink = '#e6e4ca', fill = '#172529', heavy = 700, fontScale = .57 } = {}) {
  const { texture, redraw } = canvasTexture(1024, Math.max(96, Math.round(1024 * h / w)));
  const object = mesh(root, new THREE.PlaneGeometry(w, h), basic('#ffffff', { map: texture }), ...position);
  return { object, paint(label) {
    redraw((ctx, width, height) => {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = ink + '80';
      ctx.lineWidth = 4;
      ctx.strokeRect(7, 7, width - 14, height - 14);
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = heavy + ' ' + Math.round(height * fontScale) + 'px ' + font;
      ctx.fillText(label, width / 2, height / 2, width - 34);
    });
  } };
}

function buildDoor(scene, m) {
  const door = new THREE.Group();
  door.position.set(...center);
  door.scale.setScalar(doorScale);
  scene.add(door);
  const cylinder = (radius, depth, z, material) =>
    mesh(door, new CylinderGeometry(radius, radius, depth, 96).rotateX(Math.PI / 2), material, 0, 0, z);
  const ring = (radius, width, z, material, sides = 128) =>
    mesh(door, new TorusGeometry(radius, width, 14, sides), material, 0, 0, z);
  const frame = cylinder(4.12, .58, -.38, m.frame);
  frame.castShadow = true;
  cylinder(3.92, .53, -.06, m.steel).receiveShadow = true;
  cylinder(3.22, .12, .235, m.panel);
  ring(3.95, .075, .21, m.steel);
  ring(3.75, .045, .27, m.brass);
  ring(3.49, .17, .32, m.frame).receiveShadow = true;
  ring(3.50, .047, .48, m.steel);
  ring(2.96, .065, .33, m.steel);
  ring(2.27, .060, .36, m.frame);
  ring(1.49, .095, .55, m.brass);
  ring(1.38, .055, .63, m.steel);
  const circle = (n, radius, z, angle = 0) => Array.from({ length: n }, (_, i) => {
    const a = tau * i / n + angle;
    return { position: [Math.cos(a) * radius, Math.sin(a) * radius, z], rotation: [0, 0, a] };
  });
  const solidBolt = new CylinderGeometry(.085, .085, .10, 6).rotateX(Math.PI / 2);
  instances(door, solidBolt, m.brass, [...circle(60, 3.76, .36), ...circle(36, 3.26, .39), ...circle(20, 1.52, .65)]);
  const spokes = circle(8, 2.25, .40, Math.PI / 8);
  instances(door, new BoxGeometry(1.48, .19, .15), m.steel, spokes).castShadow = true;
  instances(door, new BoxGeometry(.78, .28, .36), m.brass, circle(8, 3.51, .39, Math.PI / 8)).castShadow = true;
  instances(door, new BoxGeometry(.32, .43, .12), m.frame, circle(8, 3.26, .51, Math.PI / 8));
  const gears = [];
  for (const [x, y, radius, count] of [[-2.61, -.92, .55, 18], [-1.84, -1.54, .43, 14], [2.48, .88, .60, 20]]) {
    const gear = new THREE.Group();
    gear.position.set(x, y, .59);
    const rim = mesh(gear, new TorusGeometry(radius - .09, .09, 12, 64), m.brass, 0, 0, 0);
    rim.castShadow = true;
    instances(gear, new BoxGeometry(.16, .115, .15), m.brass, circle(count, radius, 0));
    instances(gear, new BoxGeometry(.32, .09, .09), m.steel, circle(6, radius * .58, 0));
    mesh(gear, solidBolt, m.steel, 0, 0, .08).scale.setScalar(1.9);
    door.add(gear);
    gears.push(gear);
  }

  const dial = canvasTexture(1024, 1024, (ctx, width, height) => {
    ctx.translate(width / 2, height / 2);
    const shade = ctx.createRadialGradient(-150, -160, 20, 0, 0, 510);
    shade.addColorStop(0, '#34372e');
    shade.addColorStop(1, '#101a1c');
    ctx.fillStyle = shade;
    ctx.fillRect(-512, -512, 1024, 1024);
    ctx.fillStyle = '#e4d5af';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 56px ' + font;
    ctx.fillText('USDC', 0, -290);
    for (let i = 0; i <= 32; i++) {
      const angle = (-120 + i * 7.5) * Math.PI / 180;
      const x = Math.sin(angle), y = -Math.cos(angle), major = i % 4 === 0;
      ctx.strokeStyle = i < 16 ? '#ecc384' : '#86e7d4';
      ctx.lineWidth = major ? 8 : 4;
      ctx.beginPath();
      ctx.moveTo(x * (major ? 397 : 420), y * (major ? 397 : 420));
      ctx.lineTo(x * 458, y * 458);
      ctx.stroke();
    }
    ctx.font = '700 49px ' + font;
    ctx.fillText('−', -292, 235);
    ctx.fillText('0', 0, -347);
    ctx.fillText('+', 292, 235);
  }).texture;
  const face = mesh(door, new THREE.CircleGeometry(1.37, 96), basic('#ffffff', { map: dial }), 0, 0, .67);
  const needle = new THREE.Group();
  const blade = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
    -.051, -.17, 0, .051, -.17, 0, .025, .91, 0, -.025, .91, 0, 0, 1.13, 0,
  ], 3)).setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
  blade.computeVertexNormals();
  mesh(needle, blade, glow('#ffc579', .66), 0, 0, 0);
  mesh(needle, new THREE.CircleGeometry(.115, 40), m.brass, 0, 0, .015);
  needle.position.z = .72;
  door.add(needle);
  const readout = placard(door, 1.91, .42, [0, -.52, .721], { fontScale: .69 });
  const idle = placard(door, 2.04, .40, [0, -.94, .721], { fontScale: .67, ink: '#c8ccc0', fill: '#152023', heavy: 640 });
  const intake = box(door, m.frame, 1.57, -2.63, .48, 1.05, .76, .28);
  box(door, m.lampTeal, intake.position.x, intake.position.y + .24, .634, .83, .045, .03);
  box(door, m.lampTeal, -.74, -2.83, .41, .72, .070, .025);
  door.traverse(object => object.layers.enable(REFLECTION));
  return { root: door, face, needle, gears, readout, idle };
}

function buildPipework(scene, m) {
  const routes = [tubePath];
  for (let n = 0; n < 5; n++) {
    const y = 5.33 + n * .53;
    routes.push(path([[-4.7, 4.41 + n * .52, -5.63], [-5.07, y - .27, -5.64], [-5.8, y, -5.62],
      [-9.4, y, -5.62], [-10.58, y - .13, -5.62], [-11.18, y - .64, -5.32], [-11.58, y - .64, -2.1]]));
  }
  const flanges = [];
  for (const [i, pipe] of routes.entries()) {
    mesh(scene, vaultTube(pipe, i ? 74 : 112, i ? .112 : .30, i ? 14 : 20), i ? m.brass : m.glass, 0, 0, 0);
    for (const u of i ? [.08, .25, .55, .68, .86, .97] : [.015, .13, .26, .45, .58, .74, .90, .99]) {
      const p = pipe.getPointAt(u), axis = pipe.getTangentAt(u);
      const orientation = new THREE.Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis);
      const e = new THREE.Euler().setFromQuaternion(orientation);
      flanges.push({ position: p.toArray(), rotation: [e.x, e.y, e.z], scale: i ? [.43, .43, .68] : [1, 1, 1] });
    }
  }
  instances(scene, new TorusGeometry(.33, .056, 10, 30), m.steel, flanges);
  instances(scene, new TorusGeometry(.30, .025, 8, 24), m.dark, flanges);
  const { texture } = canvasTexture(384, 384, (ctx, w, h) => {
    ctx.fillStyle = '#e1d5b5'; ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    for (let n = 0; n <= 24; n++) {
      ctx.save(); ctx.rotate((n - 12) / 9);
      ctx.fillStyle = n > 19 ? '#ae3d31' : '#243536';
      ctx.fillRect(-3, -172, 6, n % 4 ? 18 : 33);
      ctx.restore();
    }
    ctx.strokeStyle = '#a22922'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-22, 22); ctx.lineTo(76, -99); ctx.stroke();
    ctx.font = '700 44px ' + font; ctx.fillStyle = '#243536'; ctx.textAlign = 'center';
    ctx.fillText('bar', 0, 101);
  });
  const gaugeMaterial = basic('#ffffff', { map: texture });
  for (const [x, y] of [[-6.13, 5.23], [-9.65, 5.34], [-10.62, 3.78]]) {
    mesh(scene, new CylinderGeometry(.35, .35, .15, 48).rotateX(Math.PI / 2), m.frame, x, y, -5.10);
    mesh(scene, new THREE.CircleGeometry(.29, 48), gaugeMaterial, x, y, -5.015);
  }
}

function buildFixtures(scene, m) {
  const wayfinding = { fill: '#131f23', ink: '#e1d8b8', border: '#aa9469', size: 148, aspectCorrect: true };
  const windowSign = sign(scene, 3.52, .46, 6.64, 4.28, -3.718, wayfinding);
  const dispatch = sign(scene, 3.20, .53, -8.22, 4.29, -5.84, wayfinding);
  const pneumatic = sign(scene, 1.79, .38, -5.03, 6.20, -4.97, { ...wayfinding, size: 114 });
  windowSign.face.name = 'vault-window-sign';
  dispatch.face.name = 'vault-dispatch-sign';
  const localizeHours = addVaultSecurity(scene, m);
  const windows = [5.38, 7.90];
  const counter = new THREE.Group();
  counter.add(windowSign.face);
  scene.add(counter);
  box(counter, m.panel, 6.64, .54, -3.69, 5.10, 1.08, 1.04).receiveShadow = true;
  box(counter, m.steel, 6.64, 1.11, -3.63, 5.26, .13, 1.32);
  box(counter, m.frame, 6.64, 4.28, -3.94, 5.11, .56, .42);
  for (const x of [4.08, 6.64, 9.20]) box(counter, m.frame, x, 2.70, -3.94, .14, 2.68, .23);
  for (const x of windows) {
    box(counter, m.window, x, 2.68, -3.96, 2.42, 2.55, .055);
    box(counter, m.dark, x, 1.20, -3.44, 1.52, .032, .67);
    box(counter, m.steel, x, 1.38, -3.85, 1.31, .15, .20);
    box(counter, m.lampTeal, x, 1.46, -3.74, .74, .035, .026);
  }
  addVaultCounterProps(counter, m, windows);

  // 卷帘门保留车道洞口，灯光照亮门框与地面的警示条纹。
  const dispatchBay = new THREE.Group(), shutter = new THREE.Group();
  shutter.position.set(-8.35, 3.96, -6.20);
  dispatchBay.add(shutter, dispatch.face);
  scene.add(dispatchBay);
  const slats = Array.from({ length: 15 }, (_, i) => ({ position: [0, -i * .066, .02], color: i % 2 ? '#a3b4b3' : '#c3c8bd' }));
  instances(shutter, new BoxGeometry(4.22, .063, .16), m.steel, slats);
  const stripe = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#182023'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d6a24f';
    for (let x = -h; x < w + h; x += 72) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 36, 0);
      ctx.lineTo(x + h + 36, h); ctx.lineTo(x + h, h); ctx.fill();
    }
  }).texture;
  const mStripe = metal('#fff2d1', .17, .57, { map: stripe });
  instances(scene, new BoxGeometry(), mStripe, [
    ...[-10.58, -6.12].map(x => ({ position: [x, 1.95, -6.14], scale: [.26, 3.94, .24] })),
    { position: [-8.35, .019, -4.95], scale: [4.2, .018, .36] },
    { position: [-6.23, .023, -3.50], rotation: [0, Math.PI / 2, 0], scale: [2.55, .018, .28] },
  ]);
  // 铭牌装在卷帘门的横梁上，推车停在隔离线内侧。
  box(dispatchBay, m.frame, -8.22, 4.29, -6.02, 3.30, .59, .35);
  addVaultCart(scene, m);
  box(scene, m.dark, -8.35, 1.64, -13.5, 4.3, 3.3, .16);
  for (const x of [-10.49, -6.21]) box(dispatchBay, m.frame, x, 1.65, -7.64, .12, 3.30, 2.95);
  for (const x of [-9.46, -7.24]) box(scene, m.lampWarm, x, 2.91, -8.95, .66, .07, .09);

  // 柜门、锁芯与黄铜拉手分批实例化，编号共用一张铭牌图集。
  const cabinets = [];
  const ids = canvasTexture(1024, 768, (ctx, w, h) => {
    ctx.font = '700 74px ' + font;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 48; i++) {
      const x = i % 8 * w / 8, y = Math.floor(i / 8) * h / 6;
      ctx.fillStyle = '#ae915d'; ctx.fillRect(x, y, w / 8, h / 6);
      ctx.fillStyle = '#564125'; ctx.fillRect(x + 7, y + 8, w / 8 - 14, h / 6 - 16);
      ctx.fillStyle = '#f2ddb0';
      ctx.fillText(String(i + 1).padStart(2, '0'), x + w / 16, y + h / 12);
    }
  }).texture;
  for (let i = 0; i < 48; i++) {
    const x = 4.55 + i % 8 * .62, y = 2.05 + Math.floor(i / 8) * .55;
    cabinets.push({ position: [x, y, -5.99], color: ['#b3bdba', '#97a8a7', '#899999'][i % 3] });
  }
  instances(scene, new BoxGeometry(.56, .49, .18), m.steel, cabinets);
  instances(scene, new CylinderGeometry(.041, .041, .047, 12).rotateX(Math.PI / 2), m.brass,
    cabinets.map(({ position: [x, y, z] }) => ({ position: [x + .17, y - .07, z + .11] })));
  const pull = new TorusGeometry(.070, .016, 5, 10, Math.PI).rotateX(Math.PI / 2);
  instances(scene, pull, m.brass,
    cabinets.map(({ position: [x, y, z] }) => ({ position: [x - .035, y - .105, z + .097] })));
  const labels = [];
  for (const [i, { position: [x, y, z] }] of cabinets.entries()) {
    const part = new THREE.PlaneGeometry(.28, .18);
    const uv = part.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) + i % 8) / 8, (uv.getY(j) + 5 - Math.floor(i / 8)) / 6);
    part.translate(x - .095, y + .07, z + .101);
    labels.push(part);
  }
  const numbering = new THREE.BufferGeometry();
  for (const attribute of ['position', 'normal', 'uv']) {
    numbering.setAttribute(attribute, new THREE.Float32BufferAttribute(labels.flatMap(part =>
      Array.from(part.attributes[attribute].array)), labels[0].attributes[attribute].itemSize));
  }
  numbering.setIndex(labels.flatMap((part, i) => Array.from(part.index.array, x => x + i * 4)));
  labels.forEach(part => part.dispose());
  mesh(scene, numbering, basic('#ffffff', { map: ids }), 0, 0, 0);

  function localize() {
    windowSign.paint(t('vaultWindow'));
    pneumatic.paint(t('vaultPneumatics'));
    dispatch.paint(t('vaultDispatch'));
    localizeHours();
  }
  return { localize, facilities: [['deposit', counter, windowSign.face], ['dispatch', dispatchBay, dispatch.face]] };
}

function treasuryArchitecture(scene, m) {
  const height = 18.9, wallX = 12.65, rear = -6.5, front = 24;
  const structure = [];
  const rails = [];
  const panels = [];
  const frames = [];
  const locks = [];
  const lamps = [];
  const add = (items, x, y, z, w, h, d) => items.push({ position: [x, y, z], scale: [w, h, d] });
  add(structure, 0, height, 9, 25.8, .52, 32);
  add(structure, 0, 13.65, rear, 25.8, 10.5, .52);
  add(structure, 0, 9.1, front, 25.8, 18.2, .49);
  for (const side of [-1, 1]) {
    const x = side * wallX;
    // 左侧保留原运钞车通道，新增结构从其上缘开始连续跨过。
    for (const [y, z, h, d] of side < 0
      ? [[2.2, -4.95, 4.4, 3.1], [2.2, 13.35, 4.4, 20.9], [11.65, 8.65, 14.5, 30.7]]
      : [[9.4, 8.65, 18.8, 30.7]]) add(structure, x, y, z, .6, h, d);
    for (const y of [7.3, 12.65]) {
      add(structure, x - side * 1.1, y, 8.35, 2.6, .51, 29.6);
      add(rails, x - side * 2.37, y + 1.10, 8.35, .11, .11, 29.6);
      add(rails, x - side * 2.37, y + .37, 8.35, .075, .068, 29.6);
      add(lamps, x - side * 2.38, y - .22, 8.35, .08, .069, 29.5);
      for (let i = 0; i <= 24; i++) add(rails, x - side * 2.37, y + .69, -6.2 + i * 1.22, .06, .9, .06);
    }
    for (const z of [-4, 1.4, 6.8, 12.2, 17.6, 23]) {
      add(structure, x - side * .55, 11.55, z, .8, 14.6, .65);
      add(lamps, x - side * 1.02, 15.1, z, .06, 2.18, .12);
    }
    for (const y of [5.1, 8.91, 10.79, 14.3, 16.18]) {
      for (let i = 0; i < 17; i++) {
        const z = -5.5 + i * 1.62;
        if (side < 0 && y === 5.1 && z < 3.2) continue;
        add(frames, x - side * .34, y, z, .17, 1.72, 1.47);
        add(panels, x - side * .43, y, z, .09, 1.47, 1.26);
        add(locks, x - side * .50, y - .13, z + .32, .09, .12, .28);
      }
    }
  }
  // 拱肩和顶环在反射通道各使用一批，细小保险柜面板只提交一次。
  for (const x of [-6.26, 6.26]) {
    add(structure, x, 6.15, -6.22, .94, 12.3, .93);
    add(lamps, x, 10.05, -5.71, .11, 4.26, .07);
  }
  for (const x of [-10.4, -7.8, 7.8, 10.4]) {
    add(frames, x, 12.8, -6.18, 1.92, 5.88, .29);
    add(panels, x, 12.8, -6.0, 1.68, 5.60, .16);
    add(lamps, x, 14.56, -5.90, .84, .074, .09);
  }
  for (const z of [-4.8, 1.7, 8.2, 14.7]) add(structure, 0, 17.7, z, 25.3, .63, .74);
  const unit = new BoxGeometry(1, 1, 1);
  for (const [items, material, reflected] of [
    [structure, m.frame, true], [panels, m.panel], [frames, m.dark], [rails, m.brass], [locks, m.brass], [lamps, m.lampWarm, true],
  ]) {
    const object = instances(scene, unit, material, items);
    if (reflected) object.layers.enable(REFLECTION);
  }
  const arch = new TorusGeometry(6.22, .33, 10, 64, Math.PI);
  mesh(scene, arch, m.brass, 0, 7.27, -5.96).layers.enable(REFLECTION);
  for (const [y, radius, z] of [[16.65, 5.7, -1.3], [17.25, 4.1, -1.3], [17.64, 2.2, -1.3],
    [16.65, 5.7, 13.0], [17.25, 4.1, 13.0]]) {
    const support = new TorusGeometry(radius, .16, 10, 64).rotateX(-Math.PI / 2);
    const diffuser = new TorusGeometry(radius, .063, 8, 64).rotateX(-Math.PI / 2);
    mesh(scene, support, m.brass, 0, y, z);
    mesh(scene, diffuser, m.lampWarm, 0, y - .153, z).layers.enable(REFLECTION);
  }
  const x = .48, z = 3.65;
  box(scene, m.dark, x, .47, z, 4.65, .92, 2.88).layers.enable(REFLECTION);
  box(scene, m.brass, x, .96, z, 4.72, .10, 2.92);
  box(scene, m.window, x, 1.92, z, 4.58, .036, 2.74);
  for (const side of [-1, 1]) {
    box(scene, m.window, x, 1.46, z + side * 1.36, 4.62, .9, .022);
    box(scene, m.window, x + side * 2.30, 1.46, z, .022, .9, 2.72);
    box(scene, m.lampWarm, x, 1.03, z + side * 1.31, 4.49, .049, .055);
  }
  const bars = [];
  for (let row = 0; row < 4; row++) for (let column = 0; column < 10; column++) {
    const levels = 2 + (row + column * 3) % 4;
    for (let i = 0; i < levels; i++) bars.push({ position: [x - 1.94 + column * .43, 1.08 + i * .128, z - .92 + row * .62],
      scale: [1, 1, 1.8], color: (row + i + column) % 3 ? '#d49f47' : '#edc178' });
  }
  instances(scene, new CylinderGeometry(.225, .272, .111, 4).rotateY(Math.PI / 4), metal('#ffffff', .68, .33), bars);
}

export function buildHall(scene) {
  const concrete = textureNoise(true), brushed = textureNoise(false);
  const m = {
    wall: metal('#77716b', .04, .88, { map: concrete, bumpMap: concrete, bumpScale: .14 }),
    panel: metal('#566567', .49, .65, { map: brushed }),
    floor: metal('#696a62', .26, .34, { map: concrete, bumpMap: concrete, bumpScale: .028, transparent: true, opacity: .83 }),
    steel: metal('#b1c0c0', .60, .42, { map: brushed, bumpMap: brushed, bumpScale: .025 }),
    brass: metal('#c5ab73', .50, .42),
    frame: metal('#3b4a4c', .40, .52),
    dark: metal('#253535', .28, .71),
    lampWarm: glow('#ffc383', 2.2), lampCool: glow('#a4dbfe', 1.9),
    lampTeal: glow('#73f9ee', 2), emergency: glow('#f24f31', 2.3),
    glass: metal('#73bfcd', .21, .18, { transparent: true, opacity: .22, depthWrite: false }),
    window: metal('#91c7ca', .16, .15, { transparent: true, opacity: .18, depthWrite: false }),
  };

  const floorGeometry = new THREE.PlaneGeometry(30, 33).rotateX(-Math.PI / 2);
  mesh(scene, floorGeometry, m.floor, 0, .012, 8).receiveShadow = true;
  const mirrorShader = Reflector.ReflectorShader;
  const mirror = new Reflector(new THREE.PlaneGeometry(30, 33), {
    textureWidth: 768, textureHeight: 448, multisample: 0, clipBias: .003,
    // 轻微散射模拟粗糙地面，在线性空间采样，保留实物色调。
    shader: { ...mirrorShader, fragmentShader: mirrorShader.fragmentShader.replace(
      'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',
      `vec2 uv = vUv.xy / vUv.w;
      vec2 x = vec2(1.6 / 768.0, 0.0);
      vec2 y = vec2(0.0, 1.6 / 448.0);
      vec3 reflected = base.rgb * 0.40 + 0.15 * (
        texture2D(tDiffuse, uv - x).rgb + texture2D(tDiffuse, uv + x).rgb +
        texture2D(tDiffuse, uv - y).rgb + texture2D(tDiffuse, uv + y).rgb);
      gl_FragColor = vec4(reflected, 1.0);`) },
  });
  // 反射层保留门、灯、结构和移动物体。细部在主通道完整绘制。
  mirror.camera.layers.set(REFLECTION);
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.z = 8;
  scene.add(mirror);
  const endWall = box(scene, m.wall, 2.54, 4.25, -6.41, 17.45, 8.5, .48);
  endWall.receiveShadow = true;
  endWall.layers.enable(REFLECTION);
  box(scene, m.wall, -11.53, 4.25, -6.41, 1.80, 8.5, .48);
  box(scene, m.wall, -8.36, 6.36, -6.41, 4.76, 4.28, .48);
  treasuryArchitecture(scene, m);
  for (const z of [-2.9, 2.4]) box(scene, m.frame, -17.0, 1.75, z, 10, 3.5, .18);
  box(scene, m.dark, -17.2, -.072, -.25, 10, .135, 5.3);
  for (const x of [-11.28, 11.28, -4.52, 4.32]) box(scene, m.frame, x, 4.36, -5.98, .25, 8.16, .25);
  const panels = [], rivets = [], rails = [];
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = -5.5 + i * 1.73;
    if (side === -1 && z > -3.65 && z < 3.16) continue;
    panels.push({ position: [side * 11.52, 1.34, z] });
    for (const dy of [-.96, .96]) for (const dz of [-.76, .76])
      rivets.push({ position: [side * 11.43, 1.34 + dy, z + dz], rotation: [0, 0, Math.PI / 2] });
    rails.push({ position: [side * 11.51, 5.42, z] });
  }
  instances(scene, new BoxGeometry(.13, 2.22, 1.66), m.panel, panels).receiveShadow = true;
  instances(scene, new CylinderGeometry(.044, .044, .055, 8), m.steel, rivets);
  instances(scene, new BoxGeometry(.13, .15, 1.74), m.frame, rails);

  const seams = [];
  for (let i = 0; i < 12; i++) seams.push({ position: [-11 + i * 2, .016, 2], scale: [1, 1, 20] });
  for (let i = 0; i < 10; i++) seams.push({ position: [0, .016, -6 + i * 2], rotation: [0, Math.PI / 2, 0], scale: [1, 1, 24] });
  instances(scene, new BoxGeometry(.017, .004, 1), m.dark, seams);
  const track = [];
  for (let i = 0; i < 18; i++) {
    const f = .18 + i * .041;
    const p = roadPath.getPointAt(f), dir = roadPath.getTangentAt(f);
    for (const sign of [-1, 1]) track.push({
      position: [p.x + sign * dir.z * 1.48, .018, p.z - sign * dir.x * 1.48],
      rotation: [0, Math.atan2(dir.x, dir.z), 0],
    });
  }
  instances(scene, new BoxGeometry(.065, .007, .54), basic('#ad8a51'), track);

  for (const x of [-10.3, 10.3]) {
    box(scene, m.dark, x, 6.41, -5.94, .51, .24, .25);
    box(scene, m.emergency, x, 6.42, -5.79, .36, .13, .085);
  }

  buildPipework(scene, m);
  const fixtures = buildFixtures(scene, m);
  const door = buildDoor(scene, m);
  const guide = (curve, radius, mat) => mesh(scene, vaultTube(curve, 56, radius, 10), mat, 0, 0, 0);
  guide(path(depositPath.points.map(({ x, y, z }) => [x, y - .23, z])), .064, m.brass);
  guide(path(depositPath.points.map(({ x, y, z }) => [x, y - .27, z + .17])), .034, m.steel);

  const sky = new THREE.HemisphereLight('#e7d9cc', '#535b61', 2.12);
  const task = new THREE.SpotLight('#ffd1a0', 181, 23, .60, .49, 1.3);
  task.position.set(1.3, 11.5, 1.6);
  task.target.position.set(0, 5.7, -5.3);
  task.castShadow = true;
  task.shadow.mapSize.set(1024, 1024);
  task.shadow.camera.near = .5;
  task.shadow.camera.far = 20;
  task.shadow.normalBias = .045;
  task.shadow.bias = -.0003;
  const fill = new THREE.DirectionalLight('#bad9ee', 1.19);
  fill.position.set(-5, 8, 3);
  for (const light of [sky, task, fill]) light.layers.enable(REFLECTION);
  scene.add(sky, task, task.target, fill);
  for (const x of [-8.4, 7.5]) {
    const spot = new THREE.PointLight('#acd8fc', 45, 10, 1.6);
    spot.position.set(x, 5.55, -2.85);
    spot.layers.enable(REFLECTION);
    scene.add(spot);
  }

  let lastText, lastMoney;
  return { ...fixtures, mirror, task, door, facilities: [['door', door.root, door.face], ...fixtures.facilities], updateGauge(raw, lastAt) {
    const age = lastAt == null ? null : Math.max(0, Math.floor((Date.now() - lastAt) / 60_000));
    const text = age == null ? t('vaultNoEntry') : t('vaultIdle', { n: age });
    const amount = money(raw);
    if (text !== lastText) { door.idle.paint(text); lastText = text; }
    if (amount !== lastMoney) { door.readout.paint(amount); lastMoney = amount; }
  } };
}
