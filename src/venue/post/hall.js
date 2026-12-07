import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { lang, t } from '../../world/i18n-city.js';
import { canvasTexture } from '../scene-kit.js';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { postIntentCards } from './hud.js';

import { MAILBAGS as CURRENCIES } from './rules.js';

export { CURRENCIES };
export const DOOR = [-6.55, 0, -7.1];
export const SLOTS = [-4.6, 2.095, -4.29];
export const PRESS = [-1.55, 1.24, 2.27];
export const DELIVERY_SLOT = [SLOTS[0] - 1.35, SLOTS[1], SLOTS[2]];
export const BAG_Z = -2.04;
export const BAG_LIP = 2.38;
export const bagX = index => -.27 + (index - (CURRENCIES.length - 1) / 2) * 1.48;

const plane = new THREE.PlaneGeometry();
const metal = () => surface('#414c4a', { metalness: .42, roughness: .32 });
const brass = () => surface('#c59e5d', { metalness: .35, roughness: .36 });
const artSurface = map => new THREE.MeshBasicMaterial({ map, toneMapped: false });
const paperInk = '#47382c';
const font = 'Georgia, "Songti SC", serif';
const box = (root, mat, x, y, z, w, h, d) => mesh(root, cube, mat, x, y, z, w, h, d);

function artwork(root, x, y, z, w, h, px = 768) {
  const art = canvasTexture(px, Math.round(px * h / w));
  art.texture.anisotropy = 8;
  const face = mesh(root, plane, artSurface(art.texture), x, y, z, w, h);
  return { face, paint: art.redraw };
}

function woodGrain() {
  const map = canvasTexture(512, 256, (ctx, w, h) => {
    const random = rng(79);
    ctx.fillStyle = '#9a674a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 540; i++) {
      const y = random() * h, phase = random() * 6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y + Math.sin(x * .024 + phase) * (1 + i % 5));
      ctx.strokeStyle = i % 3 ? '#39251b28' : '#ffcf9334';
      ctx.lineWidth = .4 + random() * 2.3;
      ctx.stroke();
    }
    for (const y of [1, 65, 128, 192]) {
      ctx.fillStyle = '#3726169a'; ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = '#ddb38c7e'; ctx.fillRect(0, y + 2, w, 1);
    }
  }).texture;
  map.anisotropy = 8;
  return surface('#ceaa88', { map, roughness: .46 });
}

function tiledFloor() {
  const { texture } = canvasTexture(512, 512, (ctx, w, h) => {
    const random = rng(81);
    ctx.fillStyle = '#484945'; ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
      const x = col * 256, y = row * 256, pale = row === col;
      ctx.fillStyle = pale ? '#c1aa8f' : '#687872';
      ctx.fillRect(x + 2, y + 2, 252, 252);
      ctx.strokeStyle = pale ? '#e6c8a5' : '#939c88'; ctx.strokeRect(x + 5, y + 5, 246, 246);
      ctx.strokeStyle = pale ? '#75645955' : '#ded0b45a'; ctx.strokeRect(x + 17, y + 17, 222, 222);
      ctx.fillStyle = pale ? '#87765d' : '#a5ac99';
      for (const [dx, dy] of [[28, 28], [228, 28], [28, 228], [228, 228]]) {
        ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 9); ctx.lineTo(x + dx + 9, y + dy);
        ctx.lineTo(x + dx, y + dy + 9); ctx.lineTo(x + dx - 9, y + dy); ctx.fill();
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = i % 2 ? '#fff2' : '#2222';
        ctx.fillRect(x + 6 + random() * 244, y + 6 + random() * 244, 2.5, 1);
      }
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(9, 10);
  texture.anisotropy = 8;
  return surface('#c2b7a4', { map: texture, roughness: .63 });
}

function nightStreet(ctx, w, h) {
  const random = rng(731);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#15253a');
  sky.addColorStop(1, '#52787e');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d2dfd5'; ctx.beginPath(); ctx.arc(w * .72, h * .23, h * .085, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = '#d3e4dc70'; ctx.fillRect(random() * w, random() * h * .56, 1.5, 1.5);
  }
  for (let layer = 0; layer < 2; layer++) {
    const ground = h * (.84 + layer * .116);
    for (let x = -20; x < w; ) {
      const width = 29 + random() * 68, top = ground - h * (.16 + random() * .44);
      ctx.fillStyle = layer ? '#172b39' : '#294354';
      ctx.fillRect(x, top, width, ground - top);
      ctx.fillRect(x + 3, top - 5, width - 6, 7);
      for (let wx = x + 8; wx < x + width - 9; wx += 12) for (let wy = top + 11; wy < ground - 8; wy += 12) {
        ctx.fillStyle = random() > .57 ? (layer ? '#d3a56a' : '#769ba1') : '#23323b';
        ctx.fillRect(wx, wy, 5, 6);
      }
      x += width + 4;
    }
  }
  ctx.fillStyle = '#253c49'; ctx.fillRect(0, h * .956, w, h);
  for (let x = 33; x < w; x += 90) {
    ctx.fillStyle = '#0e232d'; ctx.fillRect(x, h * .81, 2, h * .18);
    ctx.fillStyle = '#ffdb9c'; ctx.fillRect(x - 4, h * .81, 10, 3);
  }
}

