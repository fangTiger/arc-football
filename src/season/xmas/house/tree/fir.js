import { bulbColor } from '../state.js';
import {
  AdditiveBlending, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedMesh, Line, LineBasicMaterial, BufferGeometry, Mesh, MeshBasicMaterial,
  Object3D, PlaneGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { parts, radialTexture, plane } from '../room-parts.js';
import { drawHeirloom } from './ornaments.js';
import { starGeometry } from '../../star-geometry.js';
import { lang } from '../../../../i18n.js';

const tau = 2 * Math.PI;
const radius = y => .76 * (1 - y / 2.33) ** .78 + .035;
const polar = (a, y, r = radius(y)) => new Vector3(r * Math.sin(a), y, r * Math.cos(a));
const turn = i => (i % 60) * tau / 20 + (i >= 60 ? Math.PI : 0);
export function sampleHeight(i, offset) {
  const f = (i % 60) / 59;
  return Math.round(255 * (f + Math.sin(f * Math.PI) * Math.max(-.13, Math.min(.13, offset))));
}
function bulb(i, h) {
  const y = .39 + 1.64 * h / 255;
  return polar(turn(i), y, radius(y) + .042);
}

function ornaments(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 24; i++) {
    ctx.save();
    ctx.translate(i % 6 * 128, Math.floor(i / 6) * 128);
    drawHeirloom(ctx, i + 1);
    ctx.restore();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map, transparent: true, side: DoubleSide, alphaTest: .1 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 cell;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vMapUv = (vMapUv + cell) / vec2(6.,4.);');
  };
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, 24);
  const cell = new InstancedBufferAttribute(new Float32Array(48), 2);
  mesh.geometry.setAttribute('cell', cell);
  group.add(mesh);
  mesh.frustumCulled = false;
  return mesh;
}

