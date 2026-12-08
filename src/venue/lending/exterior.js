import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, neon, panel, tex } from '../../world/kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function dial(ctx, x, y, radius) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.strokeStyle = '#ffd297';
  ctx.lineCap = 'round';
  ctx.lineWidth = .07;
  ctx.beginPath();
  ctx.arc(0, 0, 1, Math.PI, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const angle = Math.PI + i * Math.PI / 6;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    ctx.moveTo(.68 * dx, .68 * dy);
    ctx.lineTo(.85 * dx, .85 * dy);
  }
  ctx.moveTo(0, 0);
  ctx.lineTo(.52, -.57);
  ctx.stroke();
  ctx.fillStyle = '#ffe2aa';
  ctx.beginPath();
  ctx.arc(0, 0, .125, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

function marquee() {
  const [art, ctx] = canvas(640, 144);
  const texture = tex(art);
  function paint() {
    ctx.fillStyle = '#172528';
    ctx.fillRect(0, 0, 640, 144);
    ctx.strokeStyle = '#ae8c56';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 624, 128);
    ctx.fillStyle = '#ffe4a8';
    ctx.font = '740 86px system-ui, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('cityPlace_lending'), 270, 74, 466);
    dial(ctx, 550, 97, 43);
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return panel(texture, 15.4, 3.05, 1.22);
}

function emblem() {
  const [art, ctx] = canvas(192, 192);
  ctx.fillStyle = '#233638';
  ctx.beginPath();
  ctx.arc(96, 96, 92, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#d6a967';
  ctx.lineWidth = 5;
  ctx.stroke();
  dial(ctx, 96, 114, 65);
  return panel(tex(art), 3.68, 3.68, 1.55);
}

export function buildLending(quality) {
  const low = quality === 'low';
  const stone = new THREE.MeshStandardMaterial({
    color: '#b5b7b9', roughness: .76, emissive: '#8b94a5', emissiveIntensity: .52,
  });
  const ivory = new THREE.MeshStandardMaterial({
    color: '#e5decf', roughness: .64, emissive: '#aea99c', emissiveIntensity: .60,
  });
  const plinth = low ? stone : new THREE.MeshStandardMaterial({
    color: '#737c89', roughness: .74, emissive: '#626b7c', emissiveIntensity: .50,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: '#455d5c', roughness: .56, emissive: '#3c5759', emissiveIntensity: .49,
  });
  const glass = neon('#e9b47f', .82);
  const gold = neon('#ffc981', 1.22);
  const group = new THREE.Group();
  // 城市构建器用 bake 和 mergeGeometries 合并各材质的静态构件。
  const block = (...args) => group.add(box(...args));
  block(53, .48, 37, plinth);
  block(50.8, .58, 31.8, ivory, 0, .48, -2.45);
  block(49.4, .80, 30.6, plinth, 0, 1.06, -2.70);
  block(47, 15.65, 28, stone, 0, 1.86, -3.2);
  block(49, .68, 30, ivory, 0, 17.1, -3.2);
  block(50.5, .68, 31.7, ivory, 0, 17.89, -3.2);
  block(47.8, .56, 29, plinth, 0, 18.57, -3.2);
  for (const side of [-1, 1]) {
    block(50.1, .13, .19, gold, 0, 17.77, -3.2 + side * 15.4);
    block(.19, .13, 30.8, gold, side * 25, 17.77, -3.2);
  }

  // 深门廊前的四级踏步逐级退让，踏步与柱脚共用石材收边。
  for (let i = 0; i < 4; i++) {
    const depth = 6.8 - i * 1.10;
    block(29 - i * .45, .48, depth, i % 2 ? stone : ivory, 0, i * .48, 16.7 + depth / 2);
  }
  block(27.8, 1.92, 9, plinth, 0, 0, 13.7);
  block(27.4, .14, 9.1, ivory, 0, 1.92, 13.7);

  const segments = low ? 6 : 14;
  for (const x of [-11.4, -7.2, -3.0, 3.0, 7.2, 11.4]) {
    block(2.35, .48, 2.35, ivory, x, 2.06, 17.15);
    group.add(cyl(.79, 1.01, .34, ivory, x, 2.54, 17.15, segments),
      cyl(.66, .86, 9.1, ivory, x, 2.88, 17.15, segments),
      cyl(.90, .66, .47, ivory, x, 11.98, 17.15, segments));
    block(1.97, .37, 1.95, ivory, x, 12.45, 17.15);
  }
  block(27, .44, 8.6, ivory, 0, 12.82, 15);
  block(26.5, 3.15, 8.15, stone, 0, 13.26, 15);
  block(28.2, .69, 9.03, ivory, 0, 16.41, 15);
  block(28.45, .17, .20, gold, 0, 16.94, 19.5);

  // 三棱柱构成实心山墙，斜檐沿两个坡面投出阴影。
  const pediment = cyl(1, 1, 1, stone, 0, 0, 19.18, 3);
  pediment.geometry.rotateX(-Math.PI / 2);
  pediment.position.y = 19.08;
  pediment.scale.set(15.82, 3.96, .86);
  group.add(pediment);
  for (const side of [-1, 1]) {
    const rake = box(15.15, .62, 1.57, ivory, side * 6.87, 19.77, 19.22);
    rake.rotation.z = -side * Math.atan2(5.94, 13.7);
    group.add(rake);
  }
  const badge = emblem();
  badge.position.set(0, 19.62, 19.66);
  group.add(badge);
  block(16, 3.25, .31, bronze, 0, 13.25, 19.13);
  const title = marquee();
  title.position.set(0, 14.875, 19.31);
  group.add(title);
  if (!low) for (const x of [-12, -10, -8, 8, 10, 12]) {
    block(.65, .37, .35, ivory, x, 15.96, 19.12);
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

  const domeZ = -3.9;
  const domeSegments = low ? 10 : 32;
  group.add(cyl(7.3, 7.5, .49, ivory, 0, 19.13, domeZ, domeSegments),
    cyl(6.8, 6.9, 1.30, stone, 0, 19.62, domeZ, domeSegments),
    cyl(7, 7, .17, gold, 0, 20.92, domeZ, domeSegments));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, domeSegments, low ? 3 : 10, 0, Math.PI * 2, 0, Math.PI / 2), bronze);
  dome.position.set(0, 21.09, domeZ);
  dome.scale.set(6.9, 4.28, 6.9);
  group.add(dome, cyl(.50, .75, .24, ivory, 0, 25.35, domeZ, segments),
    cyl(.22, .37, .49, gold, 0, 25.59, domeZ, segments));
  return { group, anchor: V(0, 27.5, 4), hub: V(0, 6, 17) };
}
