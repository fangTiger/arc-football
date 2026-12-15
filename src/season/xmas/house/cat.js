import { Group } from 'three';
import { parts } from './room-parts.js';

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
  let swipe = 1, wake = 1;
  function update(dt, now) {
    swipe = Math.min(1, swipe + dt / .78);
    wake = Math.min(1, wake + dt / .94);
    const reach = Math.sin(Math.PI * swipe), lift = Math.sin(Math.PI * wake);
    body.scale.y = 1 + Math.sin(now * .0027) * .019;
    paw.position.set(.161 + .077 * reach, .046 + .123 * reach, .102);
    paw.rotation.z = reach * 1.08;
    head.position.y = .13 + lift * .06;
    head.rotation.x = .17 - .49 * lift;
    head.rotation.y = .38 + lift * .43;
  }
  update(0, 0);
  return { update, paw() { swipe = wake = 0; }, nod() { wake = 0; } };
}
