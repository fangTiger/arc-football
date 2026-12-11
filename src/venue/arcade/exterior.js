import * as THREE from 'three';
import { lang, t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, lightPool, neon, panel, rng, signTex, tex, torus } from '../../world/kit.js';
import { archFace, entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

// 原创像素片：金色彗星穿过夜间天际线，最后绕回起点。
function pixelScreen() {
  const width = 112, height = 40;
  const [surface, ctx] = canvas(width * 4, height * 4);
  const texture = tex(surface);
  texture.magFilter = THREE.NearestFilter;
  const random = rng(721);
  const skyline = Array.from({ length: 20 }, () => [4 + Math.floor(random() * 5), 3 + Math.floor(random() * 13)]);
  const stars = Array.from({ length: 27 }, () => [Math.floor(random() * width), 3 + Math.floor(random() * 22)]);
  const pixels = ['....SSS.....', '...SOOOS....', '..SOYYOOS...', 'SSOYYYYOOSSS', '.SOOYYOOSS..', '...SSS......'];
  const comet = { S: '#f293b0', O: '#ffbd73', Y: '#fff4bd' };
  let previous;
  function paint(frame) {
    if (frame === previous) return;
    previous = frame;
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x * 4, y * 4, w * 4, h * 4);
    };
    rect(0, 0, width, height, '#27324e');
    rect(0, 18, width, 22, '#45415e');
    rect(0, 26, width, 14, '#754e64');
    for (const [i, [x, y]] of stars.entries()) {
      rect(x, y, 1, 1, (frame + i) % 9 < 3 ? '#ffe2ac' : '#a19cbd');
    }
    // 同一片像素天空里有行星、星轨和青色山脊。
    for (let y = -7; y <= 7; y++) {
      const r = Math.floor(Math.sqrt(54 - y * y));
      rect(84 - r, 11 + y, r * 2 + 1, 1, y > 1 ? '#c66e85' : '#edab8f');
    }
    rect(73, 14, 23, 1, '#ffc3a1');
    rect(78, 16, 14, 1, '#ec918f');
    for (let x = 0; x < width; x += 2) {
      const ridge = 25 - Math.floor(5 * Math.sin(x * .15) + 2 * Math.cos(x * .38));
      rect(x, ridge, 2, height - ridge, '#4a7783');
      rect(x, ridge, 2, 1, '#8cb8b2');
    }
    const offset = frame % 24;
    let cursor = -12;
    for (const [i, [w, h]] of skyline.entries()) {
      const x = cursor - Math.floor(offset / 6);
      cursor += w + 1;
      rect(x, height - h, w, h, i % 3 === 1 ? '#4c4a65' : '#31394f');
      for (let y = height - h + 3; y < height; y += 3) {
        rect(x + 1, y, 1, 1, '#f1b975');
        rect(x + w - 2, y, 1, 1, '#e992a5');
      }
    }
    const x = (frame * 3 + 36) % (width + 23) - 10;
    const y = 10 + Math.round(4 * Math.sin(frame * .15));
    for (let i = 1; i <= 7; i++) rect(x - i * 3, y + 2 + i % 2, 2, 1, i < 4 ? '#f9b47a' : '#d584ac');
    pixels.forEach((row, j) => [...row].forEach((pixel, i) => {
      if (comet[pixel]) rect(x + i, y + j, 1, 1, comet[pixel]);
    }));
    ctx.fillStyle = 'rgba(8,10,17,.2)';
    for (let i = 0; i < height; i++) ctx.fillRect(0, i * 4 + 3, width * 4, 1);
    texture.needsUpdate = true;
  }
  paint(0);
  return { texture, paint };
}

