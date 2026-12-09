import * as THREE from 'three';
import { bus } from '../../bus.js';
import { t } from '../../world/i18n-city.js';
import { rng } from '../../render/textures.js';
import { createAmbient, walk, work } from '../ambient.js';
import { batch, cube, disposeMarket, instance, surface } from '../market-scene.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { headline, newsCopy } from './copy.js';
import { dressNewsstand } from './props.js';

const grade = { ...VENUE_GRADE, exposure: 1.12, bloom: [.32, .36, .88], vig: .57, contrast: 1.06 };
const ink = '#213b3b';
const paper = '#eadac0';
const coverColors = ['#b95f48', '#517c7e', '#beb16e', '#a96370', '#607387', '#d19962'];
const coverTitles = [['时事', '夜版', '城市', '观察', '周刊', '简报'], ['CURRENT', 'NIGHT', 'CITY', 'REVIEW', 'WEEKLY', 'BRIEF']];
const basic = (map, extra) => new THREE.MeshBasicMaterial({ map, ...extra });
const standard = (color, roughness = .73, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const center = (ctx, value, x, y, maxWidth) => {
  ctx.textAlign = 'center';
  ctx.fillText(value, x, y, maxWidth);
};

function put(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

const box = (parent, material, w, h, d, x, y, z) => put(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
const plane = (parent, material, w, h, x, y, z) => put(parent, new THREE.PlaneGeometry(w, h), material, x, y, z);

function sidewalkTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const random = rng(42);
    ctx.fillStyle = '#393b3d';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 8; col++) {
      const x = col * 64 + (row % 2) * 32, y = row * 64;
      const gray = 76 + random() * 20;
      const warm = (row + col * 3) % 5 === 0;
      ctx.fillStyle = warm ? `rgb(${gray + 12},${gray + 5},${gray})` : `rgb(${gray},${gray + 6},${gray + 8})`;
      ctx.fillRect(x + 1, y + 1, 62, 62);
      ctx.fillStyle = '#b4b0a02c';
      ctx.fillRect(x + 2, y + 1, 60, 1);
    }
    for (let i = 0; i < 8000; i++) {
      ctx.fillStyle = random() < .5 ? '#c8cbd31a' : '#0f171f2a';
      ctx.fillRect(random() * w, random() * h, 1 + random() * 4, 1);
    }
  }).texture;
}

function street(scene) {
  const pavement = sidewalkTexture();
  pavement.wrapS = pavement.wrapT = THREE.RepeatWrapping;
  pavement.repeat.set(12, 2.6);
  const tiles = new THREE.MeshStandardMaterial({ map: pavement, roughness: .54, metalness: .14 });
  const asphalt = standard('#233340', .34, .32);
  const curb = standard('#677774');
  plane(scene, asphalt, 120, 100, 0, -.18, 10).rotation.x = -Math.PI / 2;
  box(scene, curb, 70, .18, 11, 0, -.08, -.05);
  plane(scene, tiles, 70, 11, 0, .012, -.05).rotation.x = -Math.PI / 2;

  // 沿镜头方向拉长灯色，在画布上打散反光边缘，保留路面纹理。
  const { texture: reflection } = canvasTexture(192, 256, (ctx, w, h) => {
    const shine = ctx.createRadialGradient(96, 112, 5, 96, 112, 95);
    shine.addColorStop(0, '#ffedcdce');
    shine.addColorStop(.33, '#f5d9b582');
    shine.addColorStop(.72, '#ecd5b22b');
    shine.addColorStop(1, '#ebd2b300');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    const random = rng(77);
    for (let i = 0; i < 170; i++) {
      ctx.fillStyle = `rgba(0,0,0,${random() * .65})`;
      ctx.fillRect(random() * w, random() * h, 5 + random() * 50, 1 + random() * 3);
    }
  });
  for (const [x, z, w, d, color, opacity] of [
    [-4.5, 5.8, 5, 12, '#ffbb7c', .75], [.6, 5.4, 7.8, 11, '#75e0d7', .36],
    [6.5, 6.7, 4.3, 11, '#ffc78b', .54], [-1, 1.8, 8.2, 6, '#ffdb9d', .52],
  ]) {
    const patch = plane(scene, basic(reflection, { color, opacity, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending }), w, d, x, .027, z);
    patch.rotation.x = -Math.PI / 2;
  }
  const paint = standard('#b6ab80', .9);
  for (let x = -24; x < 25; x += 4) {
    box(scene, paint, 2.35, .012, .07, x, -.168, 9);
  }
}