function buildClock(scene, frame, faceMaterial) {
  const x = -.34, y = 5.11, z = -5.48;
  const disc = new THREE.CylinderGeometry(.5, .5, 1, 48).rotateX(Math.PI / 2);
  mesh(scene, disc, frame, x, y, z, 1.04, 1.04, .14);
  mesh(scene, disc, faceMaterial, x, y, z + .067, .974, .974, .044);
  const clock = artwork(scene, x, y, z + .095, .932, .932, 384);
  clock.face.material.transparent = true;
  let shown;
  return now => {
    const minute = Math.floor(now / 60_000);
    if (shown === minute) return;
    shown = minute;
    clock.paint((ctx, w) => {
      const time = new Date(now), center = w / 2;
      ctx.clearRect(0, 0, w, w);
      ctx.translate(center, center);
      ctx.fillStyle = '#e6d5ae'; ctx.beginPath(); ctx.arc(0, 0, 191, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8d744f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 174, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = paperInk; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 31px ' + font;
      for (let hour = 1; hour <= 12; hour++) {
        const angle = hour * Math.PI / 6;
        ctx.fillText(hour, 147 * Math.sin(angle), -147 * Math.cos(angle));
      }
      for (const [angle, length, weight] of [[(time.getHours() + time.getMinutes() / 60) * Math.PI / 6, 87, 12],
        [time.getMinutes() * Math.PI / 30, 124, 7]]) {
        ctx.lineWidth = weight; ctx.strokeStyle = paperInk; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(angle) * length, -Math.cos(angle) * length); ctx.stroke();
      }
    });
  };
}

