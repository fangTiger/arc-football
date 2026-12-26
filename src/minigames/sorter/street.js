import * as T from 'three';
import { rng } from '../../render/textures.js';
import { batch, cube, instance, mesh } from '../../venue/market-scene.js';
import { canvasTexture } from '../../venue/scene-kit.js';
import { BAG_COLORS } from '../../venue/post/station.js';
import { BLOCKS, MAILBOXES, STREET_AXES, WORLD } from './world.js';

// 保留原邮袋的筒身颜色，五种亮色用于封口、灯牌与投递圈。
export const INKS = Object.fromEntries(MAILBOXES.map(({ bag }, i) =>
  [bag, ['#ff9b5b', '#59edc0', '#e9ce70', '#fb8598', '#beadff'][i]]));

const sight = new T.Ray(), footprint = new T.Box3();
export function blockHidesTrain(box, player, towardCamera) {
  // 用朝向镜头的视线近似检测遮挡，给车身和信封留出横向余量。
  sight.direction.copy(towardCamera);
  function pad(radius) {
    footprint.copy(box);
    footprint.min.x -= radius; footprint.max.x += radius;
    footprint.min.z -= radius; footprint.max.z += radius;
  }
  pad(player.vehicle < 2 ? 1.55 : 2.6);
  sight.origin.set(player.x, .25, player.z);
  if (sight.intersectsBox(footprint)) return true;
  pad(.8);
  for (const p of player.tail) {
    sight.origin.set(p.x, .32, p.z);
    if (sight.intersectsBox(footprint)) return true;
  }
  return false;
}

function roadMap(low) {
  const { width, depth } = WORLD;
  const scale = low ? 12 : 24;
  return canvasTexture(width * scale, depth * scale, (g, w, h) => {
    const random = rng(731);
    g.fillStyle = '#22303e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 40; i++) {
      g.fillStyle = i % 2 ? '#e4ebf80c' : '#03102238';
      g.fillRect(random() * w, random() * h, random() * 3 + 1, 1);
    }
    g.translate(w / 2, h / 2);
    g.scale(scale, scale);
    const { x: xs, z: zs } = STREET_AXES;
    const rect = (x, z, length, thick, color) => { g.fillStyle = color; g.fillRect(x, z, length, thick); };
    for (const x of xs) {
      for (let z = -23; z < 24; z += 3) {
        if (zs.some(y => Math.abs(y - z) < 4)) continue;
        rect(x - .04, z, .09, 1.28, '#9b9e96');
      }
    }
    for (const z of zs) {
      for (let x = -35; x < 35; x += 3) {
        if (xs.some(y => Math.abs(y - x) < 4)) continue;
        rect(x, z, 1.28, .09, '#a5a299');
      }
      for (const x of xs) {
        for (let k = -3; k <= 3; k++) {
          rect(x + k * .56 - .16, z - 3.75, .31, 1.04, '#859393');
          rect(x + 3.2, z + k * .56, 1.05, .31, '#849195');
        }
      }
    }
    // 店前装卸区、井盖和路灯反光烘进沥青，不额外占绘制批次。
    for (const b of BLOCKS) {
      g.strokeStyle = '#b5a26a'; g.lineWidth = .09;
      g.strokeRect(b.minX - .24, b.minZ - .24, b.maxX - b.minX + .48, b.maxZ - b.minZ + .48);
      const x = b.maxX + 1.1, z = b.maxZ + .94;
      const pool = g.createRadialGradient(x, z, 0, x, z, 5.5);
      pool.addColorStop(0, '#ebb17545'); pool.addColorStop(1, '#ebb17500');
      g.fillStyle = pool; g.fillRect(x - 5.5, z - 5.5, 11, 11);
    }
    for (let i = 0; i < 28; i++) {
      const x = random() * (width - 2) - width / 2 + 1, z = random() * (depth - 2) - depth / 2 + 1;
      g.beginPath(); g.arc(x, z, .31, 0, Math.PI * 2);
      g.fillStyle = '#17232c'; g.fill(); g.lineWidth = .045; g.strokeStyle = '#607176'; g.stroke();
      for (let j = -1; j <= 1; j++) rect(x - .18, z + j * .10, .36, .03, '#617175');
    }
    g.strokeStyle = '#c5aa68'; g.lineWidth = .12;
    g.strokeRect(-width / 2 + .25, -depth / 2 + .25, width - .5, depth - .5);
  }).texture;
}

