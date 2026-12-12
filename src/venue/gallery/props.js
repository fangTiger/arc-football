import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { lang } from '../../world/i18n-city.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

function parquet(ctx, w, h) {
  const random = rng(522);
  const colors = ['#745343', '#795847', '#7f5c49', '#896350', '#6d5044'];
  const size = 64;
  ctx.fillStyle = '#47352f';
  ctx.fillRect(0, 0, w, h);
  for (let row = 0; row < h / size; row++) for (let col = 0; col < w / size; col++) {
    ctx.save();
    ctx.translate((col + .5) * size, (row + .5) * size);
    if ((row + col) % 2) ctx.rotate(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const y = -size / 2 + i * 16;
      ctx.fillStyle = colors[Math.floor(random() * colors.length)];
      ctx.fillRect(-31, y, 63, 15);
      for (let j = 0; j < 10; j++) {
        ctx.fillStyle = j % 3 ? '#cfa28024' : '#33232538';
        ctx.fillRect(-31 + random() * 43, y + random() * 14, 9 + random() * 12, 1);
      }
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#d2aa75';
  for (const inset of [31, 40]) ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
}

function carpet(ctx, w, h) {
  ctx.fillStyle = '#354d4e';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c29969';
  for (const inset of [8, 14]) ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
  ctx.fillStyle = '#93a59b30';
  for (let x = 25; x < w - 24; x += 7) for (let y = 25; y < h - 24; y += 8) {
    ctx.fillRect(x + y % 3, y, 3, 1);
  }
}

export function dressGallery(scene, rooms) {
  const set = dressing(scene, ({ box, cylinder, panel, graphic, label, ground }) => {
    const walnut = surface('#694937');
    const bronze = surface('#ac8051', { metalness: .25 });
    const bronzeEdge = lit('#b88757');
    const cream = surface('#958476');
    const deep = surface('#302d37');
    const soffit = surface('#423843', { emissive: '#503740', emissiveIntensity: .26 });
    const teal = surface('#395656');
    const lamp = lit('#f1c290');
    const light = graphic(128, 128, lightPool, { transparent: true });
    const night = graphic(1280, 320, skyline('market'));
    ground(graphic(1024, 832, parquet), 0, 0, 1.8, 38, 30);
    const runner = graphic(1024, 256, carpet, { floor: true });
    ground(runner, 2.65, .012, 9.85, 24.5, 2.66);

    // 吊顶格栅悬在展墙额板之上，暖色轨道灯沿参观方向连续布置。
    box(soffit, 0, 8.88, 7.2, 35.5, .22, 34);
    for (let x = -17.4; x < 17.6; x += 1.35) {
      box(walnut, x, 8.60, 7.2, .125, .31, 33.7);
    }
    for (const z of [-6.0, -.75, 4.5, 9.75, 15, 20.25]) {
      box(deep, 0, 8.35, z, 35, .20, .31);
      box(bronzeEdge, 0, 8.24, z, 34.8, .026, .102);
    }
    for (const z of [-1.6, 6.1]) {
      box(deep, 0, 7.69, z, 32.5, .12, .13);
      for (const x of [-13.9, -8.3, -2.77, 2.77, 8.3, 13.9]) {
        cylinder(deep, x, 8.03, z, .05, .66, .05);
        cylinder(deep, x, 7.44, z, .32, .39, .32).rotation.x = .29;
        cylinder(lamp, x, 7.244, z - .058, .239, .033, .239).rotation.x = .29;
        ground(light, x, .023, z - 2.0, 4.7, 6.4);
      }
    }
    ground(light, 6.55, .023, 8.85, 6.2, 6.3);
    ground(light, -4.45, .023, 10.5, 6.1, 5.0);

    // 两侧展厅间较宽的接缝保留门洞，中央窄缝只收墙边。
    for (let i = 1; i < rooms.length; i++) {
      const left = rooms[i - 1].room, right = rooms[i].room;
      const a = left.localToWorld(new THREE.Vector3(3.12, 0, -.32));
      const b = right.localToWorld(new THREE.Vector3(-3.12, 0, -.32));
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      const yaw = Math.atan2(a.z - b.z, b.x - a.x);
      const width = a.distanceTo(b);
      if (width > .8) {
        for (const edge of [a, b]) {
          box(walnut, edge.x, 1.77, edge.z, .14, 3.54, .3).rotation.y = yaw;
        }
        box(walnut, x, 3.51, z, width + .13, .18, .33).rotation.y = yaw;
        box(cream, x, 4.99, z, width + .13, 2.78, .3).rotation.y = yaw;
      } else {
        box(walnut, x, 3.16, z, width + .12, 6.32, .3).rotation.y = yaw;
      }
      box(cream, x, 7.26, z, .72, 1.9, .52);
      box(deep, x, 8.24, z, .78, .15, .58);
    }
    // 门洞留在右侧末厅边缘，窗格沿右墙向前延伸。
    for (const x of [15.93, 17.37]) {
      box(walnut, x, 2.96, -3.45, .18, 5.92, .38);
      box(cream, x, .17, -3.45, .28, .34, .47);
    }
    box(walnut, 16.65, 5.91, -3.45, 1.62, .24, .38);
    box(cream, 16.65, 6.70, -3.48, 1.62, 1.36, .35);
    for (const [i, z] of [-5.6, -1.2, 3.2, 7.6, 12].entries()) {
      panel(night, 17.65, 3.29, z, 4.30, 5.96, [i / 5, (i + 1) / 5]).rotation.y = -Math.PI / 2;
      box(deep, 17.84, 3.3, z, .29, 6.60, 4.4);
      for (const y of [.26, 1.56, 4.90, 6.31]) box(walnut, 17.49, y, z, .38, .115, 4.4);
      for (const dz of [-2.19, 0]) box(walnut, 17.49, 3.29, z + dz, .27, 6.0, .093);
      box(bronzeEdge, 17.28, .34, z, .027, .041, 4.35);
    }
    // 夹层高窗在展厅后方露出市集的天际线。
    panel(night, 6.45, 7.48, -9.57, 18.6, 1.48);
    for (const x of [-2.90, .22, 3.34, 6.46, 9.58, 12.7, 15.8]) {
      box(walnut, x, 7.48, -9.52, .115, 1.56, .12);
    }
    for (const y of [6.72, 8.24]) box(walnut, 6.45, y, -9.5, 18.8, .115, .14);

    // 中央玻璃展柜低于挂画视线，入口柜台和长椅避开挂画员的直线路径。
    const x = 6.57, z = 9.18;
    box(deep, x, .11, z, 2.88, .22, 1.75);
    box(walnut, x, .62, z, 2.71, 1.06, 1.57);
    box(cream, x, 1.17, z, 2.83, .15, 1.68);
    box(bronze, x, 1.27, z, 2.31, .055, 1.32);
    const glass = new THREE.MeshBasicMaterial({
      color: '#b7dfdc', transparent: true, opacity: .10, depthWrite: false,
    });
    box(glass, x, 1.94, z, 2.31, 1.34, 1.32);
    for (const dy of [1.30, 2.61]) {
      for (const dz of [-.66, .66]) box(bronzeEdge, x, dy, z + dz, 2.31, .024, .024);
      for (const dx of [-1.15, 1.15]) box(bronzeEdge, x + dx, dy, z, .024, .024, 1.32);
    }
    for (const dx of [-1.15, 1.15]) for (const dz of [-.66, .66]) {
      box(bronzeEdge, x + dx, 1.95, z + dz, .024, 1.31, .024);
    }
    cylinder(deep, x, 1.33, z, 1.05, .102, .80);
    for (let i = 0; i < 9; i++) {
      const angle = i * .52;
      const ribbon = box(i % 3 ? bronze : teal, x + Math.cos(angle) * .50, 1.44 + i * .121,
        z + Math.sin(angle) * .33, .94 - i * .042, .101, .25);
      ribbon.rotation.set(0, -angle, .17);
    }
    label(1.70, .43, x, .76, z + .791, '回声 · 立体习作', 'ECHO STUDY', '#293c3f');

    for (const [bx, bz] of [[-1.6, 10.0], [10.23, 8.7]]) {
      for (const dx of [-.92, .92]) box(deep, bx + dx, .21, bz, .15, .41, .59);
      box(walnut, bx, .46, bz, 2.56, .15, .69);
      box(teal, bx, .58, bz, 2.40, .10, .62);
    }
    const deskX = -4.55, deskZ = 10.7;
    box(deep, deskX, .11, deskZ, 3.18, .22, 1.35);
    box(walnut, deskX, .66, deskZ, 3.05, 1.04, 1.22);
    box(cream, deskX, 1.22, deskZ, 3.25, .14, 1.4);
    for (let i = 0; i < 23; i++) {
      box(bronze, deskX - 1.41 + i * .128, .61, deskZ + .62, .032, .75, .043);
    }
    box(teal, deskX, .73, deskZ + .669, 1.85, .56, .10);
    label(1.72, .45, deskX, .75, deskZ + .727, '接待处', 'RECEPTION', '#354e4b');
    for (let i = 0; i < 6; i++) box(i % 2 ? teal : cream, deskX - 1.0 + i * .111, 1.39,
      deskZ + .17, .083, .24, .34).rotation.z = -.12;
    box(deep, deskX + .44, 1.38, deskZ + .14, .94, .17, .30);
    label(1.80, .65, deskX + .51, 1.73, deskZ + .208, '← 展厅导览 →', '← GALLERY GUIDE →', '#293c3f');

    ground(runner, 4.9, .026, 13.6, 17.2, 3.15);
    const studyX = 13.7, studyZ = 10.1;
    box(deep, studyX, .13, studyZ, 2.65, .26, 1.72);
    box(walnut, studyX, .62, studyZ, 2.34, .89, 1.53);
    box(bronze, studyX, 1.11, studyZ, 2.46, .096, 1.60);
    for (let i = 0; i < 9; i++) {
      const angle = i * .74;
      box(i % 3 ? bronze : teal, studyX + Math.cos(angle) * .42, 1.21 + .112 * i,
        studyZ + Math.sin(angle) * .34, 1.17 - i * .04, .083, .25).rotation.set(.14, -angle, -.17);
    }
    label(1.72, .42, studyX, .66, studyZ + .80, '折线 · 铜构', 'FOLDED BRONZE', '#293c3f');
    ground(light, studyX, .031, studyZ, 4.5, 4);
  });
  set.name = 'gallery-dressing';

  for (const [x, z, intensity] of [[6.57, 8.8, 14], [-4.55, 10.3, 10]]) {
    const warm = new THREE.PointLight('#ffca93', intensity, 7.5);
    warm.position.set(x, 5.4, z);
    set.add(warm);
  }
}

export function workLabels(room, plane, slots) {
  const width = 5.64, height = 2.02, centerY = 1.64;
  const captions = canvasTexture(1200, 430);
  const material = new THREE.MeshBasicMaterial({ map: captions.texture, transparent: true, depthWrite: false });
  const face = mesh(room, plane, material, 0, centerY, .171, width, height);
  face.raycast = () => {};
  let previous;
  return () => {
    const labels = slots.map((slot, index) => {
      const work = slot.userData.work;
      if (!work) return String(index + 1).padStart(2, '0') + (lang() === 'zh' ? ' · 待展' : ' · OPEN');
      const id = String(work.tokenId);
      return '#' + (id.length > 12 ? id.slice(0, 6) + '…' + id.slice(-4) : id);
    });
    const key = labels.join('|');
    if (key === previous) return;
    previous = key;
    captions.redraw((ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '750 62px system-ui, "PingFang SC", sans-serif';
      slots.forEach(({ position }, i) => {
        const x = (position.x / width + .5) * w;
        const y = (.5 - (position.y - .79 - centerY) / height) * h;
        ctx.fillStyle = '#a18161';
        ctx.fillRect(x - 102, y - 36, 204, 72);
        ctx.fillStyle = '#e4cfaa';
        ctx.fillRect(x - 100, y - 34, 200, 68);
        ctx.fillStyle = '#2e2728';
        ctx.fillText(labels[i], x, y + 1, 182);
      });
    });
  };
}