function bulletin(scene, wood, green) {
  const x = 3.12, y = 3.64, z = -4.73;
  box(scene, wood, x, y, z, 4.17, 2.72, .15);
  box(scene, green, x, y, z + .09, 4.01, 2.57, .08);
  const board = artwork(scene, x, y, z + .144, 3.88, 2.45);
  let sample, hovered = false;
  function paint() {
    board.paint((ctx, w, h) => {
      ctx.fillStyle = hovered ? '#725b43' : '#4b3e33'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = hovered ? '#ffe29b' : '#b89868';
      ctx.lineWidth = hovered ? 9 : 4;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#efdbb4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 47px ' + font;
      ctx.fillText(t('postCounter'), w / 2, 50, w - 55);
      ctx.font = '600 27px system-ui, sans-serif';
      ctx.fillText(t('postBoardClick'), w / 2, 96, w - 55);
      for (const [i, [label, count]] of postIntentCards(sample).entries()) {
        const left = 33 + i % 3 * 239, top = 128 + Math.floor(i / 3) * 163;
        ctx.save(); ctx.translate(left + 111, top + 72); ctx.rotate((i % 3 - 1) * .042);
        ctx.fillStyle = '#26201880'; ctx.fillRect(-109, -67, 222, 142);
        ctx.fillStyle = ['#e6d4ac', '#d4dfce', '#e6c3a7'][i % 3]; ctx.fillRect(-111, -72, 222, 142);
        ctx.fillStyle = '#773f33'; ctx.beginPath(); ctx.arc(0, -58, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a795966'; ctx.strokeRect(-101, -48, 202, 108);
        ctx.fillStyle = paperInk; ctx.font = 'bold 38px system-ui, sans-serif';
        ctx.fillText(label, 0, -19, 191);
        ctx.font = 'bold 53px ' + font;
        ctx.fillText(count, 0, 23, 181);
        ctx.restore();
      }
    });
  }
  return {
    face: board.face,
    get hovered() { return hovered; },
    hover(value) {
      if (hovered === value) return;
      hovered = value;
      paint();
    },
    paint(next) { sample = next; paint(); },
  };
}

function postSlots(scene, wood, frame, gold, green) {
  const [x, , front] = SLOTS;
  box(scene, wood, x, 1.51, front - .32, 3.55, 2.46, .55);
  const open = batch(scene, cube, frame, 24);
  const dividers = batch(scene, cube, wood, 12);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
    instance(open, row * 6 + col, x + (col - 2.5) * .54, .85 + row * .415, front, .455, .31, .08);
  }
  for (let i = 0; i < 5; i++) instance(dividers, i, x, .645 + i * .415, front + .06, 3.38, .055, .2);
  for (let i = 0; i < 7; i++) instance(dividers, i + 5, x + (i - 3) * .54, 1.48, front + .06, .055, 1.70, .2);
  const mailSign = artwork(scene, x, 2.49, front + .23, 3.40, .38);
  const newSign = artwork(scene, x, 3.98, front + .23, 3.40, .66);
  const slotLight = mesh(scene, cube, new THREE.MeshBasicMaterial({ color: '#ffd57d' }),
    DELIVERY_SLOT[0], DELIVERY_SLOT[1], front + .047, .443, .30, .01);
  slotLight.visible = false;
  box(scene, green, x, 3.14, front - .12, 3.55, .48, .29);
  function paintSign(art, label, caption) {
    art.paint((ctx, w, h) => {
      ctx.fillStyle = '#233c34'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c19762'; ctx.lineWidth = 4; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#fff0cb'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = (lang() === 'en' ? '700 54px ' : '750 66px ') + font;
      ctx.fillText(label, w / 2, h * (caption ? .36 : .53), w - 38);
      if (caption) {
        ctx.fillStyle = '#e0c9a3'; ctx.font = '500 32px ' + font;
        ctx.fillText(caption, w / 2, h * .77, w - 38);
      }
    });
  }
  const newBoxes = batch(scene, cube, gold, 8);
  const labels = artwork(scene, x, 3.14, front + .225, 3.34, .37);
  labels.face.material.transparent = true;
  let count = -1, brightlyLit;
  return {
    localize() {
      paintSign(mailSign, t('postSlots'));
      paintSign(newSign, t('postAccounts'), '新开户 / New accounts');
    },
    slotLight,
    paint(total, flash) {
      if (count === total && brightlyLit === flash) return;
      count = total; brightlyLit = flash;
      const displayed = Math.min(total, 8);
      newBoxes.count = 0;
      for (let i = 0; i < displayed; i++) {
        instance(newBoxes, i, x - 1.46 + i * .416, 3.14, front + .08, .367, .365, .28,
          flash && i === displayed - 1 ? '#ffecac' : '#a39b82');
      }
      labels.paint((ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 44px monospace';
        for (let i = 0; i < displayed; i++) {
          const cx = (i + .5) * w / 8;
          ctx.fillStyle = flash && i === displayed - 1 ? '#fff0ae' : '#242824';
          ctx.fillRect(cx - 33, 23, 66, 17);
          ctx.fillStyle = flash && i === displayed - 1 ? '#fff5bf' : '#1c211c';
          ctx.fillText(String(total - displayed + i + 1).padStart(2, '0'), cx, 63, 78);
        }
      });
    },
  };
}