export function createFir(root, camera, s) {
  const spin = new Group(), still = new Group();
  root.add(spin, still);
  const decor = parts(still), put = decor.local(), branches = parts(spin), pine = branches.local();
  put('cylinder', '#833737', 0, .023, 0, 1.64, .033, 1.64);
  for (let i = -5; i <= 5; i++) {
    const span = 2 * Math.sqrt(.65 - (i * .14) ** 2);
    for (const angle of [0, Math.PI / 2]) {
      const stripe = decor.local(0, 0, 0, angle);
      stripe('box', '#412e27', i * .14, .043, 0, .04, .004, span);
      stripe('box', '#eabc78', i * .14 + .031, .046, 0, .006, .005, span);
    }
  }
  put('cylinder', '#523325', 0, .31, 0, .13, .5, .13);
  put('cylinder', '#283230', 0, .13, 0, .31, .18, .31);
  for (let i = 0; i < 3; i++) put('box', '#262729', 0, .085, 0, .63, .05, .06, 0, 0, i * Math.PI / 3);
  for (let i = 0; i < 7; i++) {
    const y = .31 + i * .24, r = radius(y);
    const h = Math.min(2.2 - y, .82 - i * .035);
    pine('cone', '#13392d', 0, y + h / 2, 0, r * 1.8, h, r * 1.8, 0, 0, i);
    // 越靠近树梢枝条越短，每层错开一段角度，留出下垂的枝尖。
    for (let j = 0; j < 23 - i; j++) {
      const a = j * tau / (23 - i) + i * 2.4;
      const sprig = branches.local(0, 0, 0, a);
      for (let k = 0; k < 4; k++) {
        const variation = Math.sin(i * 275 + j * 18 + k * 2.4);
        const reach = r * (.72 - k * .109 + variation * .034);
        sprig('cone', ['#28583e','#1b493b','#346447','#20503b'][(i + j + k) % 4],
          0, y + .094 + k * .072 + variation * .035, reach, .085 + r * .23,
          r * .54 + .083, .072 + r * .13, variation * .23, 1.88 - k * .18);
      }
    }
  }
  const box = decor.local(.79, 0, .55, -.27);
  box('box', '#a46839', 0, .175, 0, .53, .34, .38);
  box('box', '#ce9150', 0, .342, 0, .56, .055, .41);
  box('box', '#d1aa77', 0, .18, .198, .08, .36, .012);
  decor.bake();
  branches.bake();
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
    label.material.map.needsUpdate = true;
    const c = tag.getContext('2d');
    c.fillStyle = '#f1d5a3'; c.fillRect(0, 0, 384, 128);
    c.fillStyle = '#73392f'; c.font = 'bold italic 46px Georgia'; c.textAlign = 'center';
    c.fillText(lang() === 'zh' ? '圣诞 · 易碎' : 'CHRISTMAS', 192, 63);
    c.font = '32px Georgia'; c.fillText(lang() === 'zh' ? '轻拿轻放' : '— FRAGILE —', 192, 105);
  }
  localize();
  const guide = new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#ffda81', transparent: true }));
  spin.add(guide);
  const cords = [0, 1].map(() => {
    const line = new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#423720' }));
    spin.add(line);
    return line;
  });
  const temp = new Object3D(), color = new Color();
  function batch(shape, material) {
    const mesh = new InstancedMesh(shape, material, 120);
    mesh.frustumCulled = false;
    spin.add(mesh);
    return mesh;
  }
  const bulbs = batch(new IcosahedronGeometry(1, 1), new MeshBasicMaterial());
  const tubes = batch(new CylinderGeometry(.009, .011, .085, 6), new MeshBasicMaterial());
  const glow = batch(new PlaneGeometry(.142, .142), new MeshBasicMaterial({
    map: radialTexture(), blending: AdditiveBlending, transparent: true, depthWrite: false, side: DoubleSide,
  }));
  const hung = globalThis.document && ornaments(spin);
  const top = new Group();
  top.position.y = 2.32;
  spin.add(top);
  const star = new Mesh(starGeometry(.166), new MeshBasicMaterial({ color: '#ffce62', side: DoubleSide }));
  // 镂空星沿星尖和内角布置两圈金属条，草星保留实心底片和交叉麦秆。
  const edge = parts(top);
  for (let i = 0; i < 5; i++) {
    const a = tau * i / 5;
    for (const side of [-1, 1]) {
      const x = .075 * Math.sin(a + side * Math.PI / 5), y = .075 * Math.cos(a + side * Math.PI / 5);
      const dx = .166 * Math.sin(a) - x, dy = .166 * Math.cos(a) - y;
      edge.local()('box', '#ffda83', x + dx / 2, y + dy / 2, .007, .018, Math.hypot(dx, dy) + .016, .017,
        -Math.atan2(dx, dy), 0, 0, true);
    }
    edge.local()('box', '#ffc452', .072 * Math.sin(a), .072 * Math.cos(a), .012, .008, .146, .014, -a, 0, 0, true);
  }
  edge.bake();
  const ribs = top.children.slice();
  top.add(star);
  const crown = parts(top), finial = crown.local();
  finial('ball', '#d57846', 0, -.04, 0, .15, .17, .15);
  finial('cone', '#ffe0a0', 0, .105, 0, .08, .21, .08);
  crown.bake();
  const slots = Array.from({ length: 42 }, (_, i) => {
    const y = .39 + .24 * Math.floor(i / 6) + .032 * Math.cos(i * 3);
    return polar((i % 6 - 2.5) * .42, y, radius(y) + .097);
  });
  let path = [], strand, swung = -1, swingAt = 0;
  const point = key => {
    const p = key === 'tip' ? new Vector3(0, 2.2, 0) : typeof key === 'number' ? slots[key].clone() :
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
    if (strand !== Math.floor(n / 60)) {
      strand = Math.floor(n / 60);
      guide.geometry.setFromPoints(Array.from({ length: 60 }, (_, i) => bulb(strand * 60 + i, sampleHeight(i, 0))));
    }
    if (path.length !== n) {
      path = s.lights.path.map((h, i) => bulb(i, h));
      cords.forEach((line, k) => {
        const group = path.slice(60 * k, 60 * k + 60);
        line.visible = group.length > 1;
        if (!line.visible) return;
        line.geometry.dispose();
        line.geometry = new BufferGeometry().setFromPoints(group);
      });
    }
    bulbs.count = n;
    tubes.count = style === 'bubble' ? n : 0;
    glow.count = 0;
    path.forEach((p, i) => {
      const lit = i < powered && (s.bulbFixed || i < 37 || i > 44);
      const tint = bulbColor(style, i);
      color.set(tint).multiplyScalar(lit ? 2.2 : .26);
      temp.position.copy(p);
      const size = style === 'warm' ? .016 : .023;
      temp.scale.set(size, size * (style === 'vintage' ? 1.55 : 1), size);
      temp.rotation.set(0, 0, i === 40 && !s.bulbFixed && s.plugged ? .85 : 0);
      temp.updateMatrix();
      bulbs.setMatrixAt(i, temp.matrix);
      bulbs.setColorAt(i, color);
      temp.scale.setScalar(1);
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
    for (const mesh of [bulbs, tubes, glow]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    top.visible = !!s.topper;
    star.visible = s.topper?.style === 'straw';
    top.rotation.z = s.topper?.tilt || 0;
    star.material.color.set('#eab855').multiplyScalar(powered ? 1.5 : 1);
    for (const piece of top.children) if (piece !== star) {
      piece.visible = ribs.includes(piece) ? s.topper?.style !== 'glass' : s.topper?.style === 'glass';
      if (ribs.includes(piece)) piece.material.color.setScalar(powered ? 1.9 : .88);
    }
    if (!hung) return;
    const hanging = s.packed?.length ? s.ornaments.filter(o=>!s.packed.includes('h'+o.id)) : s.ornaments;
    hung.count = hanging.length;
    hanging.forEach(({ id, slot }, i) => {
      const elapsed = (now - swingAt) / 1000;
      const angle = swung === id && elapsed < 2 ? .55 * Math.sin(elapsed * 13) * Math.exp(-elapsed * 2) : 0;
      temp.position.copy(slots[slot]);
      temp.position.x += .08 * Math.sin(angle);
      temp.rotation.set(0, 0, angle);
      temp.scale.setScalar(.19);
      temp.updateMatrix();
      hung.setMatrixAt(i, temp.matrix);
      hung.geometry.attributes.cell.setXY(i, (id - 1) % 6, 3 - Math.floor((id - 1) / 6));
    });
    hung.geometry.attributes.cell.needsUpdate = hung.instanceMatrix.needsUpdate = true;
  }
  return {
    point, slotAt, update, localize,
    swing(id, now) { swung = id; swingAt = now; },
    dispose() {
      for (const group of [spin, still]) {
        group.traverse(obj => {
          obj.geometry?.dispose();
          obj.material?.map?.dispose();
          obj.material?.dispose();
          if (obj.isInstancedMesh) obj.dispose();
        });
        group.removeFromParent();
      }
    },
  };
}
