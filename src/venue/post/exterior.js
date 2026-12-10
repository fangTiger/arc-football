import * as THREE from 'three';
import { box, cyl, glowTex, lightPool, neon, panel, prism, signTex } from '../../world/kit.js';
import { archFace, entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function windowSurround() {
  const segments = 12, depth = .58;
  function profile(half, ground, spring, crown) {
    const points = [[-half, ground], [half, ground]];
    for (let i = 0; i <= segments; i++) {
      const angle = i * Math.PI / segments;
      points.push([half * Math.cos(angle), spring + (crown - spring) * Math.sin(angle)]);
    }
    return points;
  }
  const outer = profile(3.82, -.24, 6.61, 10.17);
  const inner = profile(3.34, 0, 6.48, 9.61);
  const vertices = [];
  function quad(a, b, c, d) {
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const a = [...outer[i], depth], b = [...outer[j], depth];
    const c = [...inner[j], depth], d = [...inner[i], depth];
    const backA = [...outer[i], 0], backB = [...outer[j], 0];
    const backC = [...inner[j], 0], backD = [...inner[i], 0];
    quad(a, b, c, d);
    quad(backD, backC, backB, backA);
    quad(backA, backB, b, a);
    quad(backC, backD, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function postalWindows(group, stone, trim, brass, glass) {
  // 石拱的内圈留空，让分格与暖玻璃真实退到石框之后。
  const surround = windowSurround();
  const front = new THREE.Group();
  front.position.z = 10;
  const walls = [front];
  for (const side of [-1, 1]) {
    const wall = new THREE.Group();
    wall.position.set(side * 23, 0, -4);
    wall.rotation.y = side * Math.PI / 2;
    walls.push(wall);
  }
  for (const wall of walls) {
    const bays = wall === front ? [-18, -9.5, 9.5, 18] : [-8.6, 0, 8.6];
    for (const x of bays) {
      for (const y of [5.6, 17]) {
        const frame = new THREE.Mesh(surround, trim);
        frame.position.set(x, y, .25);
        wall.add(frame, archFace(x, y, .06, 6.84, 9.75, 6.48, stone, .25),
          archFace(x, y + .36, .30, 5.78, 8.74, 5.92, glass, .10),
          box(7.14, .36, .97, trim, x, y - .35, .49),
          box(6.4, .09, .10, brass, x, y - .14, .99),
          box(.23, 8.69, .26, stone, x, y + .38, .46),
          box(5.88, .22, .26, stone, x, y + 6.23, .46));
        for (const dx of [-1.45, 1.45]) {
          wall.add(box(.15, 5.96, .18, trim, x + dx, y + .36, .45));
        }
      }
    }
    group.add(wall);
  }
}

function envelopeLantern(group, brass, gold) {
  // 折角信封与 V 形封口用实体构成，远景仍能看到完整剪影。
  const profile = [[-3.35, .32], [-3.03, 0], [3.03, 0], [3.35, .32],
    [3.35, 3.08], [3.03, 3.4], [-3.03, 3.4], [-3.35, 3.08]];
  const shape = prism(profile, .54);
  const base = 41, z = -1.2;
  const outline = new THREE.Mesh(shape, gold);
  outline.position.set(0, base, z);
  group.add(outline);
  const quiet = new THREE.Color('#cc874c').multiplyScalar(.83);
  const bright = new THREE.Color('#ffdba0').multiplyScalar(1.19);
  const material = new THREE.MeshBasicMaterial({ color: quiet.clone().lerp(bright, .48) });
  const badge = new THREE.Mesh(shape.clone().translate(0, -1.7, -.27).scale(.91, .83, 1.37), material);
  badge.name = '信封徽灯';
  badge.position.set(0, base + 1.7, z + .27);
  badge.raycast = () => {};
  const detail = new THREE.Group();
  detail.userData.dynamic = true;
  detail.add(badge);
  const seal = neon('#6d452a', .8);
  for (const side of [-1, 1]) {
    const face = z + .27 + side * .39;
    for (const sign of [-1, 1]) {
      const fold = box(3.36, .15, .08, seal, sign * 1.38, base + 1.94, face);
      fold.rotation.z = sign * .47;
      detail.add(fold);
    }
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 3.4), new THREE.MeshBasicMaterial({
      map: glowTex(), color: '#ffd59b', transparent: true, opacity: .15,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.position.set(0, base + 1.7, face + side * .055);
    halo.rotation.y = side < 0 ? Math.PI : 0;
    halo.raycast = () => {};
    detail.add(halo);
  }
  group.add(detail, box(6.95, .17, 1.46, brass, 0, 40.68, z));
  return {
    detail,
    update(time, reduced) {
      material.color.lerpColors(quiet, bright, reduced ? .48 : .48 + .39 * Math.sin(time * .73));
    },
  };
}

export function buildPost(quality) {
  const group = new THREE.Group();
  const stone = facadeMaterial('#494144', '#51413c', .52);
  const trim = facadeMaterial('#63544b', '#63493c', .48);
  const roof = facadeMaterial('#34323b', '#46363a', .48);
  const inset = facadeMaterial('#2e262b', '#47332e', .46);
  const brass = neon('#c99761', .70), gold = neon('#ffcd8c', 1.10);
  const glass = neon('#eab67d', .44), warm = neon('#ffcd94', .67);
  group.add(box(50, .32, 36, roof, 0, 0, -1),
    box(47.8, 5.05, 29.3, trim, 0, .32, -4),
    box(46, 23.83, 28, stone, 0, 5.37, -4));
  for (const y of [1.75, 3.32]) {
    group.add(box(48.12, .12, 29.55, inset, 0, y, -4));
    for (let x = -22 + (y > 2 ? 2.75 : 0); x < 23; x += 5.5) {
      group.add(box(.13, 1.42, .08, inset, x, y - 1.42, 10.69));
    }
  }
  for (const y of [5.22, 16.12, 27.64, 29.2]) {
    group.add(box(47.4, .39, 29.4, trim, 0, y, -4));
  }
  for (const s of [-1, 1]) {
    group.add(box(48.7, .18, .26, gold, 0, 29.49, -4 + s * 14.9),
      box(.25, .18, 30.05, brass, s * 24.42, 29.49, -4),
      box(.69, 22.46, .69, trim, s * 22.76, 5.37, 10.49),
      box(.12, 22.02, .11, brass, s * 22.76, 5.55, 10.89));
  }
  postalWindows(group, inset, trim, brass, glass);

  // 门楼两侧厚石垛前伸，门玻璃留在门洞后方。
  for (const x of [-5.58, 5.58]) {
    group.add(box(3.2, 13.6, 5, trim, x, .32, 11.34),
      box(2.49, 12.2, .72, stone, x, 1.68, 14.05),
      box(1.56, .46, 1.56, trim, x, 1.68, 15.94),
      cyl(.36, .45, 5.25, inset, x, 2.14, 15.94, 8),
      cyl(.39, .39, .85, warm, x, 7.39, 15.94, 8),
      cyl(.56, .46, .19, gold, x, 8.24, 15.94, 8));
  }
  entranceSteps(group, trim, brass, 15.9, 21.2, 11.35);
  group.add(archFace(0, 1.68, 10.38, 8.52, 11.3, 7.8, inset, .53),
    archFace(0, 1.8, 10.9, 7.64, 10.45, 7.1, trim, .2),
    archFace(0, 1.9, 11.13, 6.86, 9.87, 6.85, warm, .12),
    box(.28, 9.9, .27, inset, 0, 1.86, 11.38),
    box(6.92, .27, .21, inset, 0, 8.78, 11.38),
    box(14.36, 5.6, 5.05, stone, 0, 13.88, 11.32),
    box(14.9, .31, 5.55, brass, 0, 19.48, 11.35));
  const sign = panel(signTex([
    { text: '邮局', color: '#f9dfa3', font: '760 90px system-ui,"PingFang SC",sans-serif', y: 78 },
    { text: 'POST OFFICE', color: '#f9dfa3', font: '700 50px system-ui,sans-serif', y: 163 },
  ], { w: 750, h: 220, bg: '#272022', border: '#b48b56', glow: 0 }), 12.4, 3.85, 1.05);
  sign.position.set(0, 16.62, 13.91);
  group.add(sign);
  const copper = facadeMaterial('#89574f', '#6a3935', .58);
  for (const x of [-10.2, 10.2]) {
    group.add(cyl(.8, .92, .23, inset, x, .32, 15.9, 8),
      cyl(.69, .74, 2.4, copper, x, .55, 15.9, 8),
      cyl(.29, .79, .38, copper, x, 2.95, 15.9, 8),
      box(.86, .17, .18, inset, x, 2.55, 16.53),
      box(.93, .065, .19, brass, x, 2.72, 16.55));
  }

  // 长坡屋面沿街布置采光老虎窗，中央塔亭跨在屋脊上。
  const gable = new THREE.Mesh(prism([[-15, 0], [15, 0], [0, 5.4]], 48.7), roof);
  gable.rotation.y = Math.PI / 2;
  gable.position.set(-24.35, 29.63, -4);
  group.add(gable, box(48.5, .18, .26, brass, 0, 35.02, -4));
  for (const x of [-18, -9.6, 9.6, 18]) {
    const hood = new THREE.Mesh(prism([[-2.5, 0], [2.5, 0], [0, 1.45]], 5.5), roof);
    hood.position.set(x, 33.92, 2.3);
    group.add(box(4.4, 3.34, 5.2, trim, x, 30.59, 5.02), hood,
      archFace(x, 31.08, 7.69, 3.38, 2.65, 1.93, inset),
      archFace(x, 31.23, 7.85, 2.84, 2.38, 1.7, warm, .1),
      box(.16, 2.42, .17, inset, x, 31.23, 8.0),
      box(4.46, .12, .2, brass, x, 33.89, 7.83));
  }
  const towerZ = -3.6;
  const towerCopper = neon('#b28a5a', .50);
  const dimPane = neon('#bd885b', .23), centerPane = neon('#d6a06f', .30);
  group.add(box(11, .62, 8.9, trim, 0, 33.75, towerZ),
    box(10.2, 5.63, 8, inset, 0, 34.37, towerZ),
    box(11.05, .54, 8.9, towerCopper, 0, 40, towerZ),
    box(10.38, .14, 8.24, roof, 0, 40.54, towerZ));
  // 四面的光板退在竖梃后方，深色墙面露出窗间和上下沿。
  for (let side = 0; side < 4; side++) {
    const face = new THREE.Group();
    face.name = '塔亭分格';
    face.rotation.y = side * Math.PI / 2;
    face.position.z = towerZ;
    const front = side % 2 === 0;
    const bay = (front ? 9 : 7) / 3;
    const depth = front ? 4 : 5.1;
    for (let col = 0; col < 4; col++) {
      face.add(box(.16, 5.04, .24, brass, (col - 1.5) * bay, 34.75, depth + .14));
    }
    for (let col = -1; col <= 1; col++) {
      const pane = box(bay - .45, 4.3, .10, col === 0 ? centerPane : dimPane, col * bay, 35.05, depth + .06);
      pane.name = '塔亭光板';
      face.add(pane);
    }
    face.add(box(front ? 11.05 : 8.9, .09, .11, gold, 0, 40.31, front ? 4.47 : 5.54));
    group.add(face);
  }
  const badge = envelopeLantern(group, brass, gold);
  const pool = lightPool('#ffd0a1', 11.5, .94);
  pool.position.set(0, 1.70, 14.2);
  pool.raycast = () => {};
  group.add(pool);
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -6, y: .66, z: 20.5, yaw: .74, stride: .24, coat: '#655366', skin: '#b8856d' },
    { x: 4.8, y: 1.34, z: 18.48, yaw: -.39, stride: .17, coat: '#57696c', skin: '#c69176' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 22, 0), hub: new THREE.Vector3(0, 5, 13), frontage: 15.9,
    update(time, { reduced } = {}) {
      if (!badge.detail.parent.visible) return;
      badge.update(time, reduced);
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