function racks(scene, frame, gold, wood, { detail = 128, otherLabel = () => t('postOther') } = {}) {
  const sacks = new THREE.Group();
  scene.add(sacks);
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 20);
  const folds = Math.min(96, detail);
  const profile = Array.from({ length: folds + 1 }, (_, i) => {
    const p = i / folds;
    // 布料从圆底鼓起，临近袋口收窄并向内折一圈。
    const r = p < .92 ? .16 + .44 * Math.sin((p / .92) ** .59 * 2.44) : .448 - (p - .92) * .7;
    return new THREE.Vector2(r, p * 1.47);
  });
  const sackGeo = new THREE.LatheGeometry(profile, detail);
  const vertices = sackGeo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const theta = Math.atan2(z, x);
    const pleat = Math.sin(theta * 11 + y * 4.4) * .039 + Math.sin(theta * 19 - y * 4) * .024;
    const wave = 1 + pleat * (.7 + y / 1.7) + Math.cos(theta * 3 + y * 3) * .052;
    vertices.setXYZ(i, x * wave, y, z * wave * .83);
  }
  sackGeo.computeVertexNormals();
  const rimGeo = new THREE.TorusGeometry(.443, .049, Math.min(22, detail / 2), Math.min(96, detail * 2)).rotateX(Math.PI / 2).scale(1, 1, .83);
  const cloth = canvasTexture(128, 128, (ctx, w, h) => {
    const random = rng(94);
    ctx.fillStyle = '#ddd1b3'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = '#59523b45'; ctx.fillRect(i, 0, 1, h);
      ctx.fillStyle = '#fff5'; ctx.fillRect(0, i + 1, w, 1);
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = '#4b412633'; ctx.fillRect(random() * w, random() * h, 2, 1);
    }
  }).texture;
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping;
  cloth.repeat.set(12, 7);
  cloth.anisotropy = 8;
  box(sacks, frame, -.27, BAG_LIP + .17, BAG_Z - .43, 7.55, .083, .09);
  box(sacks, frame, -.27, .36, BAG_Z, 7.55, .085, .12);
  for (let i = 0; i <= CURRENCIES.length; i++) {
    const x = bagX(i) - .74;
    box(sacks, frame, x, 1.28, BAG_Z - .42, .09, 2.52, .10);
    box(sacks, frame, x, .075, BAG_Z - .11, .15, .14, 1.12);
    mesh(sacks, cylinder, gold, x, BAG_LIP + .22, BAG_Z - .42, .13, .15, .13);
  }
  return CURRENCIES.map((currency, i) => {
    const root = new THREE.Group();
    root.position.set(bagX(i), BAG_LIP - 1.38, BAG_Z);
    sacks.add(root);
    const fabric = surface(['#bd8b62', '#799b8d', '#a78d6f', '#9d775a', '#9a8ca0'][i], { map: cloth, bumpMap: cloth, bumpScale: .032, side: THREE.DoubleSide });
    const sack = mesh(root, sackGeo, fabric, 0, 0, 0, 1.08, 1, 1.13);
    mesh(root, rimGeo, fabric, 0, 1.38, 0, 1.14, 1, 1.18);
    mesh(root, cylinder, surface('#25201a'), 0, 1.305, 0, .91, .035, .74);
    for (const side of [-1, 1]) box(root, wood, side * .43, 1.30, -.19, .13, .41, .075);
    box(root, wood, 0, 1.48, .545, 1.15, .34, .10);
    const label = sign(root, 1.09, .29, 0, 1.48, .602, { fill: '#253b33', ink: '#fff0cb', size: 162 });
    const light = new THREE.Color('#ffe09a');
    return {
      swell(size, pulse) {
        sack.scale.set(1.08 * size, 1 + pulse * .23, 1.13 * size);
      },
      light(pulse) { label.face.material.color.setScalar(1).lerp(light, pulse * .26).multiplyScalar(1 + pulse * .8); },
      localize: () => label.paint(currency === 'other' ? otherLabel() : currency),
    };
  });
}

