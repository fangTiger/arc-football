import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, neon, panel, tex } from '../../world/kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function scales(ctx, x, y, radius) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.strokeStyle = '#ffd297';
  ctx.lineCap = 'round';
  ctx.lineWidth = .065;
  ctx.beginPath();
  ctx.moveTo(0, -.68); ctx.lineTo(0, .62);
  ctx.moveTo(-.34, .62); ctx.lineTo(.34, .62);
  ctx.moveTo(-.77, -.42); ctx.lineTo(.77, -.42);
  for (const side of [-1, 1]) {
    const hook = side * .56;
    ctx.moveTo(hook - .27, .17); ctx.lineTo(hook, -.42); ctx.lineTo(hook + .27, .17);
    ctx.moveTo(hook - .27, .17);
    ctx.arc(hook, .17, .27, Math.PI, 0, true);
  }
  ctx.stroke();
  ctx.restore();
}

function marquee() {
  const [art, ctx] = canvas(640, 144);
  const texture = tex(art);
  function paint() {
    ctx.fillStyle = '#292122';
    ctx.fillRect(0, 0, 640, 144);
    ctx.strokeStyle = '#ae8c56';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 624, 128);
    ctx.fillStyle = '#ffe4a8';
    ctx.font = '740 86px system-ui, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('cityPlace_lending'), 270, 74, 466);
    scales(ctx, 550, 97, 43);
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return panel(texture, 15.4, 3.05, 1.22);
}