function animatedBlade(detail, group, frame, gold, rose) {
  const x = 19.9, z = 13.25, bottom = 12.65;
  group.add(box(6, 24.3, 2.4, frame, x, bottom, z),
    box(6.28, .42, 2.62, gold, x, bottom + 24, z));
  for (const side of [-1, 1]) {
    group.add(box(.30, 24.05, 2.62, rose, x + 2.93 * side, bottom, z));
  }
  const [surface, ctx] = canvas(128, 512);
  const texture = tex(surface);
  let previous, language;
  function paint(lit) {
    if (lit === previous && language === lang()) return;
    previous = lit;
    language = lang();
    const zh = language === 'zh';
    const glyphs = [...t('cityPlace_arcade').toUpperCase()];
    ctx.fillStyle = '#251e30';
    ctx.fillRect(0, 0, 128, 512);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, glyph] of glyphs.entries()) {
      ctx.font = zh ? '800 84px "PingFang SC",sans-serif' : '800 64px monospace';
      ctx.fillStyle = i < lit ? (zh ? '#ffc0da' : '#ffdc9c') : '#76546a';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = i < lit ? 12 : 0;
      ctx.fillText(glyph, 64, 512 * (i + 1) / (glyphs.length + 1));
    }
    texture.needsUpdate = true;
  }
  texture.userData.localize = () => paint(previous);
  paint(6);
  const sign = panel(texture, 5.45, 23.4, 1.72);
  sign.position.set(x, bottom + 12.15, z + 1.22);
  detail.add(sign);
  return paint;
}

function canopyBulbs(detail, width, front, back) {
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.20, 6, 4),
    new THREE.MeshBasicMaterial(), 61);
  const transform = new THREE.Matrix4();
  for (let i = 0; i < bulbs.count; i++) {
    const side = i < 8 ? -1 : i >= 53 ? 1 : 0;
    const x = side ? side * width / 2 : (i - 30) * width / 44;
    const z = side < 0 ? THREE.MathUtils.lerp(back, front, (i + 1) / 9)
      : side > 0 ? THREE.MathUtils.lerp(front, back, (i - 52) / 9) : front;
    bulbs.setMatrixAt(i, transform.makeTranslation(x, 8.99, z));
  }
  detail.add(bulbs);
  const warm = new THREE.Color('#ffbf76').multiplyScalar(.9);
  const bright = new THREE.Color('#fff1c5').multiplyScalar(2.4);
  let previous;
  function paint(frame) {
    if (frame === previous) return;
    previous = frame;
    for (let i = 0; i < bulbs.count; i++) bulbs.setColorAt(i, (i + frame) % 9 < 3 ? bright : warm);
    bulbs.instanceColor.needsUpdate = true;
  }
  paint(0);
  return paint;
}

function roofRings(group, detail, frame, amber, rose, jade) {
  const center = new THREE.Vector3(6, 40, -5);
  const tilt = new THREE.Euler(-.74, .26, -.08, 'YXZ');
  group.add(box(32, 3.35, 18.3, frame, 2, 25.28, -6.5),
    box(29.4, 1.25, 15.9, frame, 3, 28.63, -6.3),
    box(26, 1.15, 13.6, frame, 4, 29.88, -5.5),
    box(32.1, .24, .22, amber, 2, 28.45, 2.71),
    box(29.45, .18, .22, rose, 3, 29.7, 1.73),
    box(26.1, .16, .22, jade, 4, 30.87, 1.37));
  for (const side of [-1, 1]) {
    group.add(box(.7, 4.25, 1.85, frame, center.x + side * 7.8, 30.6, center.z + 4.7));
  }
  const rotor = new THREE.Group();
  rotor.position.copy(center);
  rotor.rotation.copy(tilt);
  const trails = new THREE.Group();
  rotor.add(trails);
  detail.add(rotor);
  for (const [radius, offset, light] of [[13.9, 0, rose], [10.9, .82, jade]]) {
    for (const [tube, z, material] of [[.82, offset, frame], [.43, offset + .68, light]]) {
      const ring = new THREE.Mesh(torus(radius, tube, 8, 56), material);
      ring.rotation.copy(tilt);
      ring.position.copy(new THREE.Vector3(0, 0, z).applyEuler(tilt).add(center));
      group.add(ring);
    }
    const trail = new THREE.Mesh(new THREE.TorusGeometry(radius, .24, 6, 28, 1.38), amber);
    trail.position.z = offset + 1.07;
    trail.rotation.z = offset * 2.5;
    trails.add(trail);
  }
  return trails;
}

