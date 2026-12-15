import { withHouseType } from '../interface.js';
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group,
  IcosahedronGeometry, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { QuadraticBezierCurve3 } from 'three/src/extras/curves/QuadraticBezierCurve3.js';
import { TubeGeometry } from 'three/src/geometries/TubeGeometry.js';
import { parts, radialTexture, plane } from '../room-parts.js';
import { mulberry32 } from '../room-materials.js';
import { createHeirloom } from './ornaments.js';
import { lang } from '../../../../i18n.js';

const tau = 2 * Math.PI;
const radius = y => .76 * (1 - y / 2.33) ** .78 + .035;
const polar = (a, y, r = radius(y)) => new Vector3(r * Math.sin(a) - y * .049, y, r * Math.cos(a));
const turn = i => (i % 60) * tau / 20 + (i >= 60 ? Math.PI : 0);
const palette = {
  warm: ['#ffc98a'],
  vintage: ['#e0533f', '#3fae7a', '#f2d06b', '#4f8fd6', '#ffb36b'],
  bubble: ['#7fefdc', '#ffc372'],
};
const warm = new Color(palette.warm[0]);
const indoorLight = Object.fromEntries(Object.entries(palette).map(([style, colors]) => {
  const tint = new Color(0, 0, 0);
  for (const color of colors) tint.add(new Color(color));
  return [style, tint.multiplyScalar(1 / colors.length).lerp(warm, .5)];
}));
export const treeLightTint = style => indoorLight[style] ?? warm;
export function sampleHeight(i, offset) {
  const f = (i % 60) / 59;
  return Math.round(255 * (f + Math.sin(f * Math.PI) * Math.max(-.13, Math.min(.13, offset))));
}
function bulb(i, h) {
  const y = .39 + 1.64 * h / 255;
  return polar(turn(i), y, radius(y) + .042);
}

export function createNeedleBatch(count) {
  let map = null;
  if (globalThis.document) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const rng = mulberry32(0xf197);
    ctx.lineCap = 'round';
    const branch = ctx.createLinearGradient(7, 0, 249, 0);
    branch.addColorStop(0, '#63432d');
    branch.addColorStop(1, '#839064');
    ctx.strokeStyle = branch;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(6, 66);
    ctx.bezierCurveTo(78, 73, 171, 50, 249, 64);
    ctx.stroke();
    const needles = ctx.createLinearGradient(8, 0, 247, 0);
    needles.addColorStop(0, '#24382f');
    needles.addColorStop(.59, '#426046');
    needles.addColorStop(1, '#7e9364');
    for (let i = 0; i < 49; i++) {
      const t = i / 49, x = 8 + t * 221, y = 66 - 7 * Math.sin(t * 3.7);
      const reach = Math.sin(Math.PI * (.19 + .77 * t)) * 51;
      for (const side of [-1, 1]) {
        const spread = reach * (.62 + .39 * rng());
        ctx.strokeStyle = needles;
        ctx.lineWidth = 2 + i % 4 * .36;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + spread * .22, y + side * spread * .66, x + spread * .61, y + side * spread);
        ctx.stroke();
      }
    }
    map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
  }
  const needles = new InstancedMesh(new PlaneGeometry(1, .5), new MeshStandardMaterial({
    map, color: map ? 0xffffff : 0x436047, side: DoubleSide,
    alphaTest: .5, alphaToCoverage: true, roughness: 1,
  }), count);
  needles.castShadow = true;
  return needles;
}

