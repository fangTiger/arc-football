import * as THREE from 'three';
import { batch, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { lang } from '../../world/i18n-city.js';
import { beamColors } from './beam.js';

const tau = Math.PI * 2;
const idleSignal = '#33403a';

export function radioSignalColor(active) {
  return (active?.type === 'beam' || active?.type === 'pod') && Object.hasOwn(beamColors, active.tier)
    ? beamColors[active.tier] : idleSignal;
}

export function grateSpans(offset, radius, along, across, opening) {
  if (Math.abs(offset) >= radius) return [];
  const reach = Math.sqrt(radius ** 2 - offset ** 2);
  const distance = offset - across;
  if (Math.abs(distance) >= opening) return [[-reach, reach]];
  const cut = Math.sqrt(opening ** 2 - distance ** 2);
  return [[-reach, Math.min(reach, along - cut)], [Math.max(-reach, along + cut), reach]]
    .filter(([start, end]) => end > start);
}

export function addGratedFloor(root, iron, brass) {
  const radius = 5.06, opening = .96, x = 1.25, z = -1.42;
  const rimDepth = .83;
  // 格栅下的接灰板用偏心圆环留出真开口，洞壁和向下的踏步可从格栅层看到。
  const tray = new THREE.RingGeometry(opening, radius, 64).rotateX(-Math.PI / 2);
  const positions = tray.attributes.position;
  for (let i = 0; i <= 64; i++) positions.setXYZ(i, positions.getX(i) + x, 0, positions.getZ(i) + z);
  mesh(root, tray, surface('#151b21'), 0, -.025, 0);

  const strips = [];
  for (let axis = 0; axis < 2; axis++) {
    for (let i = -25; i <= 25; i++) {
      const at = i * .196;
      for (const [start, end] of grateSpans(at, radius, axis ? z : x, axis ? x : z, opening + .018)) {
        const mid = (end + start) / 2;
        strips.push(axis ? [at, .065, mid, .033, .098, end - start] : [mid, .065, at, end - start, .1, .036]);
      }
    }
  }
  const bars = batch(root, new THREE.BoxGeometry(), iron, strips.length);
  strips.forEach((bar, i) => instance(bars, i, ...bar));
  mesh(root, new THREE.TorusGeometry(radius, .064, 6, 64).rotateX(-Math.PI / 2), iron, 0, .05, 0);
  mesh(root, new THREE.TorusGeometry(opening, .052, 6, 32).rotateX(-Math.PI / 2), brass, x, .059, z);
  mesh(root, new THREE.CylinderGeometry(opening, opening, rimDepth, 32, 1, true),
    surface('#263036', { side: THREE.BackSide }), x, -.355, z);
  mesh(root, new THREE.CircleGeometry(opening, 32).rotateX(-Math.PI / 2), lit('#11171c'), x, -.77, z);

  const tread = new THREE.BoxGeometry(.76, .078, .28).translate(.50, 0, 0);
  const steps = batch(root, tread, iron, 7);
  const nosings = batch(root, new THREE.BoxGeometry(.75, .016, .027).translate(.50, 0, .138), brass, 7);
  const entry = -.22;
  for (let i = 0; i < 7; i++) {
    const yaw = entry + i * .42, y = .017 - i * .124;
    instance(steps, i, x, y, z, 1, 1, 1, undefined, yaw);
    instance(nosings, i, x, y + .039, z, 1, 1, 1, undefined, yaw);
  }
  mesh(root, new THREE.CylinderGeometry(.136, .136, 1.57, 12), iron, x, -.035, z);
  const start = .68, arc = tau - 1.48;
  for (const [y, tube, material] of [[1.03, .045, brass], [.55, .027, iron]]) {
    const rail = new THREE.TorusGeometry(opening + .06, tube, 6, 30, arc).rotateZ(start).rotateX(Math.PI / 2);
    mesh(root, rail, material, x, y, z);
  }
  const posts = batch(root, new THREE.CylinderGeometry(.032, .044, .94, 8), iron, 9);
  for (let i = 0; i < 9; i++) {
    const angle = start + arc * i / 8;
    instance(posts, i, x + 1.02 * Math.cos(angle), .56, z + 1.02 * Math.sin(angle));
  }
}

function tube(root, geometry, material, from, to, width = 1) {
  const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to);
  const center = start.clone().lerp(end, .5);
  const direction = end.sub(start);
  const piece = mesh(root, geometry, material, ...center, width, direction.length(), width);
  piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return piece;
}