export function buildStreet(scene, low) {
  const existing = new Set(scene.children);
  const map = roadMap(low);
  map.anisotropy = low ? 1 : 4;
  const pavement = new T.MeshLambertMaterial({ map });
  mesh(scene, new T.PlaneGeometry(WORLD.width, WORLD.depth).rotateX(-Math.PI / 2), pavement, 0, -.018, 0);
  const fixedProps = batch(scene, cube, new T.MeshLambertMaterial(), 4500);
  const fixedWindows = batch(scene, cube, new T.MeshBasicMaterial(), 1800);
  let props = fixedProps, windows = fixedWindows;
  const blocks = [], towardCamera = new T.Vector3();
  function beginBlock(propCount, windowCount) {
    props = batch(scene, cube, new T.MeshLambertMaterial(), propCount);
    windows = batch(scene, cube, new T.MeshBasicMaterial(), windowCount);
  }
  function endBlock() {
    props.computeBoundingBox(); windows.computeBoundingBox();
    const box = props.boundingBox.clone().union(windows.boundingBox);
    blocks.push({ box, surfaces: [props.material, windows.material], faded: false });
    props = fixedProps; windows = fixedWindows;
  }
  const part = (...args) => instance(props, props.count, ...args);
  const lit = (...args) => instance(windows, windows.count, ...args);
  const random = rng(1909);

  function shop(x, z, w, d, h, i, distant = false) {
    const color = ['#385567', '#445265', '#4c4652', '#3f5354'][i % 4];
    const accent = ['#ffab78', '#80d9ce', '#e59ba2', '#d8c395'][i % 4];
    const front = z + d / 2, right = x + w / 2;
    part(x, h / 2 + .18, z, w, h, d, color);
    part(x, h + .20, z, w + .21, .22, d + .21, '#263541');
    part(x, h + .34, z, w - .3, .12, d - .3, '#4f5d68');
    part(x + w * .18, h + .59, z - d * .21, w * .25, .52, d * .22, '#2c3a4a');
    for (let col = 0; col < (low ? 2 : 4); col++) {
      const xx = x - w * .35 + col * w * .7 / (low ? 1 : 3);
      for (let y = 1.1; y < h - .1; y += .95) {
        lit(xx, y, front + .012, w * .12, .42, .035, random() > .27 ? accent : '#31414b');
        lit(right + .012, y, z + (xx - x) * d / w, .035, .43, d * .1, random() > .3 ? accent : '#31414b');
      }
    }
    if (distant) return;
    // 店面雨棚、门楣、玻璃和屋顶通风口从斜上方仍能辨认。
    part(x, 1.65, front + .22, w * .9, .14, .72, color);
    lit(x, 1.69, front + .58, w * .88, .095, .05, accent);
    part(x - w * .23, .78, front + .026, w * .2, 1.15, .06, '#183541');
    part(right + .17, 1.68, z, .56, .14, d * .84, color);
    lit(right + .45, 1.73, z, .04, .09, d * .82, accent);
    if (!low) for (let k = 0; k < 4; k++) {
      part(x + w * (.09 + k * .057), h + .862, z - d * .21, .08, .033, d * .18, '#839098');
    }
  }

  for (const [i, b] of BLOCKS.entries()) {
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ, x = b.minX + w / 2, z = b.minZ + d / 2;
    part(x, .065, z, w, .14, d, '#819095');
    part(x, .145, z, w - .22, .08, d - .22, '#56636a');
    beginBlock(128, 256);
    const nx = i ? 1 : 2, nz = i ? 1 : 3;
    const sw = (w - .85) / nx, sd = (d - .85) / nz;
    for (let j = 0; j < nx; j++) for (let k = 0; k < nz; k++) {
      shop(x + (j + .5 - nx / 2) * sw, z + (k + .5 - nz / 2) * sd, sw - .36, sd - .4,
        1.95 + random() * (i ? 1.05 : 1.65), i + j + k);
    }
    for (const side of [-1, 1]) {
      const lx = x + side * (w - .55) / 2, lz = z + (d - .5) / 2;
      part(lx, 1.53, lz, .10, 2.95, .1, '#293742');
      part(lx + side * .21, 2.97, lz, .56, .1, .22, '#516372');
      lit(lx + side * .32, 2.91, lz, .28, .045, .2, '#ffdfa7');
    }
    endBlock();
  }
  // 场地外沿延续夜街，但把路缘和隔离墩放在精确的可驾驶边界外。
  part(0, -.43, 0, 180, .4, 140, '#15212f');
  for (const side of [-1, 1]) {
    part(side * 36.35, .12, 0, .65, .26, 49, '#65717b');
    part(0, .12, side * 24.35, 72, .26, .65, '#65717b');
    if (side > 0) beginBlock(64, 1024);
    for (let x = -42; x <= 42; x += 6) shop(x, side * 31, 5.3, 6, 3 + random() * 4, Math.abs(x) + (side + 1), true);
    if (side > 0) endBlock();
    for (let z = -20; z <= 22; z += 7) shop(side * 43, z, 6, 5.6, 3 + random() * 3, Math.abs(z), true);
    for (let x = -34; x <= 34; x += 4) {
      part(x, .42, side * 24.33, .22, .62, .23, '#3b4857');
      lit(x, .61, side * 24.33, .23, .09, .24, '#b9a57e');
    }
  }
  // 写实背景换上后，由它提供的楼体接管遮挡淡出
  let solid = null;
  function revealTrain(camera, player) {
    camera.getWorldDirection(towardCamera).negate();
    if (solid) {
      for (const block of solid) {
        block.box ??= new T.Box3(new T.Vector3(block.minX, 0, block.minZ), new T.Vector3(block.maxX, block.top, block.maxZ));
        const faded = blockHidesTrain(block.box, player, towardCamera);
        if (block.faded !== faded) block.mesh.userData.setFade(block.faded = faded);
      }
      return;
    }
    for (const block of blocks) {
      const faded = blockHidesTrain(block.box, player, towardCamera);
      if (block.faded === faded) continue;
      block.faded = faded;
      for (const surface of block.surfaces) {
        surface.transparent = faded;
        surface.opacity = faded ? .12 : 1;
        surface.depthWrite = !faded;
        surface.needsUpdate = true;
      }
    }
  }
  return { pavement, revealTrain, backdrop: scene.children.filter(object => !existing.has(object)), replace(next) { solid = next; } };
}