function background(scene) {
  const random = rng(60);
  const windows = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#354454';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#293b49' : '#41505d';
      ctx.fillRect(0, i * 32, w, 2);
    }
    for (let y = 11; y < h; y += 40) for (let x = 9; x < w; x += 32) {
      ctx.fillStyle = '#222f3c';
      ctx.fillRect(x - 3, y - 2, 23, 25);
      ctx.fillStyle = random() < .27 ? '#9d7854' : '#243445';
      ctx.fillRect(x, y, 17, 19);
      ctx.fillStyle = '#20323f';
      ctx.fillRect(x + 8, y, 1, 19);
      ctx.fillRect(x, y + 8, 17, 1);
    }
  }).texture;
  const facade = basic(windows, { color: '#bcc2c8' });
  const slate = standard('#334453');
  const trim = standard('#54616b');
  for (const [x, z, w, h] of [[-13, -17, 9, 9], [-1.2, -19, 10.6, 7.2], [11, -21, 9, 11], [24, -26, 12, 14], [-23, -23, 10, 14]]) {
    box(scene, slate, w, h, 5, x, h / 2, z);
    plane(scene, facade, w - .25, h - 1.75, x, h / 2 + .1, z + 2.52);
    box(scene, trim, w + .16, .16, 5.2, x, h - .16, z);
    box(scene, trim, w + .16, .13, 5.12, x, 1.08, z);
  }
  const planter = standard('#435450');
  const leaves = standard('#435c4b');
  const bark = standard('#544944');
  for (const [x, z, seed] of [[-6.75, -3.4, 2], [6.4, -4.1, 4], [12.6, -3.5, 3]]) {
    box(scene, planter, 1.4, .31, 1.4, x, .16, z);
    put(scene, new THREE.CylinderGeometry(.08, .14, 3, 8), bark, x, 1.53, z);
    for (let i = 0; i < 5; i++) {
      const crown = put(scene, new THREE.SphereGeometry(1.1, 8, 6), leaves,
        x + Math.cos(i * 2) * .66, 2.5 + (i % 3) * .57, z + Math.sin(i * 2) * .45);
      crown.scale.set(.93, 1, .85 + seed * .04);
    }
  }
}

