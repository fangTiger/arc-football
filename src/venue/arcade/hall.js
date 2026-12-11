import { lang } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture, createGlow, localizedCanvasTexture } from '../scene-kit.js';
import { addArcadeProps } from './props.js';

const floor = '#2b2035';
const cabinetPaint = ['#f48779', '#eab671', '#68cdd8', '#b78bee', '#74d4ad', '#df719d'];

function carpet() {
  const { texture } = canvasTexture(640, 640, (ctx, w, h) => {
    ctx.fillStyle = floor;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = i % 4 ? '#5b40677a' : '#1410226f';
      ctx.fillRect((i * 419) % w, (i * 293 + (i % 31) * 17) % h, 1 + i % 3, 2);
    }
    for (let y = 0; y < h; y += 80) for (let x = 0; x < w; x += 80) {
      const dx = x + 40, dy = y + 40;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = (x + y) % 160 ? '#724661' : '#506774';
      ctx.lineWidth = 3;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.restore();
      ctx.fillStyle = '#9f637e';
      ctx.fillRect(dx - 2, dy - 2, 4, 4);
      ctx.fillStyle = '#8982a6';
      ctx.fillRect(x + 5, y + 5, 2, 2);
    }
    ctx.strokeStyle = '#493951';
    ctx.lineWidth = 4;
    for (let i = 0; i < w; i += 80) {
      ctx.strokeRect(i, 0, 1, h);
      ctx.strokeRect(0, i, w, 1);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = 8;
  return texture;
}

function sideDecal() {
  return canvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#151928';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e5dadc';
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, 114, 242);
    ctx.fillStyle = '#ece2d3';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(10, 65 + 31 * i); ctx.lineTo(118, 24 + 31 * i);
      ctx.lineTo(118, 41 + 31 * i); ctx.lineTo(10, 82 + 31 * i); ctx.fill();
    }
    ctx.fillStyle = '#aa9ba6';
    ctx.fillRect(19, 213, 88, 4);
    ctx.fillRect(26, 224, 74, 3);
  }).texture;
}

function backWallNeon(root, limits) {
  const { texture } = canvasTexture(768, 128, (ctx, w, h) => {
    ctx.font = '650 91px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.shadowColor = '#ef78b7';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 5;
    ctx.strokeText('HIGH SCORE', w / 2, h / 2, w - 56);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fbb6d3';
    ctx.strokeText('HIGH SCORE', w / 2, h / 2, w - 56);
  });
  mesh(root, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false,
  }), -.7, 4.015, -5.60, 5.55, .92);

  // 左侧叠放菱形，右侧用一段折线呼应。
  const paths = [
    [-4.75, '#db8bbe', [[-.95, 0], [-.39, .32], [.17, 0], [-.39, -.32], [-.95, 0]]],
    [-4.75, '#7dcddc', [[-.18, 0], [.38, .32], [.94, 0], [.38, -.32], [-.18, 0]]],
    [limits - 4.72, '#e4ae86', [[-.87, -.19], [-.51, .20], [-.15, -.19], [.21, .20], [.57, -.19], [.93, .20]]],
  ];
  const segments = batch(root, new THREE.CylinderGeometry(.5, .5, 1, 8), lit('#fff'),
    paths.reduce((sum, [, , points]) => sum + points.length - 1, 0));
  segments.name = '后墙霓虹灯管';
  for (const [offset, color, points] of paths) {
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1], [nx, ny] = points[i];
      instance(segments, segments.count, offset + (x + nx) / 2, 4.04 + (y + ny) / 2, -5.54,
        .034, Math.hypot(nx - x, ny - y) + .025, .034, color, 0, Math.atan2(ny - y, nx - x) - Math.PI / 2);
    }
  }
}

function floorLights(root, points) {
  const { texture } = canvasTexture(96, 96, (ctx, w, h) => {
    const fade = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    fade.addColorStop(0, '#ffffffc0');
    fade.addColorStop(.40, '#ffffff70');
    fade.addColorStop(.73, '#ffffff25');
    fade.addColorStop(1, '#ffffff00');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  });
  const pools = batch(root, new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: texture, transparent: true, opacity: .27, depthWrite: false, blending: THREE.AdditiveBlending,
    }), points.length);
  pools.name = '街机地面光斑';
  points.forEach(({ x, z }, i) => instance(pools, i, x, .012, z + 1.39,
    2.30, 1, 2.88, cabinetPaint[i % cabinetPaint.length]));
}