function stampPress(scene, iron, gold, warm) {
  const [x, y, z] = PRESS;
  const rounded = new THREE.CylinderGeometry(.5, .5, 1, 28);
  box(scene, iron, x + .63, y + .047, z - .16, 1.03, .10, .81);
  box(scene, iron, x + .87, y + .51, z - .34, .27, 1.02, .28);
  box(scene, iron, x + .475, y + 1.04, z - .34, 1.06, .25, .31);
  box(scene, iron, x + .035, y + 1.04, z - .16, .29, .25, .59);
  const ram = new THREE.Group();
  ram.position.set(x, y, z);
  scene.add(ram);
  mesh(ram, rounded, gold, 0, .68, .015, .13, .68, .13);
  mesh(ram, rounded, warm, 0, .37, .015, .40, .10, .40);
  mesh(ram, rounded, iron, 0, .31, .015, .365, .065, .365);
  return ram;
}

function sortingDesk(scene, wood, green, dark, gold, deskX, deskZ) {
  box(scene, wood, deskX, .58, deskZ, 4.37, 1.15, 1.70);
  box(scene, wood, deskX, 1.18, deskZ, 4.62, .12, 1.96);
  box(scene, dark, deskX, .14, deskZ, 4.48, .17, 1.79);
  box(scene, gold, deskX, 1.095, deskZ, 4.43, .038, 1.81);
  for (const x of [-1.43, -.01, 1.41]) box(scene, green, deskX + x, .61, deskZ + .876, 1.22, .68, .073);
  for (const x of [-2.09, -.73, .71, 2.12]) box(scene, wood, deskX + x, .61, deskZ + .917, .105, .9, .12);
  return sign(scene, 1.20, .31, deskX, .63, deskZ + .933, { fill: '#243830', size: 122 });
}

export function buildSortingStation(scene, { detail, otherLabel, deskLabel }) {
  const wood = woodGrain(), gold = brass(), frame = metal();
  const green = surface('#385349'), dark = surface('#26382f');
  const desk = new THREE.Group();
  desk.position.x = -.27;
  desk.scale.x = 2.03;
  scene.add(desk);
  sortingDesk(desk, wood, green, dark, gold, 0, .72).paint(deskLabel);
  const bags = racks(scene, frame, gold, wood, { detail, otherLabel });
  bags.forEach(bag => bag.localize());
  return { bags, gold, frame };
}