function chartMap() {
  return canvasTexture(640, 400, (ctx, w, h) => {
    ctx.fillStyle = '#b9bea1'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#778d85'; ctx.lineWidth = 1.3;
    for (let x = 32; x < w; x += 42) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 34; y < h; y += 42) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    const coast = [[0, 329], [113, 282], [155, 294], [214, 203], [295, 252], [325, 208],
      [387, 220], [417, 143], [527, 159], [578, 91], [640, 102], [640, 400], [0, 400]];
    ctx.fillStyle = '#ae9461'; ctx.strokeStyle = '#615b45'; ctx.lineWidth = 4;
    ctx.beginPath();
    coast.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8a4c43'; ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(125, 206); ctx.lineTo(240, 145); ctx.lineTo(433, 88); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#4e6055'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(522, 57, 29, 0, tau); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(522, 21); ctx.lineTo(522, 92); ctx.moveTo(487, 57); ctx.lineTo(557, 57); ctx.stroke();
    ctx.fillStyle = '#4e6055'; ctx.font = 'bold 19px serif'; ctx.fillText('N', 515, 18);
    ctx.strokeRect(11, 11, w - 22, h - 22);
  }).texture;
}

function chartStation(root, box, rod, { iron, brass, wood }, radioSignal) {
  const chart = new THREE.Group();
  chart.position.set(2.44, 0, .42);
  chart.rotation.y = .57;
  root.add(chart);
  // 倾斜台面朝守夜人一侧，器具摆在纸面边缘。
  for (const x of [-.69, .69]) {
    mesh(chart, box, iron, x, .59, 0, .085, .95, .085);
    mesh(chart, box, iron, x, .19, 0, .12, .14, .87);
  }
  mesh(chart, box, wood, 0, .88, 0, 1.57, .35, .73);
  mesh(chart, box, brass, 0, .88, -.382, .40, .045, .037);
  const top = new THREE.Group();
  top.position.set(0, 1.12, 0);
  top.rotation.x = -.16;
  chart.add(top);
  mesh(top, box, wood, 0, 0, 0, 1.76, .10, 1.00);
  const paper = surface('#fff8e6', { map: chartMap(), emissive: '#716b4b', emissiveIntensity: .17 });
  mesh(top, new THREE.PlaneGeometry(1.27, .82).rotateX(-Math.PI / 2), paper, -.15, .052, .015);
  const ruler = [[.30, .075, -.30], [.73, .075, -.30], [.73, .075, .025]];
  ruler.forEach((start, i) => tube(top, rod, brass, start, ruler[(i + 1) % ruler.length], .024));
  const pivot = [.29, .126, .25];
  for (const tip of [[.02, .067, .14], [.11, .067, .39]]) tube(top, rod, brass, pivot, tip, .021);
  mesh(top, rod, iron, ...pivot, .068, .055, .068);

  const radio = new THREE.Group();
  radio.position.set(-1.84, .14, 2.85);
  radio.rotation.y = 2.13;
  root.add(radio);
  mesh(radio, box, wood, 0, .75, 0, .89, 1.54, .67);
  mesh(radio, box, iron, 0, 1.71, 0, .94, .37, .61);
  mesh(radio, box, wood, 0, 1.71, .313, .86, .31, .035);
  for (let i = 0; i < 5; i++) mesh(radio, box, iron, -.222, 1.62 + .045 * i, .336, .277, .014, .012);
  for (const x of [.083, .291]) {
    mesh(radio, rod, brass, x, 1.66, .351, .105, .057, .105).rotation.x = Math.PI / 2;
  }
  mesh(radio, box, brass, .19, 1.81, .338, .29, .081, .026);
  mesh(radio, box, radioSignal, .19, 1.81, .353, .212, .036, .01);
  tube(radio, rod, brass, [-.37, 1.87, -.23], [-.46, 2.38, -.25], .021);
}

