import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, lightPool, neon, panel, signTex, tex, torus } from '../../world/kit.js';
import { archFace, entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function artwork(group, copper, stone, lamp, front) {
  const [atlas, ink] = canvas(256, 128);
  const texture = tex(atlas);
  const works = new THREE.Group();
  works.name = '画作轮播';
  works.userData.dynamic = true;
  // 动态画组随近景隐藏，铜框和灯具仍随立面合批。
  const detail = new THREE.Group();
  detail.add(works);
  group.add(detail);
  for (const [i, x] of [-16.1, -8.8, 8.8, 16.1].entries()) {
    const [art, ctx] = canvas(64, 80);
    ctx.fillStyle = ['#292e56', '#4f263a', '#21463e', '#302c4d'][i];
    ctx.fillRect(0, 0, 64, 80);
    ctx.fillStyle = ['#e8ad67', '#e68679', '#90c8a9', '#a79ad9'][i];
    ctx.beginPath();
    ctx.moveTo(0, 48 - i * 8);
    ctx.lineTo(64, 16 + i * 10);
    ctx.lineTo(64, 47 + i * 8);
    ctx.lineTo(0, 70 - i * 4);
    ctx.fill();
    ctx.strokeStyle = '#f5dec4';
    ctx.beginPath();
    ctx.arc(20 + i * 8, 30 + i * 7, 13 + i * 2, 0, Math.PI * 2);
    ctx.stroke();
    // 图集上下的留边使用画作边缘像素，斜视取样时仍能保持画框齐整。
    ink.drawImage(art, 0, 0, 64, 1, i * 64, 0, 64, 24);
    ink.drawImage(art, i * 64, 24);
    ink.drawImage(art, 0, 79, 64, 1, i * 64, 104, 64, 24);
    group.add(box(7.14, 10.67, .73, copper, x, 3.1, front + .19),
      box(6.69, 10.18, .22, stone, x, 3.35, front + .62),
      box(2.8, .28, .95, copper, x, 13.97, front + .75),
      box(2.5, .13, .29, lamp, x, 13.89, front + 1.12));
    const surface = new THREE.PlaneGeometry(6.47, 9.9);
    const uv = surface.attributes.uv;
    for (let v = 0; v < uv.count; v++) {
      uv.setXY(v, (i * 64 + .5 + 63 * uv.getX(v)) / 256, (24.5 + 79 * uv.getY(v)) / 128);
    }
    const image = new THREE.Mesh(surface, new THREE.MeshBasicMaterial({ map: texture }));
    image.position.set(x, 8.44, front + .75);
    image.material.color.setScalar(i === 0 ? 1.08 : .78);
    image.raycast = () => {};
    works.add(image);

    // 暖色光池贴在画面表面，淡入画框与画作上沿。
    const wash = lightPool('#ffc389', 3.36, .44);
    wash.rotation.x = 0;
    wash.scale.y = .73;
    wash.position.set(x, 11.99, front + .77);
    delete wash.userData.groundGlow;
    wash.raycast = () => {};
    detail.add(wash);
  }
  return { detail, works };
}

export function buildGallery(quality) {
  const group = new THREE.Group();
  const stone = facadeMaterial('#48434e', '#554350', .57);
  const trim = facadeMaterial('#5c524d', '#59453d', .57);
  const copper = facadeMaterial('#a27a54', '#865d39', .60);
  const brass = neon('#c99c64', .74), gold = neon('#ffcb8c', 1.06);
  const door = neon('#ffd29b', .72);
  // 原点横穿车道，实体向正面退开，保持锚点和场所组坐标。
  const back = 10.1, front = 22.21, middle = (back + front) / 2;
  group.add(box(39.5, .48, 15.95, trim, 0, 0, 18.2),
    box(39, 21.75, front - back, stone, 0, .32, middle),
    box(40, .68, 16.22, trim, 0, 21.74, 18.4),
    box(40.4, .53, 16.6, copper, 0, 22.42, 18.4),
    box(40.55, .19, .22, gold, 0, 22.63, 26.79),
    box(39.6, .23, .31, brass, 0, 19.65, front + .13),
    box(14.4, 4.11, .55, copper, 0, 14.37, front + .12),
    archFace(0, 1.68, front + .03, 12.1, 11.8, 8.2, copper, .31),
    archFace(0, 1.68, front + .35, 11, 11.3, 7.94, trim, .17),
    archFace(0, 1.68, front + .53, 10, 10.6, 7.51, door, .14),
    box(.22, 10.42, .18, copper, 0, 1.68, front + .71));
  entranceSteps(group, trim, brass, 40, 31, 21.7);
  for (const x of [-18.9, -12.9, -6.4, 6.4, 12.9, 18.9]) {
    group.add(box(1.65, .58, 1.65, trim, x, 1.68, 25.2),
      cyl(.55, .66, 19.02, copper, x, 2.26, 25.2, 12),
      box(.17, 17.8, .11, brass, x, 3.34, 25.77),
      cyl(.55, .62, .22, brass, x, 3.05, 25.2, 12),
      box(1.52, .54, 1.52, copper, x, 21.25, 25.2));
  }

  // 低亮度玻璃面板让室内雕塑透出；金线压在深色竖梃和两重压顶外缘。
  const metal = facadeMaterial('#373433', '#3f3530', .62);
  const glass = [.29, .40, .48].map(strength => neon('#f4b574', strength,
    { transparent: true, opacity: .43, depthWrite: false }));
  const pane = new THREE.PlaneGeometry(2.04, 7.92);
  function glazing(x, z, angle, strength) {
    const panel = new THREE.Mesh(pane, glass[strength]);
    panel.position.set(x, 28.02, z);
    panel.rotation.y = angle;
    panel.raycast = () => {};
    group.add(panel);
  }
  group.add(box(28.8, .69, 11.7, trim, 0, 22.95, 17.9),
    box(29.55, .56, 12.15, copper, 0, 32.24, 17.9),
    box(29.7, .18, 12.27, gold, 0, 32.8, 17.9),
    box(27.9, .57, 10.8, copper, 0, 32.98, 17.9),
    box(26.75, .16, 9.65, trim, 0, 33.55, 17.9));
  for (const side of [-1, 1]) {
    const z = 17.9 + side * 5.47;
    group.add(box(28.1, .19, .24, brass, 0, 24.08, z),
      box(.21, .19, 11.05, brass, side * 13.95, 24.08, 17.9));
    for (let bay = -6; bay <= 6; bay++) {
      const x = bay * 2.3;
      group.add(box(.33, 8.67, .31, metal, x, 23.62, z),
        box(.09, 8.06, .08, brass, x, 24.14, z + side * .17));
      if (bay < 6) glazing(x + 1.15, z, side > 0 ? 0 : Math.PI, Math.abs(bay + .5) < 2 ? 2 : bay % 2 === 0 ? 1 : 0);
    }
    for (let bay = -2; bay <= 2; bay++) {
      const dz = bay * 2.18;
      group.add(box(.31, 8.67, .33, metal, side * 13.8, 23.62, 17.9 + dz - 1.09),
        box(.08, 8.06, .09, brass, side * 13.97, 24.14, 17.9 + dz - 1.09));
      glazing(side * 13.8, 17.9 + dz, side * Math.PI / 2, 1 + (bay === 0 ? 1 : 0));
    }
  }
  const sculpture = new THREE.Mesh(torus(2.83, .38, 8, 32), neon('#ffca8c', 1.42));
  sculpture.name = '灯笼厅交环雕塑';
  sculpture.position.set(0, 28.16, 18.75);
  sculpture.rotation.set(.28, .39, -.31);
  const crossing = new THREE.Mesh(torus(2.3, .24, 8, 28), gold);
  crossing.position.copy(sculpture.position);
  crossing.rotation.set(1.01, -.51, .21);
  group.add(sculpture, crossing, box(6.25, .56, 3.4, metal, 0, 23.64, 18.75));
  const sign = panel(signTex([{ text: () => t('cityPlace_gallery'), color: '#ffe2b3' }],
    { w: 512, h: 142, font: '700 88px system-ui,sans-serif', bg: '#302426', border: '#af8054', glow: 0 }),
  13.84, 3.79, 1.08);
  sign.position.set(0, 16.42, front + .44);
  const entry = lightPool('#ffc58e', 6.1, 1);
  entry.position.set(0, 1.695, 24.13);
  entry.raycast = () => {};
  group.add(sign, entry);
  const { detail, works } = artwork(group, copper, trim, gold, front);
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -3.7, y: 1, z: 29.3, yaw: .7, stride: .3, coat: '#6e525b', skin: '#c29175' },
    { x: 8.3, y: 1, z: 29, yaw: -.6, stride: .25, coat: '#5e7373', skin: '#a97d6b' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 24, 3), hub: new THREE.Vector3(0, 7, 17),
    update(time, { reduced } = {}) {
      if (!detail.parent.visible) return;
      // 每幅画在各自的六秒内淡入淡出，亮度峰值之间没有重叠。
      const phase = reduced ? .5 : (time / 6 + .5) % works.children.length;
      const active = Math.floor(phase);
      const highlight = .30 * Math.sin((phase - active) * Math.PI) ** 2;
      works.children.forEach((art, i) => art.material.color.setScalar(.78 + (i === active ? highlight : 0)));
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