function emblem() {
  const [art, ctx] = canvas(192, 192);
  ctx.fillStyle = '#392b25';
  ctx.beginPath();
  ctx.arc(96, 96, 92, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#d6a967';
  ctx.lineWidth = 5;
  ctx.stroke();
  scales(ctx, 96, 114, 65);
  return panel(tex(art), 3.68, 3.68, 1.55);
}

export function buildLending(quality) {
  const low = quality === 'low';
  const stone = new THREE.MeshStandardMaterial({
    color: '#ad8d6d', roughness: .76, emissive: '#71543b', emissiveIntensity: .52,
  });
  const ivory = new THREE.MeshStandardMaterial({
    color: '#e7caa1', roughness: .64, emissive: '#aa8462', emissiveIntensity: .60,
  });
  const plinth = low ? stone : new THREE.MeshStandardMaterial({
    color: '#655348', roughness: .74, emissive: '#594638', emissiveIntensity: .50,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: '#584235', roughness: .56, emissive: '#402b26', emissiveIntensity: .49,
  });
  const glass = neon('#e9b47f', .82);
  const gold = neon('#ffc981', 1.22);
  const group = new THREE.Group();
  // 城市构建器用 bake 和 mergeGeometries 合并各材质的静态构件。
  const block = (...args) => group.add(box(...args));
  block(53, .48, 37, plinth);
  block(50.8, .58, 31.8, ivory, 0, .48, -2.45);
  block(49.4, .80, 30.6, plinth, 0, 1.06, -2.70);
  block(47, 20.25, 28, stone, 0, 1.86, -3.2);
  block(49, .68, 30, ivory, 0, 21.7, -3.2);
  block(50.5, .68, 31.7, ivory, 0, 22.49, -3.2);
  block(47.8, .56, 29, plinth, 0, 23.17, -3.2);
  for (const side of [-1, 1]) {
    block(50.1, .13, .19, gold, 0, 22.37, -3.2 + side * 15.4);
    block(.19, .13, 30.8, gold, side * 25, 22.37, -3.2);
  }

  // 深门廊前的四级踏步逐级退让，踏步与柱脚共用石材收边。
  for (let i = 0; i < 5; i++) {
    const depth = 8.9 - i * 1.25;
    block(32 - i * .50, .38, depth, i % 2 ? stone : ivory, 0, i * .38, 17.7 + depth / 2);
  }
  block(27.8, 1.92, 9, plinth, 0, 0, 13.7);
  block(27.4, .14, 9.1, ivory, 0, 1.92, 13.7);

  const segments = low ? 6 : 14;
  for (const x of [-11.4, -7.2, -3.0, 3.0, 7.2, 11.4]) {
    block(2.35, .48, 2.35, ivory, x, 2.06, 17.15);
    group.add(cyl(.79, 1.01, .34, ivory, x, 2.54, 17.15, segments),
      cyl(.80, 1.07, 13.7, ivory, x, 2.88, 17.15, segments),
      cyl(1.13, .80, .47, ivory, x, 16.58, 17.15, segments));
    block(1.97, .37, 1.95, ivory, x, 17.05, 17.15);
  }
  block(27, .44, 8.6, ivory, 0, 17.42, 15);
  block(26.5, 3.15, 8.15, stone, 0, 17.86, 15);
  block(28.2, .69, 9.03, ivory, 0, 21.01, 15);
  block(28.45, .17, .20, gold, 0, 21.54, 19.5);

  // 三棱柱构成实心山墙，斜檐沿两个坡面投出阴影。
  const pediment = cyl(1, 1, 1, stone, 0, 0, 19.18, 3);
  pediment.geometry.rotateX(-Math.PI / 2);
  pediment.position.y = 23.68;
  pediment.scale.set(15.82, 3.96, .86);
  group.add(pediment);
  for (const side of [-1, 1]) {
    const rake = box(15.15, .62, 1.57, ivory, side * 6.87, 24.37, 19.22);
    rake.rotation.z = -side * Math.atan2(5.94, 13.7);
    group.add(rake);
  }
  const badge = emblem();
  badge.position.set(0, 24.22, 19.66);
  group.add(badge);
  block(16, 3.25, .31, bronze, 0, 17.85, 19.13);
  const title = marquee();
  title.position.set(0, 19.475, 19.31);
  group.add(title);
  if (!low) for (const x of [-12, -10, -8, 8, 10, 12]) {
    block(.65, .37, .35, ivory, x, 20.56, 19.12);
  }

  // 窗龛和壁柱在三面围合，窗格细节只在高档提交。
  function facade(x, z, yaw, windows, pilasters) {
    const wall = new THREE.Group();
    wall.position.set(x, 0, z);
    wall.rotation.y = yaw;
    group.add(wall);
    const trim = (...args) => wall.add(box(...args));
    for (const center of windows) {
      trim(4.75, 8.45, .42, ivory, center, 3.25, .14);
      trim(4.05, 7.9, .23, bronze, center, 3.52, .32);
      trim(3.42, 7.12, .15, glass, center, 3.89, .47);
      trim(5.0, .36, .76, ivory, center, 3.07, .24);
      trim(4.91, .37, .75, ivory, center, 11.54, .24);
      if (!low) {
        for (const dx of [-.58, .58]) trim(.14, 7.12, .12, bronze, center + dx, 3.89, .57);
        for (const y of [6.20, 8.57]) trim(3.43, .15, .12, bronze, center, y, .57);
        trim(.64, .56, .25, ivory, center, 11.89, .38);
      }
    }
    for (const center of pilasters) {
      trim(1.12, 12.64, .58, ivory, center, 2.07, .18);
      trim(1.60, .53, .85, ivory, center, 2.06, .28);
      trim(1.70, .58, .86, ivory, center, 14.52, .28);
    }
    for (const center of windows) {
      trim(4.05, 3.25, .30, ivory, center, 16.28, .22);
      trim(3.48, 2.65, .20, glass, center, 16.56, .40);
      trim(.15, 3, .23, bronze, center, 16.42, .54);
    }
    trim(yaw ? 27.9 : 47, .26, .35, ivory, 0, 15.38, .14);
  }
  facade(0, 10.8, 0, [-20.15, -14, 14, 20.15], [-23, -17.1, 17.1, 23]);
  for (const side of [-1, 1]) {
    facade(side * 23.5, -3.2, side * Math.PI / 2, [-9.5, -3.15, 3.15, 9.5], [-12.9, -6.3, 0, 6.3, 12.9]);
  }

  block(10.5, 9.7, .75, ivory, 0, 2.06, 11.0);
  block(8.88, 8.66, .62, bronze, 0, 2.06, 11.38);
  block(7.44, 7.65, .20, glass, 0, 2.06, 11.75);
  block(.25, 7.65, .18, bronze, 0, 2.06, 11.89);
  block(7.44, .22, .17, bronze, 0, 7.65, 11.9);
  block(7.44, .19, .20, gold, 0, 9.64, 11.90);
  for (const side of [-1, 1]) {
    block(.18, 1.12, .20, gold, side * .62, 4.67, 11.91);
    const x = side * 6.2;
    block(1.12, 2.5, .36, bronze, x, 5.65, 11.04);
    block(.71, 1.65, .54, gold, x, 6.05, 11.39);
    block(1.07, .24, .74, bronze, x, 7.70, 11.31);
    block(.94, .19, .70, bronze, x, 5.89, 11.31);
  }

  for (const x of [-17.4, 17.4]) {
    group.add(cyl(.48, .68, .66, plinth, x, .66, 23, segments),
      cyl(.16, .27, 4.5, bronze, x, 1.32, 23, segments),
      cyl(.59, .43, .86, gold, x, 5.82, 23, segments),
      cyl(.16, .67, .46, bronze, x, 6.68, 23, segments));
  }

  const domeZ = -3.9, domeSegments = low ? 12 : 40;
  group.add(cyl(9.5, 9.9, .62, ivory, 0, 23.75, domeZ, domeSegments),
    cyl(8.65, 9.3, 2.0, stone, 0, 24.37, domeZ, domeSegments),
    cyl(8.9, 8.9, .17, gold, 0, 26.37, domeZ, domeSegments));
  const copper = new THREE.MeshStandardMaterial({
    color: '#986747', emissive: '#9c623d', emissiveIntensity: .34, metalness: .52, roughness: .43,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, domeSegments, low ? 6 : 14, 0, Math.PI * 2, 0, Math.PI / 2), copper);
  dome.position.set(0, 26.53, domeZ);
  dome.scale.set(8.8, 7.1, 8.8);
  group.add(dome, cyl(1.34, 1.88, .42, ivory, 0, 33.24, domeZ, segments),
    cyl(.98, .98, 1.68, glass, 0, 33.66, domeZ, segments),
    cyl(.17, 1.55, 1.38, copper, 0, 35.34, domeZ, segments),
    cyl(.14, .16, .65, gold, 0, 36.52, domeZ, segments));
  const rib = new THREE.TorusGeometry(1, .019, 6, low ? 8 : 18, Math.PI / 2).scale(8.9, 7.17, 8.9);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const seam = new THREE.Mesh(rib, stone);
    seam.rotation.y = -a;
    seam.position.copy(dome.position);
    const x = Math.cos(a) * 8.86, z = domeZ + Math.sin(a) * 8.86;
    const reveal = box(.76, 1.2, .35, glass, x, 24.85, z);
    reveal.rotation.y = Math.PI / 2 - a;
    group.add(seam, reveal);
  }
  for (const side of [-1, 1]) {
    block(47, .3, .28, bronze, 0, 23.66, -3.2 + side * 14.2);
    block(.28, .3, 28.4, bronze, side * 23.5, 23.66, -3.2);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    group.add(cyl(.12, .15, 1.78, bronze, Math.sin(a) * 1.13, 33.6, domeZ + Math.cos(a) * 1.13, 6));
  }
  return { group, anchor: V(0, 39.2, 4), hub: V(0, 6, 17), frontage: 27 };
}
