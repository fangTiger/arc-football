import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../render/textures.js';
import { canvasTexture, localizedCanvasTexture } from '../scene-kit.js';
import { formatAmountDetail } from '../amount.js';
import { lang, t } from '../../world/i18n-city.js';
import { idleMinutes } from './rules.js';
import { machineName } from './report.js';
import { sign as label } from '../market-scene.js';
import { AC_UNITS, addStreetMist, buildStreetDetails } from './street-details.js';
import { ALLEY_WIDTH, buildCourtyard, cabinets } from './courtyard.js';

const PALETTE = ['#e4a66e', '#89cbd1', '#d89daa', '#a9cc9a'];
const mono = 'ui-monospace, "PingFang SC", monospace';
const VERTICAL_SIGNS = [
  { zh: ['24H'], en: ['24H'], color: '#dc9e72', x: -2.94, y: 4.35, z: 2.64, yaw: .24 },
  { zh: ['饮', '料'], en: ['SODA'], color: '#85b4b3', x: 3.15, y: 4.44, z: 1.92, yaw: -.24 },
];

function box(parent, material, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function plane(parent, material, x, y, z, w, h, yaw = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  parent.add(mesh);
  return mesh;
}

function batch(group) {
  group.updateMatrixWorld(true);
  const parts = new Map();
  for (const mesh of group.children.slice()) {
    if (!mesh.isMesh || Array.isArray(mesh.material)) continue;
    if (!parts.has(mesh.material)) parts.set(mesh.material, []);
    parts.get(mesh.material).push(mesh);
  }
  for (const [material, meshes] of parts) {
    if (meshes.length === 1) continue;
    const geometries = meshes.map(mesh => mesh.geometry.applyMatrix4(mesh.matrix));
    group.remove(...meshes);
    group.add(new THREE.Mesh(mergeGeometries(geometries), material));
    geometries.forEach(geometry => geometry.dispose());
  }
}

function brickTexture() {
  return canvasTexture(1024, 512, (g, w, h) => {
    const random = rng(824);
    g.fillStyle = '#27272c';
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 12; row++) {
      for (let col = -1; col < 16; col++) {
        const x = col * 64 + row % 2 * 32, y = row * h / 12;
        const shade = Math.floor(random() * 18);
        const fade = g.createLinearGradient(x, y, x, y + 42);
        fade.addColorStop(0, `rgb(${68 + shade},${50 + shade},${49 + shade})`);
        fade.addColorStop(.19, `rgb(${52 + shade},${38 + shade},${39 + shade})`);
        fade.addColorStop(1, `rgb(${34 + shade},${26 + shade},${29 + shade})`);
        g.fillStyle = fade;
        g.fillRect(x + 1, y + 1.5, 61, 40);
      }
    }
    for (let i = 0; i < 12500; i++) {
      g.fillStyle = i % 3 ? '#06060a25' : '#dcc6ae19';
      g.fillRect(random() * w, random() * h, 1 + random() * 9, 1 + random() * 2);
    }
  }).texture;
}

function pavementTexture() {
  return canvasTexture(512, 1024, (g, w, h) => {
    const random = rng(401);
    g.fillStyle = '#171923'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < 37; j++) for (let i = -1; i < 8; i++) {
      const x = i * 64 + (j % 2) * 32, y = j * h / 37;
      const tone = Math.floor(random() * 15);
      g.fillStyle = `rgb(${38 + tone},${41 + tone},${47 + tone})`;
      g.fillRect(x + 1, y + 1, 61, h / 37 - 2);
      g.fillStyle = '#b7bccc26'; g.fillRect(x + 2, y + 1, 59, 1);
    }
    for (let i = 0; i < 19000; i++) {
      g.fillStyle = i % 2 ? '#0003' : '#c7c8dc24';
      g.fillRect(random() * w, random() * h, random() * 13, random() * 2);
    }
  }).texture;
}

function reflectionTexture() {
  return canvasTexture(256, 512, (g, w, h) => {
    const random = rng(418);
    const gradient = g.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, '#fff9'); gradient.addColorStop(.5, '#fff4'); gradient.addColorStop(1, '#fff0');
    g.save(); g.scale(1, 2); g.translate(0, -h / 4);
    g.fillStyle = gradient; g.fillRect(0, h / 4, w, h / 2); g.restore();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 700; i++) {
      g.fillStyle = i % 4 ? '#ffffff40' : '#080a0fe0';
      g.fillRect(random() * w, random() * h, 3 + random() * 57, .5 + random() * 2.5);
    }
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#0004';
    for (let i = 0; i < 65; i++) g.fillRect(0, random() * h, w, 1 + random() * 3);
  }).texture;
}