function foliage(spin, materials) {
  const counts = [10, 10, 9, 8, 8, 7, 6, 5, 4];
  const branchCount = counts.reduce((sum, count) => sum + count, 0);
  const needles = createNeedleBatch(branchCount * 16);
  needles.name = 'fir-needles';
  // 微弱的窗边散射留住针叶暗面的纹理。
  needles.material.emissive.set(0x6f8d81);
  needles.material.emissiveMap = needles.material.map;
  needles.material.emissiveIntensity = .27;
  const curve = new QuadraticBezierCurve3(new Vector3(), new Vector3(.55, -.34, 0), new Vector3(1, .06, 0));
  const wood = materials?.get('bark') ?? new MeshStandardMaterial({ color: 0x563e2b, roughness: 1 });
  const branches = new InstancedMesh(new TubeGeometry(curve, 8, .009, 5, false), wood, branchCount);
  const stem = new Mesh(new CylinderGeometry(.018, .067, 2.11, 10), wood);
  stem.position.set(-.052, 1.14, 0);
  stem.rotation.z = .049;
  branches.castShadow = stem.castShadow = true;
  branches.name = 'fir-branches';
  const core = new Mesh(new CylinderGeometry(.018, .231, 1.72, 10),
    new MeshStandardMaterial({ color: 0x101a15, roughness: 1 }));
  core.position.set(-.046, 1.23, 0);
  core.rotation.z = .049;
  spin.add(stem, core, branches, needles);
  const transform = new Object3D(), color = new Color(), up = new Vector3(0, 1, 0);
  const p = new Vector3(), stretch = new Vector3();
  let b = 0, n = 0;
  counts.forEach((count, layer) => {
    const layerY = .45 + layer * .199;
    for (let j = 0; j < count; j++) {
      const seed = (layer * 32 + j) * 2.11;
      const angle = (j / count + .061 * Math.sin(seed * 1.93)) * tau + layer * 2.39996;
      const y = layerY + .038 * Math.sin(seed + 2);
      const reach = (radius(y) * (1.07 + Math.sin(seed * 4.7) * .085) + .035) * (1 + .10 * Math.cos(angle));
      const sag = .8 + .47 * Math.sin(seed * 3.819) ** 2;
      transform.position.set(-y * .049, y, 0);
      transform.rotation.set(0, -angle, 0);
      transform.scale.set(reach, reach * sag, .74 - layer * .054);
      transform.updateMatrix();
      branches.setMatrixAt(b++, transform.matrix);
      for (let k = 0; k < 8; k++) {
        const t = .16 + k * .104, fan = k % 2 ? 1 : -1;
        curve.getPoint(t, p);
        p.multiply(stretch.set(reach, reach * sag, 1)).applyAxisAngle(up, -angle);
        for (const crossing of [-1, 1]) {
          const sweep = fan * (.33 + .31 * Math.sin(seed + k * 1.6)) + crossing * .19;
          transform.position.set(p.x - y * .049, p.y + y + .017 * Math.sin(seed * 2 + k), p.z);
          transform.rotation.set(crossing * .64, -angle + sweep,
            .2 * Math.sin(seed * 3 + k) + .07 + t * .17, 'YXZ');
          const size = (.11 + reach * .235) * (.72 + .39 * Math.sin(t * Math.PI));
          transform.scale.set(size, size * (1.19 + .2 * Math.cos(seed + k)), 1);
          transform.updateMatrix();
          needles.setMatrixAt(n, transform.matrix);
          needles.setColorAt(n++, color.setScalar((.54 + t * .65) * (1 + .08 * Math.cos(seed * 11 + n))));
        }
      }
    }
  });
}

function twistedPair(points) {
  const center = new CatmullRomCurve3(points);
  const steps = (points.length - 1) * 4;
  const frames = center.computeFrenetFrames(steps);
  const angleStep = tau / 9;
  const pair = [-1, 1].map(side => {
    const strand = frames.normals.map((normal, i) => center.getPointAt(i / steps)
      .addScaledVector(normal, side * .003 * Math.cos(i * angleStep))
      .addScaledVector(frames.binormals[i], side * .003 * Math.sin(i * angleStep)));
    return new TubeGeometry(new CatmullRomCurve3(strand), steps, .003, 4, false);
  });
  const geometry = mergeGeometries(pair);
  for (const strand of pair) strand.dispose();
  return geometry;
}