export function buildHall(scene) {
  const green = surface('#426259'), plaster = surface('#a49678'), dark = surface('#26382f');
  const iron = metal(), gold = brass(), wood = woodGrain(), lamp = lit('#ffdda5');
  const floor = mesh(scene, plane, tiledFloor(), 0, 0, 1.7, 21, 24);
  floor.rotation.x = -Math.PI / 2;
  const wallZ = -6.26;
  box(scene, plaster, 1.7, 3, wallZ, 14.55, 6, .37);
  box(scene, plaster, -8.24, 3, wallZ, 1.63, 6, .37);
  box(scene, plaster, DOOR[0], 4.6, wallZ, 1.98, 2.8, .37);
  box(scene, dark, DOOR[0], 1.58, -7.67, 2.24, 3.25, .24);
  box(scene, plaster, -9.1, 3, 1.15, .4, 6, 15);
  box(scene, plaster, 9.1, 3, 1.15, .4, 6, 15);
  box(scene, green, 0, 6.02, 4.6, 18.5, .24, 22);
  for (const x of [-1, 1]) {
    box(scene, green, x * 8.86, .79, 1.14, .16, 1.57, 15.1);
    box(scene, wood, x * 8.78, .12, 1.14, .16, .21, 15.1);
    box(scene, gold, x * 8.79, 1.58, 1.14, .15, .08, 15.1);
  }
  for (const [x, width] of [[1.69, 14.45], [-8.24, 1.63]]) {
    box(scene, green, x, .83, -6.01, width, 1.66, .17);
    box(scene, wood, x, .13, -5.88, width, .24, .19);
    box(scene, gold, x, 1.66, -5.88, width, .075, .18);
  }
  for (const x of [-7.53, -5.56]) box(scene, wood, x, 1.64, -5.96, .16, 3.28, .44);
  box(scene, wood, DOOR[0], 3.29, -5.96, 2.17, .17, .44);
  box(scene, lamp, DOOR[0], 3.44, -6.11, .76, .072, .13);

  const night = artwork(scene, .36, 3.70, -5.96, 8.80, 2.62, 1024);
  night.paint(nightStreet);
  for (const x of [-4.05, -2.56, -1.10, .37, 1.83, 3.29, 4.76]) {
    box(scene, wood, x, 3.70, -5.79, .105, 2.72, .29);
  }
  for (const y of [2.37, 3.16, 5.06]) box(scene, wood, .36, y, -5.77, 9.05, y === 3.16 ? .067 : .14, .35);
  const header = sign(scene, 4.30, .88, -.34, 4.04, -5.56, { fill: '#223a33', size: 94 });
  header.paint('邮局', 'POST OFFICE');
  const paintClock = buildClock(scene, wood, gold);

  const beams = batch(scene, cube, green, 18);
  const trims = batch(scene, cube, wood, 18);
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 2.66 + .92, z = -5.8 + i * 1.85;
    instance(beams, i, x, 5.85, 4.6, .11, .15, 22);
    instance(beams, i + 7, 0, 5.77, z, 18.2, .35, .16);
    instance(trims, i, x, 5.76, 4.6, .13, .035, 22);
    instance(trims, i + 7, 0, 5.60, z, 18.2, .065, .27);
  }
  for (let i = 0; i < 4; i++) {
    instance(beams, 14 + i, 0, 5.77, 7.15 + i * 1.85, 18.2, .35, .16);
    instance(trims, 14 + i, 0, 5.60, 7.15 + i * 1.85, 18.2, .065, .27);
  }
  const wainscot = batch(scene, cube, dark, 18);
  for (let i = 0; i < 9; i++) {
    instance(wainscot, i, 8.76, .78, -5.36 + i * 1.62, .045, 1.08, 1.39);
    instance(wainscot, i + 9, -8.76, .78, -5.36 + i * 1.62, .045, 1.08, 1.39);
  }
  const rod = new THREE.CylinderGeometry(.5, .5, 1, 18);
  const shade = new THREE.CylinderGeometry(.19, .46, .31, 44, 4, true);
  const diffuser = new THREE.SphereGeometry(.5, 36, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  for (const x of [-4.05, -1.38, 1.36, 5.68]) {
    mesh(scene, rod, gold, x, 5.54, -2.8, .29, .075, .29);
    mesh(scene, rod, iron, x, 5.27, -2.8, .038, .56, .038);
    mesh(scene, shade, gold, x, 4.92, -2.8);
    mesh(scene, diffuser, lamp, x, 4.77, -2.8, .85, .20, .85);
  }
  for (const x of [-5.16, 5.1]) {
    box(scene, wood, x, 4.32, -5.97, .40, .86, .14);
    mesh(scene, rod, gold, x, 4.13, -5.73, .28, .19, .28);
    mesh(scene, rod, lamp, x, 4.39, -5.72, .24, .41, .24);
    mesh(scene, rod, gold, x, 4.63, -5.72, .35, .09, .35);
  }
  const poster = artwork(scene, -6.66, 4.58, -5.55, .93, 1.12, 360);
  box(scene, wood, -6.66, 4.58, -5.67, 1.02, 1.23, .21);
  poster.paint((ctx, w, h) => {
    ctx.fillStyle = '#dbba8d'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#385651'; ctx.lineWidth = 6; ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.fillStyle = '#385651'; ctx.textAlign = 'center'; ctx.font = 'bold 53px ' + font;
    ctx.fillText('AIR MAIL', w / 2, 96);
    ctx.beginPath(); ctx.arc(w / 2, h / 2 + 6, 96, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#efddb7'; ctx.beginPath();
    ctx.moveTo(109, 267); ctx.lineTo(251, 164); ctx.lineTo(220, 286); ctx.lineTo(188, 242); ctx.lineTo(156, 263);
    ctx.closePath(); ctx.fill();
    ctx.font = 'bold 28px ' + font; ctx.fillStyle = '#385651'; ctx.fillText('航空邮递', w / 2, h - 65);
  });

  const deskX = -1.63, deskZ = 2.08;
  const desk = sortingDesk(scene, wood, green, dark, gold, deskX, deskZ);
  box(scene, dark, PRESS[0] - .22, 1.245, PRESS[2] + .045, 1.91, .02, 1.13);
  for (const x of [-3.47, -.24]) {
    box(scene, gold, x, 1.275, 1.71, .94, .06, .55);
    for (const side of [-1, 1]) box(scene, wood, x + side * .46, 1.33, 1.71, .047, .16, .57);
  }
  for (const [x, z, w] of [[-3.57, -.21, 1.78], [2.36, .89, 1.65]]) {
    box(scene, green, x, .71, z, w, 1.36, .65);
    box(scene, wood, x, 1.42, z, w + .14, .12, .81);
    box(scene, gold, x, .96, z + .34, w, .047, .055);
  }
  // 分拣员身前有两组投信格，桌上带有下一批等待处理的封套。
  const cubbies = batch(scene, cube, dark, 6);
  const papers = batch(scene, cube, surface('#dcc5a0'), 15);
  for (let i = 0; i < 6; i++) {
    const x = -3.81 + i * .382;
    box(scene, wood, x, 1.59, 1.22, .37, .45, .33);
    instance(cubbies, i, x, 1.62, 1.053, .30, .27, .025);
    instance(papers, i, x + .023, 1.53, 1.03, .228, .031, .19, '#fff0cb', (i - 3) * .06);
  }
  for (let i = 0; i < 9; i++) {
    instance(papers, i + 6, i < 6 ? -3.44 : -.20, 1.309 + (i % 3) * .017,
      1.58 + Math.floor(i / 3) * .17, .54, .013, .30, '#f4d5a4', (i % 3 - 1) * .13);
  }
  const board = bulletin(scene, wood, green);
  const slots = postSlots(scene, wood, dark, gold, green);
  const bags = racks(scene, iron, gold, wood);
  const ram = stampPress(scene, iron, gold, green);
  const shadeMap = canvasTexture(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, '#121615bb'); gradient.addColorStop(.62, '#12161574'); gradient.addColorStop(1, '#12161500');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
  }).texture;
  const contact = new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false });
  for (const [x, z, w, d] of [[deskX, deskZ, 6.8, 3.45], [-.27, BAG_Z, 7.6, 2.85], [2.36, .89, 3.1, 1.78]]) {
    mesh(scene, plane, contact, x, .013, z, w, d).rotation.x = -Math.PI / 2;
  }
  return {
    board, slots, bags, ram, paintClock,
    localize(sample) {
      slots.localize();
      bags.forEach(bag => bag.localize());
      desk.paint(t('postSorting'));
      board.paint(sample);
    },
  };
}
