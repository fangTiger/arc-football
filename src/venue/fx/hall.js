import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { canvasTexture, createGlow } from '../scene-kit.js';

export const COUNTERS = [-7.2, -3.85, -.5, 2.85];
export const BOARD_X = -2.2;
export const DOOR_X = 6.9;

const matte = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .74, ...options });
const lit = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function stoneTexture(dark, light, seed) {
  const { texture } = canvasTexture(512, 512, (ctx, width, height) => {
    const rnd = rng(seed);
    const base = ctx.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, dark);
    base.addColorStop(.45, light);
    base.addColorStop(1, dark);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 12000; i++) {
      ctx.fillStyle = rnd() < .5 ? '#fff1' : '#0001';
      ctx.fillRect(rnd() * width, rnd() * height, rnd() * 5, 1);
    }
    for (let i = 0; i < 37; i++) {
      const start = rnd() * 1080 - 440;
      ctx.beginPath();
      ctx.moveTo(start, -30);
      for (let j = 1; j <= 28; j++) ctx.lineTo(start + j * 13 + Math.sin(j * .32 + i) * 32 + rnd() * 12, j * 20 - 30);
      ctx.strokeStyle = i % 4 ? '#18171723' : '#fff5';
      ctx.lineWidth = .5 + rnd() * 2.8;
      ctx.stroke();
    }
    ctx.strokeStyle = '#100e0d55';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, width - 4, height - 4);
  });
  texture.anisotropy = 8;
  return texture;
}

export function placard(scene, { x, y, z, width, height, resolution = 768, ink = '#f8ddaa', fill = '#162025', weight = 650 }) {
  const ratio = width / height;
  const art = canvasTexture(resolution, Math.max(64, Math.round(resolution / ratio)));
  const material = new THREE.MeshBasicMaterial({ map: art.texture, toneMapped: false, transparent: true });
  art.texture.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return {
    mesh,
    paint(text, color = ink, background = fill) {
      art.redraw((ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, w, h);
        if (background !== 'transparent') {
          ctx.strokeStyle = '#c9a66e91'; ctx.lineWidth = h > 150 ? 5 : 3;
          ctx.strokeRect(h * .075, h * .075, w - h * .15, h * .85);
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.font = weight + ' ' + Math.floor(h * .53) + 'px Georgia,"Songti SC",serif';
        ctx.fillText(text, w / 2, h * .51, w - h * .29);
      });
    },
  };
}