function coverTexture(index) {
  return canvasTexture(160, 208, (ctx, w, h) => {
    const color = coverColors[index % coverColors.length];
    ctx.fillStyle = index % 3 ? paper : color;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = index % 3 ? ink : '#f7e6bb';
    ctx.font = 'bold 30px Georgia, "Songti SC", serif';
    center(ctx, coverTitles[index % 2][index % 6], 80, 36, 130);
    ctx.fillStyle = index % 3 ? color : ink;
    ctx.fillRect(12, 45, 136, 91);
    ctx.fillStyle = '#eac290';
    ctx.beginPath();
    ctx.arc(103 - index * 5, 79, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#203d47';
    ctx.beginPath();
    ctx.moveTo(12, 125);
    ctx.lineTo(50 + index * 4, 72);
    ctx.lineTo(102, 118);
    ctx.lineTo(148, 91);
    ctx.lineTo(148, 136);
    ctx.lineTo(12, 136);
    ctx.fill();
    ctx.fillStyle = index % 3 ? '#7b7a66' : '#faedc5';
    for (let y = 150; y < 196; y += 8) {
      ctx.fillRect(12, y, 63 - y % 7, 2);
      ctx.fillRect(82, y, 64 - y % 17, 2);
    }
  }).texture;
}

function kiosk(scene) {
  const metal = standard('#527877', .38, .47);
  const frame = standard('#98a69e', .37, .48);
  const dark = standard('#253e3d', .62, .24);
  const red = standard('#a75c3e', .58, .14);
  const wood = standard('#9f7757', .68);
  const counter = standard('#c8ad83', .52);
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffdfad').multiplyScalar(1.6) });
  const sideGlass = new THREE.MeshStandardMaterial({ color: '#3e706c', metalness: .42, roughness: .22,
    emissive: '#346153', emissiveIntensity: .38 });
  box(scene, dark, 7.65, .11, 4.1, 0, .06, -.38);
  box(scene, metal, 7.34, 3.34, .18, 0, 1.8, -2.22);
  box(scene, metal, .13, 3.34, 3.74, -3.59, 1.8, -.36);
  box(scene, sideGlass, .14, 3.34, 3.74, 3.59, 1.8, -.36);
  for (const x of [-3.58, -1.55, 1.55, 3.58]) {
    box(scene, frame, .11, 3.38, .17, x, 1.8, 1.55);
    box(scene, dark, .25, .23, .21, x, .26, 1.58);
  }
  for (let i = 0; i < 9; i++) {
    box(scene, metal, .044, 2.13, .075, 3.675, 1.98, -1.92 + i * .39);
  }
  box(scene, dark, .18, .15, 3.7, 3.68, 1.01, -.37);
  box(scene, dark, 7.55, .19, 3.99, 0, 3.45, -.38);
  box(scene, red, 7.96, .21, 4.56, 0, 3.59, -.16);
  box(scene, frame, 8.02, .038, 4.59, 0, 3.72, -.16);
  box(scene, dark, 8.02, .09, .10, 0, 3.48, 2.07);
  box(scene, bulb, 7.54, .035, .035, 0, 3.41, 1.97);

  box(scene, metal, 3.09, 1.08, .29, 0, .65, 1.48);
  box(scene, counter, 3.22, .12, .85, 0, 1.22, 1.44);
  box(scene, red, 2.95, .11, .035, 0, .29, 1.645);
  for (const x of [-1.14, -.4, .4, 1.14]) box(scene, frame, .032, .72, .032, x, .76, 1.65);

  // 后墙书格、找零盘和小电视。
  for (let i = 0; i < 3; i++) {
    box(scene, wood, 3.22, .066, .59, -.34, .76 + i * .72, -1.86);
  }
  for (let i = 0; i < 10; i++) {
    const books = standard(coverColors[i % coverColors.length]);
    box(scene, books, .14, .38 + (i % 3) * .06, .27, -1.69 + i * .185, 1.76, -1.72);
  }
  box(scene, dark, .54, .047, .34, -.77, 1.305, 1.58);
  box(scene, frame, .42, .014, .25, -.77, 1.335, 1.58);
  for (let i = 0; i < 5; i++) {
    put(scene, new THREE.CylinderGeometry(.027, .027, .008, 12), counter, -.9 + i * .062, 1.347, 1.57 + (i % 2) * .056);
  }
  const tv = canvasTexture(160, 128, (ctx, w, h) => {
    ctx.fillStyle = '#315c58';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#88ded1';
    ctx.fillRect(11, 27, 139, 4);
    for (let i = 0; i < 9; i++) ctx.fillRect(14 + 15 * i, 97 - (i % 4) * 12, 8, 20 + (i % 4) * 12);
    ctx.fillStyle = '#19333377';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  }).texture;
  box(scene, dark, .61, .51, .41, -.98, 1.56, .19);
  plane(scene, basic(tv), .47, .34, -.98, 1.57, .402);
  box(scene, red, .46, .075, .32, -.98, 1.28, .21);

  const covers = Array.from({ length: 6 }, (_, i) => basic(coverTexture(i)));
  for (const side of [-1, 1]) {
    const x = side * 2.56;
    box(scene, wood, 1.93, 2.72, .15, x, 1.64, 1.45);
    for (const edge of [-.98, .98]) box(scene, dark, .075, 2.77, .36, x + edge, 1.63, 1.61);
    for (const [row, y] of [1.08, 1.85, 2.62].entries()) {
      box(scene, dark, 1.96, .059, .40, x, y - .405, 1.64);
      for (const [col, shift] of [-.61, 0, .61].entries()) {
        const cover = plane(scene, covers[(row * 3 + col + (side > 0 ? 2 : 0)) % covers.length], .53, .69, x + shift, y - .024, 1.66);
        cover.rotation.x = -.13;
      }
      box(scene, frame, 1.91, .033, .035, x, y - .22, 1.78);
    }
  }
  const interior = new THREE.PointLight('#ffd3a0', 14, 7, 1.7);
  interior.position.set(0, 2.95, 1.2);
  scene.add(interior);

  const mast = canvasTexture(1120, 140);
  plane(scene, basic(mast.texture), 7.42, .83, 0, 4.13, 1.5);
  box(scene, dark, 7.54, .84, .19, 0, 4.13, 1.385);
  box(scene, red, 7.68, .068, .24, 0, 4.56, 1.385);

  const ticker = canvasTexture(1536, 88);
  plane(scene, basic(ticker.texture), 7.4, .43, 0, 3.63, 2.137);
  return { mast, ticker };
}

function makeExtra(scene, slot) {
  const plate = canvasTexture(256, 344);
  const mesh = plane(scene, basic(plate.texture, { side: THREE.DoubleSide }), .52, .70, 0, 0, 0);
  mesh.visible = false;
  const target = new THREE.Vector3(1.95 + (slot % 3) * .61, 2.54 - Math.floor(slot / 3) * .77, 1.805);
  return {
    mesh, target,
    paint(item) {
      plate.redraw((ctx, w, h) => {
        ctx.fillStyle = '#f1e2bb';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#9e4e38';
        ctx.fillRect(9, 9, w - 18, 57);
        ctx.fillStyle = '#fff2cc';
        ctx.font = 'bold 34px Georgia, "Songti SC", serif';
        center(ctx, newsCopy().extra, w / 2, 48, 224);
        ctx.fillStyle = ink;
        ctx.font = 'bold 23px system-ui';
        const words = Array.from(headline(item)).slice(0, 50);
        for (let i = 0; i < words.length; i += 13) center(ctx, words.slice(i, i + 13).join(''), w / 2, 103 + 30 * (i / 13), 226);
        ctx.fillStyle = '#8b8f78';
        for (let y = 225; y < 323; y += 13) ctx.fillRect(16, y, w - 32 - y % 9, 3);
      });
    },
  };
}

export function createNewsScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#20364c');
  scene.fog = new THREE.FogExp2('#20364c', .029);
  const camera = new THREE.PerspectiveCamera(39, 1, .1, 110);
  const narrow = matchMedia('(max-width: 800px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let wasNarrow;
  function frame() {
    if (wasNarrow === narrow.matches) return;
    wasNarrow = narrow.matches;
    camera.position.set(...(wasNarrow ? [5.8, 3.8, 24] : [6.45, 4.15, 14.3]));
    camera.lookAt(...(wasNarrow ? [0, .13, .45] : [2.6, 2.13, .5]));
  }
  frame();

  scene.add(new THREE.HemisphereLight('#d3e5f4', '#79634e', 1.8));
  const key = new THREE.DirectionalLight('#ffd8ab', 1.48);
  key.position.set(-4, 8, 6);
  const rim = new THREE.DirectionalLight('#83cce5', 1.15);
  rim.position.set(8, 6, -5);
  scene.add(key, rim);
  street(scene);
  background(scene);
  const { mast, ticker } = kiosk(scene);
  dressNewsstand(scene);
  const papers = Array.from({ length: 6 }, (_, i) => makeExtra(scene, i));
  const clips = batch(scene, cube, surface('#bc9567', { metalness: .24 }), papers.length);
  clips.raycast = () => {};
  let extras = [], hanging, lastHang = -Infinity;
  let latest = [], line = '', offset = 0, lastPaint = -Infinity;
  const handAt = new THREE.Vector3(.85, 1.6, 1.06);
  const paperFrom = new THREE.Vector3();
  const ambient = createAmbient({
    scene, seed: 195, minimum: 4,
    actors: [
      { scale: 1.03, appearance: { clothing: '#a05e42', casual: false, helmet: '#4e605a', capBrim: true },
        pose: () => {
          const phase = hanging?.phase ?? 0;
          return { at: [.8 + phase * .49, .12, .83], yaw: -1.24 * (1 - phase),
            action: hanging ? 'operate' : 'sort', reach: hanging ? Math.sin(Math.PI * phase) : undefined };
        },
        onPose(hand) { hand?.getWorldPosition(handAt); } },
      { at: [-2.9, .02, 2.78], yaw: 1.28, scale: 1.02, mail: true, appearance: { clothing: '#9d7451' },
        loop: [work('read', [-2.9, .02, 2.78], 1.28, [4, 8]), work('wait', [-2.9, .02, 2.78], 1.1, [2, 4])] },
      { at: [3.4, .02, 2.98], yaw: 2.14, scale: .97, appearance: { clothing: '#5d768b' },
        loop: [work('wait', [3.4, .02, 2.98], 2.14, [5, 9]), work('read', [3.4, .02, 2.98], 1.98, [4, 8])] },
      { at: [-4.25, .02, 4.25], scale: .92, appearance: { clothing: '#8e645e' },
        loop: [walk([-4.25, .02, 4.25], [-1.1, .02, 4.55], [2, .02, 4.55], [4.8, .02, 4.7]),
          work('wait', [4.8, .02, 4.7], -1.9, [3, 6]),
          walk([4.8, .02, 4.7], [2, .02, 4.55], [-1.1, .02, 4.55], [-4.25, .02, 4.25])] },
    ],
  });

  function syncClips() {
    clips.count = 0;
    // 头一张翻飞时不带夹子，等它抵达绳索再显示。
    for (let slot = Number(Boolean(hanging)); slot < extras.length; slot++) {
      const { x, y, z } = papers[slot].target;
      instance(clips, clips.count, x, y + .376, z + .035, .086, .118, .051);
    }
  }

  function paintTicker(dt = 0) {
    ticker.redraw((ctx, w, h) => {
      ctx.fillStyle = '#162622';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffd28b';
      ctx.font = '600 55px ui-monospace, "PingFang SC", monospace';
      ctx.textBaseline = 'middle';
      const sequence = line || newsCopy().waiting;
      const width = ctx.measureText(sequence).width + 155;
      offset = (offset + dt * 170) % width;
      for (let x = 42 - offset; x < w; x += width) ctx.fillText(sequence, x, h / 2 + 2);
      ctx.fillStyle = '#18262049';
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    });
  }

  function syncTicker() {
    const next = latest.map(item => Array.from(headline(item)).slice(0, 105).join('')).join('    ◆    ');
    if (next === line) return;
    line = next;
    paintTicker();
  }

  function localize() {
    mast.redraw((ctx, w, h) => {
      ctx.fillStyle = '#1d3535';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#bf9363';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 8, w - 24, h - 16);
      ctx.fillStyle = '#f4d7a1';
      ctx.font = 'bold 71px Georgia, "Songti SC", serif';
      center(ctx, t('cityPlace_newsstand'), w / 2, 80, 980);
      ctx.fillStyle = '#a9c8ba';
      ctx.font = '700 21px system-ui';
      center(ctx, newsCopy().editions, w / 2, 116, 970);
    });
    line = '';
    offset = 0;
    syncTicker();
    if (!line) paintTicker();
    extras.forEach((item, slot) => papers[slot].paint(item));
  }

  function hang(item, now) {
    const moving = !reduced.matches;
    lastHang = now;
    extras = [item, ...extras].slice(0, papers.length);
    extras.forEach((entry, index) => {
      const paper = papers[index];
      paper.paint(entry);
      paper.mesh.position.copy(paper.target);
      paper.mesh.visible = true;
    });
    hanging = undefined;
    papers[0].mesh.rotation.set(0, 0, 0);
    if (moving) {
      paperFrom.copy(handAt);
      hanging = { start: now, phase: 0 };
      papers[0].mesh.position.copy(paperFrom);
    }
    syncClips();
    bus.emit('market:sound', { place: 'newsstand', kind: 'paper' });
  }

  return {
    scene, camera, ambient, grade, localize,
    onNews(state) {
      if (latest !== state.latest) {
        latest = state.latest;
        syncTicker();
      }
      const now = performance.now();
      if (state.fresh.length && now - lastHang >= 10_000) hang(state.fresh[0], now);
    },
    update() {
      frame();
      const now = performance.now();
      if (!reduced.matches && now - lastPaint >= 65) {
        paintTicker(Math.min(.15, (now - lastPaint) / 1000));
        lastPaint = now;
      }
      if (hanging) {
        const phase = hanging.phase = Math.min(1, (now - hanging.start) / 840);
        const { mesh, target } = papers[0];
        const arc = Math.sin(phase * Math.PI);
        mesh.position.lerpVectors(paperFrom, target, phase);
        mesh.position.y += arc * .31;
        mesh.rotation.set(-arc * .38, arc * .72, arc * .16);
        if (phase === 1) {
          hanging = null;
          syncClips();
        }
      }
    },
    stats: () => ({ extras: extras.length }),
    dispose() { disposeMarket(scene); },
  };
}