function neonSign(group, zh, en, color, x, y, z, w, h, yaw = 0) {
  const texture = localizedCanvasTexture(1024, 320, (g, width, height) => {
    g.fillStyle = '#14121d'; g.fillRect(0, 0, width, height);
    g.strokeStyle = color; g.shadowBlur = 21; g.shadowColor = color;
    g.lineWidth = 4; g.strokeRect(18, 18, width - 36, height - 36);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 102px ' + mono;
    g.fillStyle = '#fff1dd';
    g.fillText(lang() === 'zh' ? zh : en, width / 2, height / 2, width - 90);
  });
  return plane(group, new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(1.5) }), x, y, z, w, h, yaw);
}

function verticalSign(group, { zh, en, color, x, y, z, yaw }) {
  const texture = localizedCanvasTexture(192, 376, (g, w, h) => {
    g.fillStyle = '#1b1725'; g.fillRect(0, 0, w, h);
    g.fillStyle = g.strokeStyle = g.shadowColor = color;
    g.shadowBlur = 9; g.lineWidth = 3;
    g.strokeRect(12, 12, w - 24, h - 24);
    const lines = lang() === 'zh' ? zh : en;
    g.font = `bold ${lines.length === 1 ? 76 : 120}px ${mono}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((line, i) => g.fillText(line, w / 2, h * (i + 1) / (lines.length + 1), w - 40));
  });
  plane(group, new THREE.MeshBasicMaterial({ map: texture }), x, y, z, .78, 1.53, yaw);
}

function buildMachine(scene, index, { x, y, z, yaw }) {
  const color = PALETTE[index], shell = new THREE.Group();
  shell.position.set(x, y, z);
  shell.rotation.y = yaw;
  shell.name = 'vending-cabinet-' + (index + 1);
  shell.userData.machine = index;
  scene.add(shell);
  const coat = new THREE.MeshStandardMaterial({ color: '#283144', metalness: .52, roughness: .31 });
  const frame = new THREE.MeshStandardMaterial({ color: '#151c26', metalness: .45, roughness: .35 });
  const silver = new THREE.MeshStandardMaterial({ color: '#86929e', metalness: .65, roughness: .29 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) });
  box(shell, coat, 0, 1.39, 0, 1.85, 2.72, .95);
  box(shell, frame, 0, .13, .07, 1.93, .22, 1.02);
  box(shell, silver, 0, 2.76, .02, 1.97, .085, 1.02);
  box(shell, frame, -.20, 1.57, .49, 1.34, 1.66, .085);
  box(shell, lamp, -.88, 1.51, .55, .026, 2.36, .033);
  box(shell, lamp, .88, 1.51, .53, .026, 2.36, .033);
  box(shell, lamp, 0, 2.68, .54, 1.78, .033, .032);
  for (let i = 0; i < 6; i++) box(shell, frame, .49 + i * .052, .34, .495, .021, .17, .016);

  const items = canvasTexture(512, 512, (g, w, h) => {
    const random = rng(72 + index);
    const glow = g.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, '#121724'); glow.addColorStop(.5, '#243147'); glow.addColorStop(1, '#101622');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) {
      const base = 152 + row * 164;
      for (let col = 0; col < 6; col++) {
        const x = 19 + col * 81, top = base - (61 + random() * 30 + (index === 0 ? 26 : 0));
        const fill = g.createLinearGradient(x, top, x + 59, top);
        fill.addColorStop(0, '#212335');
        fill.addColorStop(.3, PALETTE[(row + col + index) % 4]);
        fill.addColorStop(.74, row % 2 ? '#e9d8ad' : '#c7d2dc');
        fill.addColorStop(1, '#242536');
        g.fillStyle = fill;
        if (index === 0) {
          g.fillRect(x + 15, top - 8, 27, 14);
          g.fillRect(x + 5, top + 5, 48, base - top - 5);
        } else if (index === 2) {
          g.fillRect(x, top + 17, 61, base - top - 17);
          g.fillRect(x - 3, top + 14, 67, 6);
        } else if (index === 3) {
          g.beginPath();
          g.ellipse(x + 29, base - 37, 30, 35, 0, 0, Math.PI * 2);
          g.fill();
        } else g.fillRect(x, top, 58, base - top);
        g.fillStyle = '#f9f4da'; g.fillRect(x + 5, top + 7, 48, 5);
        g.fillStyle = '#162839aa'; g.fillRect(x + 5, top + 40, 48, 25);
        g.fillStyle = '#f1e1c4ab'; g.fillRect(x + 14, top + 51, 30, 3);
      }
      g.fillStyle = '#c4d5d7'; g.fillRect(0, base, w, 7);
      g.fillStyle = '#43516a'; g.fillRect(0, base + 7, w, 13);
      for (let col = 0; col < 6; col++) {
        g.fillStyle = '#ffecca'; g.fillRect(23 + col * 81, base + 8, 32, 8);
      }
    }
    g.fillStyle = '#accbff24';
    g.beginPath(); g.moveTo(10, 0); g.lineTo(113, 0); g.lineTo(496, h); g.lineTo(457, h); g.fill();
    g.beginPath(); g.moveTo(64, 0); g.lineTo(72, 0); g.lineTo(455, h); g.lineTo(447, h); g.fill();
  });
  plane(shell, new THREE.MeshBasicMaterial({ map: items.texture }), -.20, 1.49, .538, 1.23, 1.48);
  for (const y of [.99, 1.48, 1.97]) box(shell, silver, -.20, y, .54, 1.23, .024, .03);
  box(shell, silver, .60, 1.56, .51, .36, .77, .082);
  box(shell, frame, .60, 1.59, .558, .25, .53, .041);
  box(shell, lamp, .60, 1.77, .581, .122, .036, .018);
  box(shell, silver, .60, 1.62, .586, .13, .032, .028);
  box(shell, frame, .60, 1.62, .602, .082, .012, .009);
  box(shell, lamp, .731, 1.62, .585, .039, .022, .016);
  box(shell, frame, -.13, .47, .514, 1.24, .34, .082);
  box(shell, frame, -.13, .47, .560, 1.11, .23, .024);
  box(shell, silver, .930, 1.85, .18, .022, .29, .44);
  const number = label(shell, .40, .25, .943, 1.85, .18, {
    fill: '#202531', ink: color, border: '#596674', size: 142, aspectCorrect: true,
  });
  number.face.rotation.y = Math.PI / 2;
  number.paint(String(index + 1).padStart(2, '0'));
  // 正面同步印上编号，斜视或排成一列时仍能辨认。
  plane(shell, number.face.material, .60, 1.414, .604, .22, .13);
  batch(shell);

  const flash = box(shell, new THREE.MeshBasicMaterial({ color: '#26313d' }), -.13, .552, .574, 1.04, .024, .010);
  const product = box(shell, new THREE.MeshBasicMaterial({ color }), -.22, .47, .59, .16, .10, .088);
  product.visible = false;
  const display = canvasTexture(768, 144);
  plane(shell, new THREE.MeshBasicMaterial({ map: display.texture }), 0, 2.37, .565, 1.73, .404);
  const category = label(shell, 1.60, .22, -.025, 2.63, .566, {
    fill: '#161c20', ink: color, border: '#695744', size: 118,
  });
  category.paint(() => t('vdCategory' + index));
  shell.updateMatrixWorld(true);
  const at = (x, y, z) => shell.localToWorld(new THREE.Vector3(x, y, z));
  const slot = at(.60, 1.62, .64), front = at(-.31, 0, 1.18), runner = at(.60, 0, .98);
  let signature;
  return { shell, front, runner, slot, color, lamp, flash, product, index, redraw(data, now, flip, standby) {
    const { last, sales } = data;
    const minutes = last ? idleMinutes(last, now) : null;
    const idle = standby != null;
    const key = [sales.length, last?.ref.tx, last?.ref.logIndex, minutes, flip, standby].join(':');
    if (signature === key) return;
    signature = key;
    const priceText = amount => formatAmountDetail(amount).replace(/0+$/, '').replace(/\.$/, '');
    const price = last ? priceText(last.amount) : '—';
    display.redraw((g, w, h) => {
      g.fillStyle = '#08111b'; g.fillRect(0, 0, w, h);
      g.fillStyle = color; g.fillRect(0, 0, 8, h);
      if (idle) {
        const prices = [...new Set([last?.amount, ...data.recent.slice(-8).map(sale => sale.amount)])]
          .filter(Number.isFinite).slice(0, 3).map(amount => priceText(amount) + ' USDC');
        const tags = [t('vdStandby'), machineName(index), ...(prices.length ? prices : [t('vdWaiting')])];
        g.font = 'bold 47px ' + mono; g.fillStyle = '#bed0cf';
        g.fillText(tags[standby % tags.length], 26, 86, w - 52);
        return;
      }
      if (flip) { g.fillRect(0, 69, w, 4); return; }
      g.font = 'bold 51px ' + mono; g.fillStyle = '#fff3dc';
      g.fillText(t('vdSold', { n: sales.length }), 26, 61, 472);
      g.font = '29px ' + mono; g.fillStyle = color;
      g.fillText(minutes == null ? t('vdWaiting') : minutes >= 5 ? t('vdSince', { n: minutes }) : machineName(index), 27, 117, 415);
      g.textAlign = 'right'; g.font = 'bold 49px ' + mono;
      g.fillText(price, 737, 64, 232);
      g.font = '24px ' + mono;
      g.fillText(last?.priceTag ? t('vdPrice') : 'USDC', 737, 117, 235);
      g.textAlign = 'left';
    });
  }, invalidate() { signature = null; } };
}

export function buildAlley(scene) {
  const structure = new THREE.Group();
  scene.add(structure);
  const widthScale = ALLEY_WIDTH / 8.6;
  structure.scale.x = widthScale;
  const brick = brickTexture(), ground = pavementTexture();
  brick.wrapS = brick.wrapT = ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(5, 2); ground.repeat.set(1, 3);
  brick.anisotropy = ground.anisotropy = 4;
  const masonry = new THREE.MeshStandardMaterial({ map: brick, bumpMap: brick, bumpScale: .054, roughness: .87 });
  const asphalt = new THREE.MeshStandardMaterial({ map: ground, bumpMap: ground, bumpScale: .024, roughness: .39 });
  plane(structure, asphalt, 0, 0, -9, 8.6, 40).rotation.x = -Math.PI / 2;
  for (const side of [-1, 1]) plane(structure, masonry, side * 4.04, 5.4, -7.0, 36, 10.8, -side * Math.PI / 2);

  const iron = new THREE.MeshStandardMaterial({ color: '#38404d', metalness: .65, roughness: .55 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#554f55', roughness: .82, map: ground });
  const cream = new THREE.MeshStandardMaterial({ color: '#959491', metalness: .36, roughness: .69 });
  for (const side of [-1, 1]) {
    box(structure, concrete, side * 3.82, .095, -9, .36, .19, 40);

  }
  for (const side of [-1, 1]) {
    box(structure, iron, side * 3.10, 2.72, 9.34, .12, 5.44, .14);
    for (let i = 0; i < 7; i++) box(structure, iron, side * (2.65 + i * .19), 5.46, 9.22, .18, .09, 2.77);
    box(structure, iron, side * 3.22, 5.39, 10.7, 1.57, .15, .13);
  }
  for (const [x, z] of [[-3.15, 9.4], [-3.54, -.4], [-3.52, -13.4], [3.50, -18.3]]) {
    box(structure, iron, x, 2.17, z, .1, 4.34, .10);
    const reach = x < 0 ? .32 : -.32;
    box(structure, iron, x + reach, 4.29, z, .72, .073, .084);
    box(structure, cream, x + 2 * reach, 4.24, z, .40, .12, .39);
    box(structure, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe3b1').multiplyScalar(2) }),
      x + 2 * reach, 4.17, z, .33, .031, .30);
  }
  for (const { x, y, z, yaw } of VERTICAL_SIGNS) {
    const wall = Math.sign(x) * 3.96;
    box(structure, iron, x - .033 * Math.sin(yaw), y, z - .033 * Math.cos(yaw), .78, 1.53, .06).rotation.y = yaw;
    for (const offset of [-.49, .49]) box(structure, iron, (x + wall) / 2, y + offset, z - .068, Math.abs(wall - x), .047, .066);
  }
  batch(structure);

  // 扩展既有街道的两侧立面，新增步道与店面使用实际世界尺寸。
  const fixtures = new THREE.Group();
  fixtures.scale.x = widthScale;
  scene.add(fixtures);
  const spinFan = buildStreetDetails(fixtures);
  const mist = addStreetMist(fixtures);
  buildCourtyard(scene, asphalt, masonry);

  const sign = new THREE.Group();
  sign.scale.x = widthScale;
  scene.add(sign);
  neonSign(sign, '饮料', 'DRINKS', '#75c5c8', 3.74, 3.14, -2.7, 3, .66, -Math.PI / 2);
  neonSign(sign, '零食', 'SNACKS', '#d8ac7b', -3.77, 2.46, 1.4, 2, .63, Math.PI / 2);
  neonSign(sign, '24H', '24H', '#7db8c0', -3.72, 2.63, -13.15, 1.08, .49, Math.PI / 2);
  for (const board of VERTICAL_SIGNS) verticalSign(sign, board);

  const reflect = reflectionTexture();
  function reflection(color, x, z, w, length) {
    const material = new THREE.MeshBasicMaterial({ map: reflect, color, opacity: .62, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = plane(scene, material, x, .012, z, w, length);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    return material;
  }
  const machines = cabinets.map((layout, index) => {
    const machine = buildMachine(scene, index, layout);
    machine.reflection = reflection(machine.color, machine.front.x + .13, machine.front.z + 1.5, 2.27, 5.8);
    return machine;
  });
  const puddleMap = canvasTexture(256, 128, (g, w, h) => {
    const random = rng(8243);
    g.beginPath();
    for (let i = 0; i < 52; i++) {
      const angle = i / 52 * Math.PI * 2, r = .80 + .08 * Math.cos(angle * 5) + .11 * random();
      g.lineTo(w / 2 + r * w / 2 * Math.cos(angle), h / 2 + r * h / 2 * Math.sin(angle));
    }
    g.closePath();
    const sheen = g.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, '#111c2cda');
    sheen.addColorStop(.33, '#384c689e');
    sheen.addColorStop(.54, '#5c6f8fdf');
    sheen.addColorStop(.63, '#1f2b40dc');
    sheen.addColorStop(1, '#10172790');
    g.fillStyle = sheen;
    g.fill();
    g.strokeStyle = '#9aafca4a';
    g.stroke();
    g.clip();
    for (let i = 0; i < 122; i++) {
      g.fillStyle = i % 3 ? '#0b132159' : '#b9cad15e';
      g.fillRect(random() * w, random() * h, 8 + random() * 42, .7 + random() * 1.2);
    }
  }).texture;
  const water = new THREE.MeshBasicMaterial({ map: puddleMap, transparent: true, depthWrite: false });
  for (const [color, x, z, w, d] of [
    ['#ff9cd0', -.48, 5.7, 3.26, 4.75], ['#ffd197', -2.66, 6.73, 1.69, 2.38],
    ['#88d6ff', -1.63, -5.9, 2.41, 3.92], ['#a5d9b9', -.26, -25.9, 2.88, 4.12],
  ]) {
    const surface = plane(scene, water, x, .009, z, w, d);
    surface.rotation.x = -Math.PI / 2;
    surface.renderOrder = 1;
    reflection(color, x, z, w * .91, d * .92).opacity = .89;
  }
  for (const machine of machines) {
    const glow = reflection(machine.color, machine.front.x + .48, machine.front.z - .55, 1.92, 1.28);
    glow.opacity = .86;
  }

  scene.add(new THREE.HemisphereLight('#cfcbde', '#7f6255', 1.17));
  const moon = new THREE.DirectionalLight('#b8cbeb', 1.25);
  moon.position.set(-2, 7, 4); scene.add(moon);
  const lights = [[-5.6, 4, 8.7, '#ffc997', 32], [4.25, 4.3, 5.5, '#ffd2a1', 34],
    [4.86, 3.3, -7.12, '#edb68a', 25], [-5.3, 6.9, -10.2, '#ffd4a0', 30],
    [0, 4, -20, '#edb27d', 45], [0, 3.9, -32, '#ffc08b', 28]];
  for (const [x, y, z, color, intensity] of lights) {
    const light = new THREE.PointLight(color, intensity, 15, 2);
    light.position.set(x, y, z); scene.add(light);
  }

  const drops = new THREE.BufferGeometry(), points = new Float32Array((12 + AC_UNITS.length) * 6);
  drops.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  const drip = new THREE.LineSegments(drops, new THREE.LineBasicMaterial({ color: '#9db8da', transparent: true, opacity: .31 }));
  drip.frustumCulled = false; scene.add(drip);
  function rain(time) {
    mist(time);
    let count = 0;
    for (let i = 0; i < 12 + AC_UNITS.length; i++) {
      const age = (time + i * .817) % (4 + i * .43);
      if (age > .86) continue;
      const unit = AC_UNITS[i - 12];
      const x = widthScale * (unit ? unit[0] * 3.47 : -3.76 + i * .63);
      const y = (unit ? 2.65 : 4.1) - age * age * 4.2;
      if (y < .04) continue;
      const z = unit ? unit[1] + .43 : 10.64 - i % 3 * .05;
      points.set([x, y, z, x, y + .075 + age * .10, z], count * 6);
      count++;
    }
    drops.setDrawRange(0, count * 2); drops.attributes.position.needsUpdate = true;
  }
  return { machines, rain, spinFan };
}