export function plaque(parent, width, height, label, color) {
  const { texture, redraw } = canvasTexture(384, 96);
  const face = mesh(parent, new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map: texture }), 0, 0, 0);
  function paint(text, ink) {
    redraw((g, w, h) => {
      g.fillStyle = '#14232e'; g.fillRect(0, 0, w, h);
      g.fillStyle = ink; g.fillRect(0, 0, 9, h); g.fillRect(0, h - 5, w, 5);
      g.fillStyle = '#fff5df';
      g.font = 'bold 71px system-ui,"PingFang SC",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * .48, w - 30);
    });
  }
  paint(label, color);
  return { face, paint };
}

export function buildMailboxes(scene, labels, winter) {
  const metal = new T.MeshLambertMaterial({ color: '#293e47' });
  const barrel = new T.CylinderGeometry(.79, .83, 1.6, 16);
  const lid = new T.SphereGeometry(.86, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const hot = new T.Group();
  scene.add(hot);
  const lightMap = canvasTexture(256, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#ffb82ad9'); grad.addColorStop(.36, '#ffd94f80');
    grad.addColorStop(.72, '#ffda4d40'); grad.addColorStop(1, '#ffe25d00');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const edge = g.createLinearGradient(0, h, 0, 0);
    edge.addColorStop(0, '#fff5acff'); edge.addColorStop(.55, '#ffef94bd'); edge.addColorStop(1, '#ffde7200');
    g.fillStyle = edge;
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h);
  }).texture;
  mesh(hot, new T.CylinderGeometry(1.72, 1.08, 7.2, 24, 1, true),
    new T.MeshBasicMaterial({ map: lightMap, transparent: true, depthWrite: false }), 0, 3.6, 0);
  mesh(hot, new T.RingGeometry(4.32, 4.5, 64).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: '#ffd358' }), 0, .077, 0);
  const ticks = batch(hot, cube, new T.MeshBasicMaterial({ color: '#ffe9a0' }), 24);
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    instance(ticks, i, Math.cos(angle) * 4.17, .081, Math.sin(angle) * 4.17, .23, .025, .075, null, -angle);
  }
  const bonus = plaque(hot, 2.6, 1.15, '×2', '#ffce54');
  bonus.face.position.set(0, 3.18, 0); bonus.face.rotation.x = -.64;
  const preview = mesh(scene, new T.RingGeometry(4.18, 4.5, 56).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: '#ffe27a', transparent: true, depthWrite: false }), 0, .05, 0);
  const boxes = MAILBOXES.map(({ x, z, bag, radius }, i) => {
    const ink = INKS[bag], body = new T.MeshLambertMaterial({ color: BAG_COLORS[i] });
    const glow = new T.MeshBasicMaterial({ color: ink });
    const root = new T.Group(); scene.add(root); root.position.set(x, 0, z);
    mesh(root, cube, metal, 0, .16, 0, 1.9, .31, 1.6);
    const standard = [mesh(root, barrel, body, 0, 1.07, 0), mesh(root, lid, body, 0, 1.87, 0, 1, .51, 1)];
    if (winter?.enabled()) {
      const chimney = new T.Group();
      root.add(chimney);
      mesh(chimney, cube, body, 0, 1.05, 0, 1.50, 1.65, 1.44);
      mesh(chimney, cube, metal, 0, 1.92, 0, 1.8, .24, 1.72);
      mesh(chimney, cube, metal, 0, 2.07, 0, 1.10, .085, .90);
      standard.forEach(part => { part.visible = false; });
      winter.onDisable(() => { chimney.removeFromParent(); standard.forEach(part => { part.visible = true; }); });
    }
    mesh(root, cube, metal, 0, 1.56, .68, 1.22, .32, .37);
    mesh(root, cube, glow, 0, 1.75, .83, 1.32, .085, .3);
    const { face } = plaque(root, 1.6, .64, String(i + 1).padStart(2, '0'), ink);
    face.position.set(0, 2.68, 0); face.rotation.x = -.52;
    mesh(scene, new T.RingGeometry(radius - .10, radius, 64).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: ink, transparent: true, opacity: .60, depthWrite: false }), x, .011, z);
    mesh(scene, new T.RingGeometry(1.25, 1.46, 48).rotateX(-Math.PI / 2), glow, x, .016, z);
    return { root, face };
  });
  function update(s, time, pulses, reduced) {
    const active = MAILBOXES[s.hotBox], next = MAILBOXES[s.nextHotBox];
    hot.position.set(active.x, 0, active.z);
    preview.position.set(next.x, .06, next.z);
    preview.visible = s.hotIn <= 5 && s.timeLeft > 5;
    preview.material.opacity = reduced ? .95 : .57 + .42 * Math.cos(time * 9);
    for (const [i, { root, face }] of boxes.entries()) {
      face.visible = i !== s.hotBox;
      const age = time - pulses[i];
      const bump = !reduced && age >= 0 && age < .26 ? Math.exp(-age * 10) : 0;
      root.scale.set(1 + bump * .24, 1 + bump * .16, 1 + bump * .24);
    }
  }
  return { update };
}