export function buildHall(scene) {
  const plaster = matte('#a58e71', { map: stoneTexture('#998c78', '#cbc3af', 22) });
  const limestone = matte('#e0cab1', { map: stoneTexture('#847b6a', '#ccc5b6', 44) });
  const green = matte('#90a49a', { map: stoneTexture('#273b35', '#536555', 32), roughness: .36 });
  const floor = matte('#c6b294', { map: stoneTexture('#6c645b', '#b7ac99', 299), roughness: .25, metalness: .18 });
  const ebony = matte('#20272b', { roughness: .39 });
  const brass = matte('#c79a5c', { metalness: .66, roughness: .31 });
  const richBrass = matte('#d9b581', { metalness: .36, roughness: .36 });
  const enamel = matte('#123a47', { roughness: .39 });
  const ivory = matte('#e5d8bc');
  const lamp = lit('#ffe1a5');
  const blueLamp = lit('#87dfed');
  const batch = new Map();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const column = new THREE.CylinderGeometry(.5, .56, 1, 20);
  const knot = new THREE.SphereGeometry(.5, 12, 8);
  const bead = new THREE.TorusGeometry(.5, .04, 10, 32);
  const cable = new THREE.TorusGeometry(.5, .011, 6, 40, Math.PI);
  const tile = new THREE.BoxGeometry(1, .05, 1);
  const actor = new THREE.Object3D();
  function add(material, x, y, z, w, h, d, geometry = box, rx = 0, ry = 0, rz = 0, color) {
    if (!batch.has(geometry)) batch.set(geometry, new Map());
    const materials = batch.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    materials.get(material).push([x, y, z, w, h, d, rx, ry, rz, color]);
  }

  // 石墙、护墙板和反复出现的黄铜线脚。
  // 门洞后留出短门廊，排队者可以从转角进出。
  const doorLeft = DOOR_X - 1.15, doorRight = DOOR_X + 1.15;
  add(plaster, (doorLeft - 12.5) / 2, 5.4, -4.8, doorLeft + 12.5, 10.8, .6);
  add(plaster, (doorRight + 12.5) / 2, 5.4, -4.8, 12.5 - doorRight, 10.8, .6);
  add(plaster, DOOR_X, 7.23, -4.8, 2.3, 7.14, .6);
  add(ebony, 0, 10.3, 7.5, 25, .35, 24);
  for (const sign of [-1, 1]) {
    add(plaster, sign * 12.1, 5.2, 7.1, .55, 10.4, 24);
    add(green, sign * 11.82, 1.4, 7.3, .42, 2.8, 23.8);
    add(brass, sign * 11.55, 2.85, 7.3, .08, .06, 23.8);
    add(limestone, sign * 11.61, 8.8, 7.3, .38, .20, 23.8);
    for (let j = 0; j < 7; j++) {
      const z = -3 + j * 3.1;
      add(limestone, sign * 11.5, 4.4, z, .52, 8.8, .8);
      add(richBrass, sign * 11.19, 4.5, z, .08, 8.1, .075);
      add(green, sign * 11.2, .34, z, 1.1, .68, 1.18);
      add(limestone, sign * 11.14, 8.58, z, .8, .36, 1.02);
      add(brass, sign * 11.28, 3.65, z + 1.5, .24, .76, .48);
      add(lamp, sign * 11.13, 3.65, z + 1.5, .08, .53, .31);
    }
  }
  for (let j = 0; j < 12; j++) {
    const x = -11.55 + j * 2.1;
    if (x > DOOR_X - 2.28 && x < DOOR_X + 1.26) continue;
    add(limestone, x, 4.4, -4.37, .29, 8.8, .34);
    add(green, x + .95, 1.34, -4.34, 1.8, 2.65, .4);
    add(brass, x, 4.3, -4.16, .041, 8, .04);
    add(limestone, x, 8.8, -4.26, .55, .32, .55);
  }
  for (const y of [8.7, 9.0]) {
    add(limestone, 0, y, -4.21, 24.2, .15, .45);
    add(brass, 0, y + .11, -3.98, 24.2, .027, .035);
  }

  // 大理石铺面带斜角拼花。环境反射留在打磨过的石面上。
  add(green, 0, -.1, 7.5, 24, .1, 24);
  for (let x = -6; x <= 6; x++) for (let z = 0; z < 13; z++) {
    const shade = (x + z) % 2 ? '#9a9187' : '#e5d1b3';
    add(floor, x * 1.82, -.037, z * 1.82 - 3.7, 1.81, 1, 1.81, tile, 0, ((x + z) % 4) * Math.PI / 2, 0, shade);
    add(green, x * 1.82 + .91, -.004, z * 1.82 - 2.79, .25, .25, .25, tile, 0, Math.PI / 4);
  }
  for (const x of [-9.8, -8.94, 4.0, 4.83]) {
    add(green, x, -.005, 7.5, .16, .24, 21.8, tile);
    add(richBrass, x - .11, -.006, 7.5, .038, .29, 21.8, tile);
  }

  // 藻井的格梁、铜角花和嵌灯由同材质实例共用一次绘制。
  for (let i = -4; i <= 4; i++) {
    const x = i * 2.63;
    add(limestone, x, 9.85, 7.45, .24, .52, 24);
    add(brass, x, 9.55, 7.45, .34, .055, 24);
    for (let j = 0; j < 10; j++) {
      const z = -4 + j * 2.42;
      add(green, x + 1.31, 10.02, z + 1.22, 2.47, .09, 2.3);
      add(richBrass, x + 1.31, 9.89, z + 1.22, .39, .39, .39, bead, Math.PI / 2);
      add(lamp, x + 1.31, 9.86, z + 1.22, .14, .045, .14, column);
      if (i === 0) {
        add(limestone, 0, 9.84, z, 24.1, .58, .27);
        add(brass, 0, 9.53, z, 24.1, .052, .33);
      }
    }
  }

  // 两层吊灯的灯臂、玻璃垂珠与青铜环。
  for (const [x, z, size] of [[-6.25, -1.1, .92], [2.1, -1.1, .92], [-6.25, 5.5, 1.15], [2.1, 5.5, 1.15], [-6.25, 12, 1], [2.1, 12, 1]]) {
    const y = z < 0 ? 8.44 : 7.4;
    add(brass, x, (9.92 + y) / 2, z, .06, 9.92 - y, .06, column);
    add(richBrass, x, 9.83, z, .63, .16, .63, column);
    add(brass, x, y, z, 2.41 * size, 2.41 * size, .8, bead, Math.PI / 2);
    add(brass, x, y - .54, z, 1.72 * size, 1.72 * size, .63, bead, Math.PI / 2);
    add(richBrass, x, y - .45, z, .28, 1.04, .28, column);
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const cx = x + Math.cos(angle) * 1.11 * size, cz = z + Math.sin(angle) * 1.11 * size;
      add(brass, cx, y + .09, cz, .20, .20, .20, column);
      add(lamp, cx, y + .29, cz, .14, .26, .14, knot);
      add(ivory, cx, y - .25, cz, .105, .34, .105, knot);
      add(ivory, x + Math.cos(angle) * .76 * size, y - .73, z + Math.sin(angle) * .76 * size,
        .095, .34, .095, knot);
    }
    const glow = createGlow('#ffd28a', { size: 4.4, opacity: .21 });
    glow.position.set(x, y, z);
    scene.add(glow);
  }

  // 四个柜台的深绿石托、木饰面、玻璃、阅读灯和手续用具。
  const glass = matte('#b4e4e0', { transparent: true, opacity: .15, roughness: .12, metalness: .20, depthWrite: false });
  for (const x of COUNTERS) {
    add(green, x, .57, -.24, 3.13, 1.14, 1.38);
    add(ebony, x, .57, .49, 2.75, .80, .11);
    add(limestone, x, .57, .56, 2.35, .61, .025);
    add(ebony, x, .62, .635, 2.10, .34, .044);
    add(brass, x, 1.07, .49, 3.2, .055, .1);
    add(limestone, x, 1.20, -.40, 3.22, .22, 1.68);
    for (const side of [-1, 1]) {
      add(brass, x + side * 1.42, 2.14, -.46, .080, 1.72, .085);
      add(ebony, x + side * 1.41, .49, .55, .1, .95, .1);
      add(glass, x + side * .99, 1.88, -.46, .74, 1.17, .038);
    }
    add(glass, x, 2.93, -.46, 2.81, .73, .038);
    add(brass, x, 3.3, -.46, 2.9, .062, .085);
    add(brass, x, .62, .582, 2.19, .39, .09);
    add(brass, x - 1.02, 1.39, -.74, .29, .09, .26, column);
    add(brass, x - 1.02, 1.59, -.74, .045, .35, .045, column);
    add(enamel, x - 1.02, 1.79, -.74, .43, .17, .28, knot);
    add(lamp, x - 1.02, 1.73, -.74, .35, .065, .23, knot);
    add(ebony, x + .93, 1.34, -.44, .48, .07, .38, box, -.1);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      add(ivory, x + .79 + a * .078, 1.39, -.54 + b * .065, .047, .019, .042);
    }
    add(ebony, x + .92, 1.35, -.98, .57, .09, .34);
    add(ivory, x + .92, 1.41, -.98, .47, .028, .27);
    add(ivory, x - .45, 1.327, -.27, .46, .024, .32, box, 0, .15);
    add(brass, x + .48, 1.33, -.55, .19, .06, .21);
    add(ebony, x + .48, 1.42, -.55, .12, .16, .13, column);
  }

  // 侧门的铜框和蓝绿玻璃。
  add(ebony, DOOR_X, 3.83, -3.89, 3.42, .5, .55);
  add(enamel, DOOR_X, 1.81, -6.1, 2.79, 3.62, .16);
  add(floor, DOOR_X, -.05, -4.88, 2.69, .10, 2.85);
  for (const side of [-1, 1]) add(ebony, DOOR_X + side * 1.28, 1.81, -4.92, .14, 3.62, 2.31);
  for (const d of [-1, 1]) {
    add(limestone, DOOR_X + d * 1.64, 1.98, -3.55, .31, 3.96, .6);
    add(brass, DOOR_X + d * 1.36, 1.91, -3.46, .095, 3.8, .12);
    add(blueLamp, DOOR_X + d * 1.19, 1.87, -3.46, .046, 3.4, .08);
  }
  for (let i = -4; i <= 4; i++) add(brass, DOOR_X + i * .26, 2.6, -5.99, .045, 1.45, .054);
  add(richBrass, DOOR_X, 4.06, -3.48, 3.68, .23, .58);
  add(brass, DOOR_X, .11, -3.38, 3.1, .17, .96);
  const doorGlow = createGlow('#41b1d2', { size: 3.5, opacity: .30 });
  doorGlow.position.set(DOOR_X, 1.61, -3.3); scene.add(doorGlow);

  // 排队栏杆和绳索；两侧有长椅及盆栽。
  for (const x of [-8.7, -5.88, -2.52, .83, 4.19]) {
    for (let i = 0; i < 4; i++) {
      const z = 2 + i * 1.65;
      add(brass, x, .075, z, .39, .12, .39, column);
      add(brass, x, .53, z, .074, 1.05, .074, column);
      add(richBrass, x, 1.08, z, .16, .16, .16, knot);
      if (i < 3) add(green, x, .985, z + .825, 1.63, .59, 1, cable, Math.PI, Math.PI / 2);
    }
  }
  const leaves = new THREE.SphereGeometry(.5, 10, 6);
  const rnd = rng(18);
  for (const x of [-9.83, 9.17, -10.3, 10.3]) {
    const z = Math.abs(x) < 10 ? 1.1 : 7.3;
    add(green, x, .44, z, .67, .83, .67, column);
    add(brass, x, .84, z, .74, .12, .74, column);
    for (let i = 0; i < 48; i++) {
      const angle = i * 2.4, spread = .14 + rnd() * .50, y = .98 + rnd() * 1.13;
      add(enamel, x + Math.cos(angle) * spread, y, z + Math.sin(angle) * spread, .23, .59, .10,
        leaves, -.9, angle, .55, i % 3 ? '#679463' : '#b0b86a');
    }
    if (z > 4) {
      add(ebony, x, .45, z + 2.1, .72, .13, 2.22);
      add(green, x + Math.sign(x) * .31, .81, z + 2.1, .15, .53, 2.22);
      for (const d of [-1, 1]) add(brass, x, .24, z + 2.1 + d * .88, .55, .43, .09);
    }
  }

  // 机械挂钟使用常驻外框，指针由场景按页面时钟更新。
  add(brass, DOOR_X, 5.95, -4.08, 1.19, 1.19, 1.19, bead);
  add(ebony, DOOR_X, 5.95, -4.18, 1.2, .24, 1.2, column, Math.PI / 2);

  for (const [geometry, materials] of batch) {
    for (const [material, rows] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
      rows.forEach(([x, y, z, w, h, d, rx, ry, rz, color], i) => {
        actor.position.set(x, y, z); actor.scale.set(w, h, d); actor.rotation.set(rx, ry, rz);
        actor.updateMatrix(); mesh.setMatrixAt(i, actor.matrix);
        if (color) mesh.setColorAt(i, new THREE.Color(color));
      });
      scene.add(mesh);
    }
  }

  const clock = canvasTexture(512, 512);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(.52, 40), new THREE.MeshBasicMaterial({ map: clock.texture, toneMapped: false }));
  dial.position.set(DOOR_X, 5.95, -4.02);
  scene.add(dial);
  function paintClock(now) {
    const date = new Date(now);
    clock.redraw((ctx, w) => {
      ctx.fillStyle = '#18232a'; ctx.fillRect(0, 0, w, w);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '40px Georgia'; ctx.fillStyle = '#eac995';
      for (let i = 1; i <= 12; i++) {
        const a = i * Math.PI / 6;
        ctx.fillText(String(i), 256 + Math.sin(a) * 189, 256 - Math.cos(a) * 189);
      }
      for (const [a, length, thick] of [[date.getHours() / 12 + date.getMinutes() / 720, 104, 13], [date.getMinutes() / 60, 159, 8]]) {
        ctx.beginPath(); ctx.moveTo(256, 256);
        ctx.lineTo(256 + Math.sin(a * Math.PI * 2) * length, 256 - Math.cos(a * Math.PI * 2) * length);
        ctx.strokeStyle = '#eac995'; ctx.lineWidth = thick; ctx.stroke();
      }
    });
  }
  return { paintClock };
}