export function buildArcade(quality) {
  const group = new THREE.Group();
  const ink = facadeMaterial('#303644', '#353542');
  const cladding = facadeMaterial('#505666', '#474455');
  const paving = facadeMaterial('#40404b', '#352e39', .72);
  const amber = neon('#ffc583', 1.28), copper = neon('#c08868', .68);
  const rose = neon('#f68cb5', 1.45), jade = neon('#82dad0', 1.32);
  const warm = neon('#efb77b', 1.03), cream = neon('#ffe2ad', 1.45);
  const glass = new THREE.MeshBasicMaterial({ color: '#acc0d0', transparent: true, opacity: .13, depthWrite: false });
  const detail = new THREE.Group();
  group.add(detail, box(48, .31, 41, paving, 0, 0, 3.5),
    box(45, 12, 24, ink, 0, 1.68, -5),
    box(45, 2.9, 5.35, ink, 0, 10.78, 9.61),
    box(42, 11.6, 22, cladding, -1.5, 13.68, -5.5),
    box(43.4, .7, 23, ink, -1.5, 25.28, -5.5),
    box(44, .24, .46, rose, -1.5, 25.89, 6.06),
    box(43.8, .31, 5.3, amber, 0, 10.46, 9.61),
    box(43.8, .18, 5.25, amber, 0, 1.69, 9.61),
    box(43.5, 7, .23, warm, 0, 1.78, 7.14));
  const pane = box(43.4, 7.19, .09, glass, 0, 1.86, 12.18);
  detail.add(pane);
  for (let i = -9; i <= 9; i++) {
    const x = i * 2.36;
    group.add(box(.14, 7.29, .28, copper, x, 1.78, 12.25),
      box(.16, .13, 4.6, cream, x, 8.21, 9.72));
    if (Math.abs(i) < 3) continue;
    group.add(box(1.07, 2.12, .86, ink, x + .69, 1.91, 10.23),
      box(.87, .68, .07, i % 2 ? jade : rose, x + .69, 3.61, 10.68),
      box(1.6, .19, .45, cream, x + .65, 6.55, 8.35),
      box(.53, 4.7, .23, cladding, x - .63, 2.37, 7.56));
  }

  // 一整面嵌入式 LED 的四边收口，屏幕下方留一条连续的金色檐线。
  group.add(box(39.8, 11.25, 1.28, ink, -1.4, 14.1, 5.62),
    box(40.5, .23, .44, amber, -1.4, 13.86, 6.28));
  const screen = pixelScreen();
  const display = new THREE.Mesh(new THREE.PlaneGeometry(38.8, 10.5),
    new THREE.MeshBasicMaterial({ map: screen.texture, color: new THREE.Color().setScalar(1.66) }));
  display.position.set(-1.4, 19.68, 6.3);
  display.userData.dynamic = true;
  display.name = '像素幕墙';
  detail.add(display);
  for (const side of [-1, 1]) {
    group.add(box(.16, 10.55, .20, side < 0 ? rose : jade, -1.4 + side * 19.58, 14.4, 6.3));
    for (let i = 0; i < 10; i++) {
      const z = -14.8 + i * 2.1;
      group.add(box(.28, 11.2, .24, i % 3 === 0 ? copper : cladding, -1.5 + side * 21.08, 13.88, z));
    }
    group.add(box(.55, 9.12, 5.31, cladding, side * 22.1, 1.66, 9.65));
    for (const z of [-14.3, -10.6, -6.9, -3.2, .5, 4.2]) {
      group.add(box(.24, 5.88, 2.93, warm, side * 22.56, 2.45, z),
        box(.34, .2, 3.15, cream, side * 22.62, 7.97, z));
    }
  }

  group.add(box(45.6, 1.38, 10.7, ink, 0, 9.03, 14.63),
    box(46.1, .22, 11.04, copper, 0, 10.33, 14.64),
    box(45.85, .21, 11, rose, 0, 9.94, 14.65),
    box(44.65, .13, 10.4, warm, 0, 9.03, 14.66),
    archFace(0, 1.68, 12.45, 13.3, 7.15, 4.2, amber),
    archFace(0, 1.72, 12.63, 12.3, 6.68, 4, ink),
    archFace(0, 1.74, 12.83, 11.3, 6.1, 3.6, warm),
    box(.22, 5.96, .36, ink, 0, 1.73, 13.09));
  for (const x of [-5, -2.5, 2.5, 5]) {
    group.add(box(.13, 3.92, .27, copper, x, 1.75, 13.07));
  }
  const paintBulbs = canopyBulbs(detail, 44.5, 19.96, 10.62);
  const paintBlade = animatedBlade(detail, group, ink, amber, rose);
  const sign = panel(signTex([
    { text: () => t('cityPlace_arcade'), color: '#f9d6b0', blur: 0 },
  ], { w: 720, h: 148, bg: '#24202b', border: '#946d7e', font: '770 104px system-ui,sans-serif', glow: 0 }), 19, 3.86, 1.28);
  sign.position.set(0, 11.78, 12.26);
  group.add(sign);

  const trails = roofRings(group, detail, cladding, cream, rose, jade);

  entranceSteps(group, cladding, copper, 22, 20.4, 11.6);
  for (const side of [-1, 1]) {
    group.add(box(.18, .047, 10.9, amber, side * 12.9, .31, 18.05),
      box(10.8, .047, .20, rose, side * 16.3, .31, 23.24),
      box(10.8, .047, .16, amber, side * 16.3, .31, 22.67));
    for (const x of [14.4, 20.6]) for (const z of [15.6, 20.4]) {
      group.add(cyl(.26, .43, 2.76, ink, side * x, .31, z, 8),
        cyl(.20, .32, 1.05, amber, side * x, 2.32, z, 8),
        cyl(.31, .31, .13, copper, side * x, 3.37, z, 8));
    }
    const pool = lightPool('#ffba7a', 8.4, 1.25);
    pool.position.set(side * 16.4, .36, 20.8);
    group.add(pool);
  }
  const pool = lightPool('#ffd09c', 12.1, 1.12);
  pool.position.set(0, .34, 16.5);
  group.add(pool);
  const crowd = quality === 'low' ? undefined : frontagePeople(group,
    [[-8, 21.5, .31], [-13, 19.5, .31], [-15, 20.6, .31], [8.4, 22.5, .31],
      [12.3, 21, .31], [5.5, 18.3, 1], [6.6, 16.1, 1.68], [-4, 17.6, 1]]
      .map(([x, z, y], i) => ({
        x, y, z, yaw: i * 1.12, stride: i === 3 || i === 4 ? 1.15 : 0,
        coat: ['#a07878', '#607783', '#9a825e', '#7c6582'][i % 4],
        skin: ['#bb9b8c', '#a77c68', '#7f5c50'][i % 3],
      })));
  return {
    group, anchor: new THREE.Vector3(0, 22, 0), hub: new THREE.Vector3(0, 6, 13), frontage: 24,
    update(time, { reduced }) {
      if (!detail.parent.visible) return;
      paintBulbs(reduced ? 0 : Math.floor(time * 15) % 9);
      const glyph = Math.floor(time * 3) % 12;
      paintBlade(reduced ? 6 : Math.min(6, glyph + 1));
      trails.rotation.z = reduced ? 0 : time * .34;
      screen.paint(reduced ? 0 : Math.floor(time * 8) % 135);
      crowd?.update(reduced ? 0 : time);
    },
  };
}