function profileShape(points, width) {
  // 侧板从轮廓内的一点展开，折边逐面保留法线。
  const vertices = [];
  const face = (a, b, c) => vertices.push(...a, ...b, ...c);
  const side = width / 2;
  for (const [i, [z, y]] of points.entries()) {
    const [nextZ, nextY] = points[(i + 1) % points.length];
    const a = [-side, y, z], b = [-side, nextY, nextZ];
    const c = [side, y, z], d = [side, nextY, nextZ];
    face([-side, 1.5, 0], a, b);
    face([side, 1.5, 0], d, c);
    face(a, c, d);
    face(a, d, b);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function poster(root, x, y, z, title, color, variant, rotation = 0) {
  const panel = new THREE.Group();
  panel.position.set(x, y, z);
  panel.rotation.y = rotation;
  root.add(panel);
  const texture = localizedCanvasTexture(224, 290, ctx => {
    ctx.fillStyle = '#261d33';
    ctx.fillRect(0, 0, 224, 290);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.strokeRect(9, 9, 206, 272);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (variant) {
      ctx.moveTo(112, 46); ctx.lineTo(183, 109); ctx.lineTo(112, 174); ctx.lineTo(41, 109); ctx.closePath();
    } else ctx.arc(112, 109, 55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#261d33';
    for (let i = 0; i < 6; i++) ctx.fillRect(40, 117 + 8 * i, 144, 2 + i);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fce1bb';
    ctx.font = '800 29px monospace';
    ctx.fillText(title(), 112, 228);
    ctx.strokeStyle = '#b66b87';
    ctx.beginPath(); ctx.moveTo(68, 251); ctx.lineTo(156, 251); ctx.stroke();
  });
  mesh(panel, cube, surface('#111825'), 0, 0, 0, .85, 1.13, .09);
  mesh(panel, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture }), 0, 0, .049, .75, 1.02);
}

function fortuneBooth(root, x, z, { texture, entry }) {
  const booth = new THREE.Group();
  booth.position.set(x, 0, z);
  root.add(booth);
  const timber = surface('#875038', { roughness: .72 });
  const crimson = surface('#773329');
  const lacquer = surface('#563128');
  const gold = surface('#c59352', { metalness: .24, roughness: .43 });
  const lantern = surface('#f23e31', { emissive: '#ff3825', emissiveIntensity: .72 });
  const box = (material, ...size) => mesh(booth, cube, material, ...size);
  box(timber, 0, 1.58, -.69, 2.82, 3.12, .16);
  box(lacquer, 0, .09, .04, 3.09, .18, 2.12);
  for (const side of [-1, 1]) for (const depth of [-.64, .81]) {
    box(timber, side * 1.36, 1.62, depth, .18, 3.05, .18);
    box(gold, side * 1.36, .23, depth, .22, .13, .22);
  }
  for (const [i, y] of [.49, .83, 1.17, 1.51, 1.85, 2.19, 2.53, 2.87].entries()) {
    box(i % 2 ? timber : lacquer, 0, y, -.587, 2.62, .025, .022);
  }
  for (const side of [-1, 1]) {
    const slope = box(crimson, side * .85, 3.32, .08, 1.81, .16, 2.1);
    slope.rotation.z = -side * .22;
    box(timber, side * .85, 3.12, .99, 1.78, .13, .13).rotation.z = -side * .22;
  }
  box(gold, 0, 3.56, .09, .13, .10, 2.13);
  const plaque = localizedCanvasTexture(210, 156, (ctx, w, h) => {
    ctx.fillStyle = '#9f2621'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f1bd78'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fff0bf'; ctx.font = '750 106px system-ui, "PingFang SC", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lang() === 'zh' ? '易' : '☷', w / 2, h / 2 + 4);
  });
  mesh(booth, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: plaque }), 0, 3.04, 1.09, .70, .52);
  const body = box(lacquer, 0, 1.16, .52, 2.24, .17, .79);
  box(timber, 0, .69, .53, 1.96, .83, .61);
  box(gold, 0, 1.05, .844, 1.84, .036, .03);
  box(lacquer, 0, 2.02, -.01, 1.91, 1.28, .17);
  const screen = mesh(booth, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture }),
    0, 2.02, .079, 1.74, 1.16);
  const cap = new THREE.CylinderGeometry(.5, .5, 1, 16);
  const shade = new THREE.SphereGeometry(.5, 18, 12);
  for (const side of [-1, 1]) {
    const sx = side * 1.12;
    mesh(booth, cap, gold, sx, 2.85, .95, .045, .38, .045);
    mesh(booth, shade, lantern, sx, 2.63, .95, .35, .34, .35);
    for (const offset of [-.16, .16]) mesh(booth, cap, gold, sx, 2.63 + offset, .95, .18, .042, .18);
    mesh(booth, cap, crimson, sx, 2.38, .95, .073, .13, .073);
  }
  mesh(booth, new THREE.CylinderGeometry(.54, .43, 1, 18, 1, true), gold, .97, 1.395, .56, .24, .30, .24);
  mesh(booth, cap, lacquer, .97, 1.51, .56, .23, .03, .23);
  const stalks = batch(booth, cap, surface('#dec98b'), 8);
  for (let i = 0; i < 8; i++) {
    instance(stalks, i, .97 + (i % 3 - 1) * .049, 1.58 + (i % 3) * .043, .50 + Math.floor(i / 3) * .048,
      .017, .29 + i * .014, .017, undefined, 0, (i % 3 - 1) * .18);
  }
  const targets = [];
  booth.traverse(part => {
    if (!part.isMesh) return;
    part.userData.entry = entry;
    targets.push(part);
  });
  return { x, z, screen, body, targets, entry };
}

