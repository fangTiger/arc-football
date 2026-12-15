import { Group } from 'three';
import { parts } from './room-parts.js';

// 纸圈上剪出三角尖，纸冠在猫头和家庭相框共用同一造型。
export function paperCrown(parent, x, y, z) {
  const crown = new Group(), batch = parts(crown), put = batch.local();
  parent.add(crown);
  crown.position.set(x, y, z);
  put('cylinder', 0xffffff, 0, 0, 0, .177, .048, .177);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    put('cone', 0xffffff, .078 * Math.sin(a), .048, .078 * Math.cos(a), .069, .066, .022, 0, 0, a);
  }
  batch.bake();
  crown.visible = false;
  return crown;
}

function cardboardBox(root, body) {
  const box = new Group(), batch = parts(box), put = batch.local();
  root.add(box);
  box.position.copy(body.position);
  box.rotation.y = body.rotation.y;
  box.name = 'tabby-box';
  box.visible = false;
  put('box', 0x8f5434, 0, .015, 0, .728, .03, .51);
  for (const side of [-1, 1]) {
    put('box', 0xc58950, .36*side, .095, 0, .016, .19, .51);
    put('box', 0xdeaa69, .413*side, .164, 0, .136, .013, .51, -.43*side);
    put('box', 0xab673f, 0, .071, .255*side, .73, .142, .013);
    put('box', 0xcf8d51, 0, .112, .316*side, .73, .013, .135, 0, .44*side);
  }
  put('box', 0xffdda2, -.14, .066, .263, .18, .075, .005, .077);
  batch.bake();
  return box;
}

export function createCat(root) {
  const body = new Group(), head = new Group(), paw = new Group();
  body.name = 'sleeping-tabby';
  head.name = 'tabby-head';
  paw.name = 'tabby-paw';
  body.position.set(.29, .031, -.96);
  body.rotation.y = -.22;
  body.add(head, paw);
  root.add(body);
  head.position.set(.155, .13, .094);
  head.rotation.z = -.14;
  const fur = 0xd58747, cream = 0xffe7bb, stripe = 0x91472b;
  const torso = parts(body), face = parts(head), arm = parts(paw);
  const b = torso.local(), f = face.local(), a = arm.local();
  b('ball', fur, -.063, .125, -.012, .54, .285, .394);
  b('ball', cream, .075, .072, .102, .24, .13, .155);
  for (let i = 0; i < 4; i++) {
    b('ball', stripe, -.226 + i * .078, .22 - (i - 2) ** 2 * .012, -.015, .035, .087, .214, -.22);
  }
  // 尾巴沿身体外侧盘绕，尾尖垫在脸下。
  for (let i = 0; i < 13; i++) {
    const t = -.65 + .205 * i;
    b('ball', i === 12 ? cream : i % 3 ? fur : stripe, -.06 - .26 * Math.cos(t),
      .058, .187 * Math.sin(t), .117, .091, .113);
  }
  f('ball', fur, 0, 0, 0, .235, .212, .208);
  for (const s of [-1, 1]) {
    f('cone', stripe, s * .074, .091, -.012, .105, .12, .075, -s * .33);
    f('cone', 0xecaa88, s * .074, .086, .009, .061, .09, .036, -s * .33);
    f('ball', cream, s * .028, -.036, .081, .082, .071, .049);
    f('box', 0x342021, s * .046, .003, .093, .045, .008, .007, s * .19);
    f('leaf', stripe, s * .036, .061, .072, .022, .072, .026, -s * .35);
    for (const side of [-1, 1]) f('box', cream, s * .074, -.04, .108, .087, .002, .002, s * side * .13);
  }
  f('leaf', 0x753431, 0, -.023, .111, .032, .021, .017);
  a('ball', fur, .061, 0, 0, .178, .076, .076);
  a('ball', cream, .137, .001, .001, .083, .08, .084);
  torso.bake();
  face.bake();
  arm.bake();
  const box = cardboardBox(root, body), hat = paperCrown(head, 0, .117, 0);
  hat.name = 'tabby-crown';
  hat.rotation.z = -.12;
  let swipe = 1, wake = 1, flight = 4, shake = 1;
  function morning(active) {
    box.visible = active;
    if (!active) { hat.visible = false; flight = 4; shake = 1; }
  }
  function crown(color) {
    hat.visible = box.visible && !!color;
    if (!hat.visible) shake = 1;
    else {
      hat.children[0].material.color.set(color);
      shake = 0;
    }
  }
  function update(dt, now) {
    swipe = Math.min(1, swipe + dt / .78);
    wake = Math.min(1, wake + dt / .94);
    const reach = Math.sin(Math.PI * swipe), lift = Math.sin(Math.PI * wake);
    // 在猫躲起来时选了纸冠，等它回到纸箱才开始甩头。
    const homeTime = Math.max(0, dt - (4 - flight));
    flight = Math.min(4, flight + dt);
    shake = Math.min(1, shake + homeTime / .8);
    // 起跳、沿茶几后侧跑进沙发下、匍匐等候、折返。
    const t = Math.min(1, Math.max(0, (flight - .12) / .75), (4 - flight) / .85);
    const run = t * t * (3 - 2 * t);
    const jump = flight < .4 ? Math.sin(Math.PI * flight / .4) : 0;
    body.position.copy(box.position);
    body.position.x -= 3.22 * run;
    body.position.z += 1.16 * run * run * run;
    body.position.y += jump * .34 + (box.visible ? .044 * (1 - run) : 0);
    body.rotation.y = box.rotation.y + (flight < 2 ? -1.22 : 1.24) * Math.min(1, t * 8);
    body.scale.y = (1 + Math.sin(now * .0027) * .019) * (1 - .69 * run);
    paw.position.set(.161 + .077 * reach, .046 + .123 * reach, .102);
    paw.rotation.z = reach * 1.08;
    head.position.y = .13 + lift * .06;
    head.rotation.x = .17 - .49 * lift;
    head.rotation.y = .38 + lift * .43 + Math.sin(shake * 4 * Math.PI) * (1 - shake) * .49;
  }
  update(0, 0);
  return { update, morning, crown, startle() { flight = 0; }, paw() { swipe = wake = 0; }, nod() { wake = 0; } };
}