function instruments(root, box, rod, { iron, brass, wood, enamel }) {
  const panel = new THREE.Group();
  panel.position.set(-1.52, 0, 4.16);
  panel.rotation.y = 2.25;
  root.add(panel);
  for (const x of [-.64, .64]) {
    mesh(panel, box, iron, x, .58, -.04, .095, .94, .095);
    mesh(panel, box, iron, x, .142, -.04, .22, .054, .27);
  }
  mesh(panel, box, iron, 0, 2.37, 0, 1.60, 3.06, .12);
  mesh(panel, box, wood, 0, 2.39, .073, 1.47, 2.87, .08);
  const { texture } = canvasTexture(768, 384, (ctx, w, h) => {
    ctx.fillStyle = '#c7b88e'; ctx.fillRect(0, 0, w, h);
    for (const [index, label] of ['hPa', 'UTC'].entries()) {
      const x = 192 + index * 384, y = 192;
      ctx.strokeStyle = ctx.fillStyle = '#443a2e';
      for (let i = 0; i < 36; i++) {
        const a = i * tau / 36, inner = i % 3 ? 158 : 143;
        ctx.lineWidth = i % 3 ? 3 : 6;
        ctx.beginPath(); ctx.moveTo(x + inner * Math.cos(a), y + inner * Math.sin(a));
        ctx.lineTo(x + 169 * Math.cos(a), y + 169 * Math.sin(a)); ctx.stroke();
      }
      ctx.font = 'bold 39px serif'; ctx.textAlign = 'center'; ctx.fillText(label, x, y + 105);
      ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(x - 13, y + 21); ctx.lineTo(x + 61, y - 106); ctx.stroke();
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 67, y - (index ? 27 : 46)); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 12, 0, tau); ctx.fill();
    }
  });
  const dials = lit('#ffffff');
  dials.map = texture;
  for (const [i, x] of [-.365, .365].entries()) {
    const y = 3.33;
    mesh(panel, rod, brass, x, y, .149, .65, .12, .65).rotation.x = Math.PI / 2;
    const face = new THREE.CircleGeometry(.282, 24);
    const uv = face.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + i) / 2);
    mesh(panel, face, dials, x, y, .211);
  }
  // 挂在铜钩上的雨衣：肩线自然下垂，下摆有布褶，兜帽塌在领后
  const coat = surface('#a8821f', { roughness: .8, side: THREE.DoubleSide });
  const trim = surface('#4d4024');
  const profile = [[.37, 0], [.355, .3], [.33, .7], [.30, 1.0], [.275, 1.16], [.19, 1.27], [.085, 1.33], [.05, 1.36]];
  const body = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 48), cloth = body.attributes.position;
  for (let i = 0; i < cloth.count; i++) {
    const x = cloth.getX(i), y = cloth.getY(i), z = cloth.getZ(i), around = Math.atan2(z, x), hang = Math.max(0, 1 - y / 1.2);
    const fold = 1 + hang * (.10 * Math.sin(around * 7 + .6) + .05 * Math.sin(around * 13 + y * 2));
    cloth.setXYZ(i, x * fold, y, z * fold);
  }
  body.computeVertexNormals();
  mesh(panel, body, coat, 0, 1.30, .22, 1, 1, .36);
  const hood = new THREE.SphereGeometry(.17, 20, 12, 0, tau, 0, Math.PI * .62);
  mesh(panel, hood, coat, 0, 2.63, .19, 1, .82, .55).rotation.x = -.5;
  const sleeve = new THREE.CylinderGeometry(.062, .088, 1, 16);
  for (const side of [-1, 1]) {
    tube(panel, sleeve, coat, [side * .325, 1.70, .23], [side * .225, 2.50, .21]);
    mesh(panel, box, trim, side * .17, 1.72, .352, .13, .02, .02);
  }
  mesh(panel, box, trim, 0, 1.92, .338, .014, 1.05, .02);
  mesh(panel, new THREE.TorusGeometry(.062, .015, 6, 12, 4.5), brass, 0, 2.80, .20);
  mesh(panel, box, enamel, 0, 1.20, .24, .86, .073, .32);
}