export function buildHall(scene, width, screens, fortuneScreens) {
  const root = new THREE.Group();
  root.name = 'arcade-hall';
  scene.add(root);
  const plane = new THREE.PlaneGeometry();
  const pink = lit('#ff669d'), cyan = lit('#7de9f3'), ivory = lit('#ffe0a8');
  const dark = surface('#2d354d'), inset = surface('#141724'), tile = surface('#4f3850');
  const trim = surface('#673e57', { metalness: .24 }), chrome = surface('#b2bac9', { metalness: .55, roughness: .25 });
  const wall = surface('#28263c');
  const boxes = new Map();
  function put(material, ...positionAndScale) {
    if (!boxes.has(material)) boxes.set(material, []);
    boxes.get(material).push(positionAndScale);
  }
  const limits = width / 2;
  mesh(root, plane, surface('#fff', { map: carpet(), roughness: 1 }), 0, 0, 1.5, width, 15.3).rotateX(-Math.PI / 2);
  put(wall, 0, 2.45, -5.8, width, 4.9, .24);
  put(wall, -limits, 2.45, 1.2, .26, 4.9, 14.2);
  put(wall, limits, 2.45, 1.2, .26, 4.9, 14.2);
  const ceilingDepth = width + 2;
  put(lit('#1f172a'), 0, 4.82, ceilingDepth / 2 - 5.92, width, .12, ceilingDepth);
  put(tile, 0, .56, -5.64, width, 1.12, .12);
  put(trim, 0, 3.55, -5.63, width, .25, .12);
  put(cyan, 0, 3.49, -5.54, width - .4, .034, .05);
  put(pink, 0, 4.49, -5.53, width - .4, .024, .04);
  for (const side of [-1, 1]) {
    const x = side * (limits - .19);
    put(tile, x, .56, 1.15, .13, 1.12, 13.8);
    put(trim, x, 3.55, 1.15, .14, .25, 13.8);
    put(cyan, x - side * .10, 3.49, 1.15, .04, .034, 13.7);
    put(pink, x - side * .10, 4.49, 1.15, .04, .024, 13.7);
  }
  const ceilingTile = [lit('#2d253b'), lit('#342b42')];
  const ceilingLamp = [lit('#84c7d6'), lit('#bc8bad')];
  const panelWidth = (width - .4) / 9;
  for (let row = 0; row < 9; row++) {
    const z = -4.53 + row * 2.18;
    for (let col = 0; col < 9; col++) {
      const x = (col - 4) * panelWidth;
      put(ceilingTile[(row + col) % 2], x, 4.72, z, panelWidth - .10, .14, 2.02);
      if (col % 3 !== 1) {
        put(ceilingLamp[(col + row) % 2], x, 4.626, z + 1.07, panelWidth - .28, .023, .028);
      }
    }
  }
  backWallNeon(root, limits);
  for (const z of [-3.2, -.5, 2.3]) poster(root, -limits + .16, 2.46, z, () => lang() === 'zh' ? (z < 0 ? '最高分' : '奖励') : (z < 0 ? 'HIGH SCORE' : 'BONUS'), '#c577a4', z > 0, Math.PI / 2);

  // 兑币机靠左墙，给柜台前的等候人物留出空间。
  const tokenX = -limits + 1.29, tokenZ = .02;
  put(dark, tokenX, 1.26, tokenZ, 1.23, 2.52, 1.20);
  put(trim, tokenX, 1.29, tokenZ + .618, 1.01, 2.31, .09);
  put(inset, tokenX, 1.27, tokenZ + .675, .70, .29, .06);
  put(cyan, tokenX, 1.27, tokenZ + .711, .40, .046, .02);
  put(inset, tokenX, .64, tokenZ + .71, .51, .24, .06);
  put(chrome, tokenX + .26, 1.58, tokenZ + .674, .17, .13, .04);
  put(inset, tokenX + .26, 1.58, tokenZ + .700, .026, .087, .017);
  put(ivory, tokenX - .25, 1.58, tokenZ + .689, .103, .043, .025);
  put(chrome, tokenX, .529, tokenZ + .742, .56, .040, .054);
  sign(root, .98, .36, tokenX, 2.12, tokenZ + .68,
    { fill: '#28354b', border: '#70d8dc', ink: '#b6f2ea', size: 112 }).paint(() => lang() === 'zh' ? '兑币' : 'CHANGE');

  const doorX = limits - 1.32, doorZ = 1.97;
  put(inset, limits - .17, 1.38, doorZ, .09, 2.76, 1.78);
  put(cyan, limits - .23, 2.76, doorZ, .055, .055, 1.85);
  for (const offset of [-.9, .9]) put(cyan, limits - .23, 1.38, doorZ + offset, .055, 2.76, .04);
  const exit = sign(root, .94, .28, limits - .248, 2.99, doorZ,
    { fill: '#253947', border: '#87ead7', ink: '#c9fbdf', size: 123 });
  exit.paint(() => lang() === 'zh' ? '入口' : 'ENTRY');
  exit.face.rotation.y = -Math.PI / 2;
  put(tile, doorX, .027, doorZ, 2.15, .05, 1.57);
  for (let i = 0; i < 5; i++) put(i % 2 ? dark : trim, doorX, .057, doorZ - .60 + i * .3, 1.86, .012, .035);

  const body = profileShape([[-.76, .12], [.61, .12], [.61, 1.16], [.84, 1.24], [.84, 1.45],
    [.43, 1.47], [.35, 2.34], [.58, 2.48], [.52, 2.91], [-.61, 2.91], [-.76, 2.41]], 1.66);
  const housing = new RoundedBoxGeometry(1.53, .34, .23, 5, .075);
  const bezel = new RoundedBoxGeometry(1.54, 1.03, .16, 5, .074);
  const plate = new RoundedBoxGeometry(1.53, .075, .48, 3, .035);
  const buckle = new RoundedBoxGeometry(.13, .18, .025, 3, .012);
  const cap = new THREE.CylinderGeometry(.063, .074, .043, 20, 2);
  const collar = new THREE.TorusGeometry(.074, .014, 10, 24).rotateX(Math.PI / 2);
  const stick = new THREE.CylinderGeometry(.017, .017, .18, 14);
  const knob = new THREE.SphereGeometry(.077, 24, 16);
  const decal = sideDecal();
  const controls = batch(root, cap, surface('#fff'), screens.length * 6);
  const collars = batch(root, collar, chrome, screens.length * 6);
  const vents = batch(root, cube, inset, screens.length * 10);
  const screws = batch(root, new THREE.CylinderGeometry(.013, .013, .02, 12).rotateX(Math.PI / 2), chrome, screens.length * 4);
  const points = [];

  for (const [i, { texture, entry }] of screens.entries()) {
    const x = (i - (screens.length - 1) / 2) * 2.13 - .70, z = -3.83;
    const color = cabinetPaint[i % cabinetPaint.length];
    const edge = lit(color), enamel = surface(color, { roughness: .55 });
    const shell = mesh(root, body, enamel, x, 0, z);
    put(inset, x, .16, z, 1.75, .19, 1.44);
    put(dark, x, .69, z + .638, 1.38, .82, .062);
    put(edge, x, .35, z + .683, 1.22, .028, .022);
    const locks = [-.28, .28].map(offset => mesh(root, buckle, chrome, x + offset, .76, z + .69));
    put(inset, x - .28, .777, z + .706, .06, .018, .014);
    put(inset, x + .28, .777, z + .706, .06, .018, .014);
    const face = mesh(root, bezel, inset, x, 1.99, z + .46);
    face.rotation.x = -.11;
    const screen = mesh(root, plane, new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(entry ? 1 : .4) }), x, 1.99, z + .548, 1.34, .894);
    screen.rotation.x = -.11;
    const marquee = mesh(root, housing, dark, x, 2.695, z + .57);
    marquee.userData.cabinet = i;
    put(edge, x, 2.77, z + .694, 1.28, .040, .04);
    if (entry) {
      const playable = sign(root, 1.38, .29, x, 2.705, z + .744,
        { fill: '#394131', border: '#ffd689', ink: '#fff2b7', size: 140 });
      playable.paint(() => lang() === 'zh' ? '可以玩' : 'PLAY');
      playable.face.material.toneMapped = false;
      playable.face.userData.cabinet = i;
    } else put(ivory, x, 2.67, z + .697, .48, .040, .04);
    put(edge, x, 2.57, z + .691, 1.28, .032, .04);
    const deck = mesh(root, plate, dark, x, 1.46, z + .638);
    const joystick = mesh(root, stick, chrome, x - .48, 1.56, z + .67);
    joystick.rotation.z = .16;
    const handle = mesh(root, knob, enamel, x - .495, 1.65, z + .67);
    for (let j = 0; j < 6; j++) {
      const bx = x + .04 + (j % 3) * .21, bz = z + .49 + Math.floor(j / 3) * .16;
      instance(controls, i * 6 + j, bx, 1.518, bz, 1, 1, 1, j < 3 ? color : '#ffe3b1');
      instance(collars, i * 6 + j, bx, 1.5, bz);
    }
    for (let j = 0; j < 10; j++) instance(vents, i * 10 + j, x - .51 + j * .113, 2.43, z + .4, .059, .036, .032);
    for (let j = 0; j < 4; j++) instance(screws, i * 4 + j, x + (j < 2 ? -.71 : .71), 1.99 + (j % 2 ? -.43 : .43), z + .548);
    const art = new THREE.MeshBasicMaterial({ map: decal, color });
    const sidePanels = [-1, 1].map(side => {
      const panel = mesh(root, plane, art, x + side * .843, 1.33, z - .12, 1.04, 2.12);
      panel.rotation.y = side * Math.PI / 2;
      return panel;
    });
    for (const part of [screen, face, shell, deck, joystick, handle, ...locks, ...sidePanels]) {
      part.userData.cabinet = i;
    }
    points.push({ x, z, screen, body: deck, entry });
  }
  floorLights(root, points);
  addArcadeProps(root, limits);

  // 精灵与点光分别勾勒灯带和柜体边缘。
  for (const [x, color] of [[-limits + 2, '#fa75ab'], [0, '#8bbffa'], [limits - 2, '#cf76f8']]) {
    const glow = createGlow(color, { size: 4, opacity: .23 });
    glow.position.set(x, 4.29, -5.40);
    glow.scale.set(6, 2, 1);
    scene.add(glow);
    const fill = new THREE.PointLight(color, 10, 8, 1.8);
    fill.position.set(x, 3.4, -2.78);
    scene.add(fill);
  }
  for (const [material, placements] of boxes) {
    if (placements.length === 1 || material.transparent) {
      for (const placement of placements) mesh(root, cube, material, ...placement);
      continue;
    }
    const group = batch(root, cube, material, placements.length);
    placements.forEach((placement, i) => instance(group, i, ...placement));
  }
  const fortune = fortuneScreens.map((screen, index) => fortuneBooth(root, limits - 3.22, -3.83 + index * 2.66, screen));
  const targets = root.children.filter(part => part.userData.cabinet !== undefined)
    .concat(controls, collars, fortune.flatMap(booth => booth.targets));
  for (const part of [controls, collars]) part.userData.instancesPerCabinet = 6;
  return { root, points, fortune, targets };
}