function skirtTexture() {
  if (!globalThis.document) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  const rng = mulberry32(0x57a7);
  c.fillStyle = '#d8c7a6';
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = 512 * rng(), y = 512 * rng();
    c.strokeStyle = i % 2 ? '#6a544115' : '#fff9da24';
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + 2, y - 2, x + 3, y + (rng() - .5) * 4);
    c.stroke();
  }
  c.strokeStyle = '#9e3b32';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(256, 256, 242, 0, tau);
  c.stroke();
  for (let i = 0; i < 176; i++) {
    const a = i * tau / 176;
    c.save();
    c.translate(256, 256);
    c.rotate(a);
    c.beginPath();
    c.moveTo(240, 0);
    c.quadraticCurveTo(232, 1, 235, 7);
    c.stroke();
    c.restore();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function skirt(still, materials) {
  const map = skirtTexture();
  const cloth = materials?.get('felt')?.clone() ?? new MeshStandardMaterial({ roughness: 1 });
  cloth.map = map;
  cloth.color.set(map ? 0xffffff : 0xd8c7a6);
  const fabric = new Mesh(new CylinderGeometry(.816, .83, .032, 96), cloth);
  fabric.position.y = .027;
  fabric.receiveShadow = true;
  still.add(fabric);
}

export function createFir(root, camera, s, materials) {
  const spin = new Group(), still = new Group();
  root.add(spin, still);
  const decor = parts(still, materials), put = decor.local();
  skirt(still, materials);
  foliage(spin, materials);
  put('cylinder', '#666262', 0, .119, 0, .335, .12, .335, 0, 0, 0, 'iron');
  put('ring', '#716863', 0, .178, 0, .345, .345, .39, 0, Math.PI / 2, 0, 'iron');
  for (let i = 0; i < 3; i++) {
    const leg = decor.local(0, 0, 0, i * tau / 3);
    leg('box', '#6b6663', .188, .093, 0, .45, .044, .064, -.19, 0, 0, 'iron');
  }
  const box = decor.local(.79, 0, .55, -.27);
  const carton = materials ? 'rounded' : 'box';
  box(carton, '#b8946a', 0, .175, 0, .53, .34, .38, 0, 0, 0, 'paper');
  box(carton, '#c6a479', 0, .342, 0, .56, .055, .41, 0, 0, 0, 'paper');
  box('box', '#d8b781', 0, .18, .198, .08, .36, .012, 0, 0, 0, 'paper');
  decor.bake();
  let tag, label, language;
  if (globalThis.document) {
    tag = document.createElement('canvas');
    tag.width = 384; tag.height = 128;
    label = plane(still, new CanvasTexture(tag), .76, .18, .76, .41, .14);
    label.rotation.y = -.27;
    label.material.map.colorSpace = SRGBColorSpace;
  }
  function localize() {
    if (!tag || language === lang()) return;
    language = lang();
    const c = tag.getContext('2d');
    const rng = mulberry32(0xc072);
    c.fillStyle = '#dbbb89'; c.fillRect(0, 0, 384, 128);
    for (let i = 0; i < 760; i++) {
      c.fillStyle = i % 2 ? '#714f361b' : '#ffedcc31';
      c.fillRect(384 * rng(), 128 * rng(), 2 + i % 4, 1);
    }
    const locale = language;
    const heading = locale === 'zh' ? '圣诞 · 易碎' : 'CHRISTMAS';
    const note = locale === 'zh' ? '轻拿轻放' : '— FRAGILE —';
    withHouseType('Kalam', heading + note, () => {
      if (locale !== language || !label.parent) return;
      c.fillStyle = '#624036';
      c.font = '42px Kalam, "LXGW WenKai Screen", "Kaiti SC", cursive';
      c.textAlign = 'center';
      c.fillText(heading, 192, 63);
      c.font = '32px Kalam, "LXGW WenKai Screen", "Kaiti SC", cursive';
      c.fillText(note, 192, 105);
      label.material.map.needsUpdate = true;
    });
  }
  localize();
  const guide = new Mesh(new BufferGeometry(),
    new MeshBasicMaterial({ color: new Color('#ffda81').multiplyScalar(1.75), transparent: true, depthWrite: false }));
  spin.add(guide);
  const cordMaterial = new MeshStandardMaterial({ color: '#293a2e', roughness: .84 });
  const cords = [0, 1].map(() => {
    const wire = new Mesh(new BufferGeometry(), cordMaterial);
    wire.visible = false;
    spin.add(wire);
    return wire;
  });
  const temp = new Object3D(), color = new Color();
  function batch(shape, material) {
    const mesh = new InstancedMesh(shape, material, 120);
    mesh.frustumCulled = false;
    mesh.count = 0;
    spin.add(mesh);
    return mesh;
  }
  const profiles = [[0,-.72],[.54,-.70],[.87,-.44],[.93,-.12],[.74,.24],[.4,.6],[.13,.85],[0,.93]];
  const bulbShape = new LatheGeometry(profiles.map(([x, y]) => new Vector2(x, y)), 8);
  const bulbs = batch(bulbShape, new MeshBasicMaterial());
  bulbs.name = 'fir-bulbs';
  const cold = batch(bulbShape, new MeshStandardMaterial({ roughness: .3 }));
  cold.name = 'fir-unlit-bulbs';
  const sockets = batch(new CylinderGeometry(.01, .0085, .017, 8),
    materials?.get('brass') ?? new MeshStandardMaterial({ color: '#b8894a', metalness: .9, roughness: .38 }));
  sockets.name = 'fir-bulb-sockets';
  const tubes = batch(new CylinderGeometry(.009, .011, .085, 6), new MeshBasicMaterial());
  const glow = batch(new PlaneGeometry(.06, .06), new MeshBasicMaterial({
    map: radialTexture(), blending: AdditiveBlending, transparent: true, depthWrite: false, side: DoubleSide, opacity: .35,
  }));
  const ornaments = new Map();
  const top = new Group();
  top.position.set(-.106, 2.26, 0);
  spin.add(top);
  const tin = new Group(), straw = new Group(), glass = new Group();
  top.add(tin, straw, glass);
  // 两种星都由窄杆构成。黄铜星的灯芯和外圈用不同材料。
  const edge = parts(tin, materials), reeds = parts(straw, materials);
  const shell = edge.local(), strawRod = reeds.local();
  for (let i = 0; i < 5; i++) {
    const a = tau * i / 5;
    for (const side of [-1, 1]) {
      const x = .075 * Math.sin(a + side * Math.PI / 5), y = .075 * Math.cos(a + side * Math.PI / 5);
      const dx = .166 * Math.sin(a) - x, dy = .166 * Math.cos(a) - y;
      shell('cylinder', '#e2c07f', x + dx / 2, y + dy / 2, .008, .013, Math.hypot(dx, dy) + .014, .013,
        -Math.atan2(dx, dy), 0, 0, 'brass');
      strawRod('cylinder', side === 1 ? '#c38c3f' : '#dec283',
        x + dx / 2, y + dy / 2, side * .008, .008, Math.hypot(dx, dy) + .014, .008,
        -Math.atan2(dx, dy), 0, 0, 'wood');
    }
    strawRod('cylinder', '#d9b879', .058 * Math.sin(a), .058 * Math.cos(a), -.009, .01, .216, .01, -a, 0, 0, 'wood');
    strawRod('cylinder', '#9e3b32', .073 * Math.sin(a), .073 * Math.cos(a), .004, .018, .016, .018, -a, 0, 0, 'felt');
  }
  edge.bake();
  reeds.bake();
  const ember = new Mesh(new IcosahedronGeometry(.039, 1), new MeshBasicMaterial());
  tin.add(ember);
  const crown = parts(glass, materials), finial = crown.local();
  finial('ball', '#bc7544', 0, -.04, 0, .15, .17, .15, 0, 0, 0, 'glass');
  finial('cone', '#e2c07f', 0, .105, 0, .08, .21, .08, 0, 0, 0, 'brass');
  crown.bake();
  const slots = Array.from({ length: 42 }, (_, i) => {
    const y = .39 + .24 * Math.floor(i / 6) + .032 * Math.cos(i * 3);
    return polar((i % 6 - 2.5) * .42, y, radius(y) + .097);
  });
  let path = [], heights = [], strand, swung = -1, swingAt = 0;
  const point = key => {
    const p = key === 'tip' ? new Vector3(-.106, 2.2, 0) : typeof key === 'number' ? slots[key].clone() :
      path[Number(key.slice(1))].clone();
    return spin.localToWorld(p).project(camera);
  };
  function slotAt(ndc, id) {
    let nearest, best = .145;
    for (let i = 0; i < slots.length; i++) {
      if (s.ornaments.some(o => o.id !== id && o.slot === i)) continue;
      const p = point(i), distance = Math.hypot((p.x - ndc.x) * camera.aspect, p.y - ndc.y);
      if (distance < best) { best = distance; nearest = i; }
    }
    return nearest;
  }
  function update(now, { winding, powered, offset = 0, rotate = false }) {
    const n = s.lights.path.length, style = s.lights.style;
    spin.rotation.y = rotate ? -turn(n) : 0;
    spin.scale.y = rotate ? 1 - .003 * Math.sin(now / 44) : 1;
    guide.visible = winding && n < 120;
    guide.material.opacity = .95 - Math.min(.72, Math.abs(offset) * 5);
    if (guide.visible && strand !== Math.floor(n / 60)) {
      strand = Math.floor(n / 60);
      const points = Array.from({ length: 60 }, (_, i) => bulb(strand * 60 + i, sampleHeight(i, 0)));
      guide.geometry.dispose();
      guide.geometry = new TubeGeometry(new CatmullRomCurve3(points), 148, .005, 6, false);
    }
    if (heights.length !== n || heights.some((height, i) => height !== s.lights.path[i])) {
      heights = s.lights.path.slice();
      path = heights.map((h, i) => bulb(i, h));
      cords.forEach((wire, k) => {
        const group = path.slice(60 * k, 60 * k + 60);
        wire.visible = group.length > 1;
        if (!wire.visible) return;
        wire.geometry.dispose();
        wire.geometry = twistedPair(group);
      });
    }
    bulbs.count = cold.count = glow.count = 0;
    sockets.count = n;
    tubes.count = style === 'bubble' ? n : 0;
    const colors = palette[style] ?? palette.warm;
    path.forEach((p, i) => {
      const lit = i < powered && (s.bulbFixed || i < 37 || i > 44);
      const tint = colors[i % colors.length];
      color.set(tint).multiplyScalar(lit ? 3.5 : .51);
      temp.position.copy(p);
      const size = style === 'warm' ? .009 : .011;
      temp.scale.set(size, size * (style === 'vintage' ? 2.15 : 1.3), size);
      temp.rotation.set(.23 * Math.sin(i * 2.1), 0,
        i === 40 && !s.bulbFixed && s.plugged ? .85 : .22 * Math.sin(i * 1.7));
      temp.updateMatrix();
      const glassBulbs = lit ? bulbs : cold;
      glassBulbs.setMatrixAt(glassBulbs.count, temp.matrix);
      glassBulbs.setColorAt(glassBulbs.count++, color);
      temp.scale.setScalar(1);
      temp.position.y -= .012;
      temp.updateMatrix();
      sockets.setMatrixAt(i, temp.matrix);
      temp.position.y += .012;
      if (style === 'bubble') {
        temp.position.y += .048;
        temp.updateMatrix();
        tubes.setMatrixAt(i, temp.matrix);
        tubes.setColorAt(i, color.clone().multiplyScalar(lit ? .5 + .25 * Math.sin(now / 165 + i) : .55));
        temp.position.y += lit ? ((now / 740 + i * .31) % 1 - .5) * .078 : 0;
      }
      if (lit) {
        temp.updateMatrix();
        glow.setMatrixAt(glow.count, temp.matrix);
        glow.setColorAt(glow.count++, color.multiplyScalar(.23));
      }
    });
    for (const mesh of [bulbs, cold, sockets, tubes, glow]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    top.visible = !!s.topper;
    straw.visible = s.topper?.style === 'straw';
    tin.visible = s.topper?.style === 'tin';
    glass.visible = s.topper?.style === 'glass';
    top.rotation.z = s.topper?.tilt || 0;
    ember.material.color.set('#ffc98a').multiplyScalar(powered ? 4.6 : 1.01);
    for (const ornament of ornaments.values()) ornament.visible = false;
    for (const { id, slot } of s.ornaments) {
      if (s.packed?.includes('h' + id)) continue;
      if (!ornaments.has(id)) ornaments.set(id, createHeirloom(spin, id, materials));
      const ornament = ornaments.get(id);
      const elapsed = (now - swingAt) / 1000;
      const angle = swung === id && elapsed < 1.2 ? .55 * Math.sin(elapsed * 16) * Math.exp(-elapsed * 4.8) : 0;
      ornament.position.copy(slots[slot]);
      ornament.position.x += .055 * Math.sin(angle);
      ornament.rotation.set(0, .3 * Math.sin(id * 2.1), angle);
      ornament.visible = true;
    }
  }
  return {
    point, slotAt, update, localize,
    swing(id, now) { swung = id; swingAt = now; },
    dispose() {
      language = undefined;
      const owned = new Set();
      for (const group of [spin, still]) {
        group.traverse(obj => {
          obj.userData.disposePaint?.();
          if (obj.geometry) owned.add(obj.geometry);
          for (const material of (Array.isArray(obj.material) ? obj.material : [obj.material])) {
            if (!material || materials?.owns?.(material)) continue;
            owned.add(material);
            if (material.map && !materials?.owns?.(material.map)) owned.add(material.map);
          }
          if (obj.isInstancedMesh) owned.add(obj);
        });
        group.removeFromParent();
      }
      for (const resource of owned) resource.dispose();
    },
  };
}