function telescope(root, rod, { iron, brass, wood }) {
  const stand = new THREE.Group();
  stand.position.set(-2.90, 0, -2.72);
  stand.rotation.y = -.67;
  root.add(stand);
  for (let i = 0; i < 3; i++) {
    const angle = i * tau / 3;
    const x = Math.cos(angle), z = Math.sin(angle);
    tube(stand, rod, wood, [.12 * x, 1.42, .12 * z], [.65 * x, .15, .65 * z], .091);
    mesh(stand, rod, iron, .65 * x, .155, .65 * z, .114, .09, .114);
    tube(stand, rod, iron, [0, .68, 0], [.41 * x, .68, .41 * z], .037);
  }
  mesh(stand, rod, brass, 0, 1.45, 0, .37, .105, .37);
  mesh(stand, rod, iron, 0, 1.57, 0, .14, .18, .14);
  const scope = new THREE.Group();
  scope.position.y = 1.69;
  scope.rotation.x = -.08;
  stand.add(scope);
  for (const [z, diameter, depth, material] of [[-.10, .24, 1.17, iron], [-.73, .32, .27, brass],
    [-.883, .27, .035, iron], [.47, .25, .073, brass], [.57, .14, .20, brass], [.69, .16, .07, iron]]) {
    mesh(scope, rod, material, 0, 0, z, diameter, depth, diameter).rotation.x = Math.PI / 2;
  }
  const lens = surface('#456669', { metalness: .48, roughness: .22 });
  mesh(scope, new THREE.CircleGeometry(.107, 16), lens, 0, 0, -.903).rotation.y = Math.PI;
}

function lampMaintenance(root, box, rod, { iron, brass }) {
  const mount = new THREE.Group();
  mount.rotation.y = 1.71;
  root.add(mount);
  const plate = new THREE.Group();
  plate.rotation.y = 1.40;
  root.add(plate);
  mesh(plate, box, brass, 0, .963, 1.145, .86, .238, .14);
  const plaque = sign(plate, .818, .215, 0, .963, 1.219, {
    fill: '#a98754', ink: '#201b17', border: '#d4b77c', size: 110, aspectCorrect: true,
  });
  plaque.paint(() => lang() === 'zh' ? '菲涅耳透镜' : 'FRESNEL LENS');
  for (const x of [-.176, .176]) {
    mesh(mount, box, iron, x, .53, .98, .046, .84, .059).rotation.x = -.21;
  }
  for (let i = 0; i < 4; i++) mesh(mount, box, brass, 0, .25 + i * .19, 1.039 - i * .040, .35, .047, .106);
  for (const x of [-.176, .176]) {
    mesh(mount, rod, iron, x, .134, 1.065, .085, .043, .091);
  }
}

function deskware(desk, rod, { iron, brass, enamel }) {
  const thermos = surface('#6c805c', { metalness: .27, roughness: .39 });
  const [x, z] = [.44, -.55];
  mesh(desk, rod, thermos, x, 1.59, z, .218, .46, .218);
  mesh(desk, rod, iron, x, 1.40, z, .225, .066, .225);
  mesh(desk, rod, brass, x, 1.766, z, .224, .039, .224);
  mesh(desk, rod, thermos, x, 1.845, z, .189, .131, .189);
  mesh(desk, new THREE.TorusGeometry(.077, .016, 6, 14), iron, x, 1.66, z + .124);
  const cupX = .73, cupZ = -.55;
  const cup = new THREE.LatheGeometry([[0, 0], [.068, 0], [.084, .12], [.072, .12], [.060, .016], [0, .016]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 14);
  mesh(desk, cup, enamel, cupX, 1.356, cupZ);
  mesh(desk, new THREE.TorusGeometry(.078, .008, 6, 14).rotateX(-Math.PI / 2), iron, cupX, 1.476, cupZ);
  mesh(desk, new THREE.TorusGeometry(.041, .010, 6, 12), enamel, cupX - .101, 1.417, cupZ);
}

export function addLighthouseProps(root, desk, materials) {
  const box = new THREE.BoxGeometry();
  const rod = new THREE.CylinderGeometry(.5, .5, 1, 12);
  const props = { ...materials, enamel: surface('#9da699', { metalness: .23, roughness: .5 }) };
  const radioSignal = lit(idleSignal);
  addGratedFloor(root, props.iron, props.brass);
  chartStation(root, box, rod, props, radioSignal);
  instruments(root, box, rod, props);
  telescope(root, rod, props);
  lampMaintenance(root, box, rod, props);
  deskware(desk, rod, props);
  return radioSignal;
}
