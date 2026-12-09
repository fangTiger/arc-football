import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { canvasTexture } from '../scene-kit.js';
import { batch, cube, instance, surface } from '../market-scene.js';

export const AC_UNITS = [[-1, -16], [-1, -7.5], [-1, 4.8], [1, -19], [1, -9], [1, 2.5]];

const Y = new THREE.Vector3(0, 1, 0);

function masonry(scene, random) {
  // 两端收窄的倒角外露在灰缝中，砖块背面藏在墙体内。
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const rings = [[.47, .124, -.043], [.486, .14, -.026], [.486, .14, .026], [.47, .124, .043]];
  const positions = rings.flatMap(([w, h, z]) => corners.flatMap(([x, y]) => [x * w, y * h, z]));
  const indices = [0, 2, 1, 0, 3, 2, 12, 13, 14, 12, 14, 15];
  for (let ring = 0; ring < 3; ring++) for (let side = 0; side < 4; side++) {
    const a = ring * 4 + side, b = ring * 4 + (side + 1) % 4;
    indices.push(a, b, b + 4, a, b + 4, a + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
    rings.flatMap(() => corners.flatMap(([x, y]) => [(x + 1) / 2, (y + 1) / 2])), 2));
  const facets = geometry.toNonIndexed();
  facets.computeVertexNormals();
  const { texture: grain } = canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = '#777';
    g.fillRect(0, 0, w, h);
    const speckle = rng(332);
    for (let i = 0; i < 1050; i++) {
      g.fillStyle = i % 3 ? '#0003' : '#fff4';
      g.fillRect(speckle() * w, speckle() * h, 1 + speckle() * 5, .7 + speckle() * 2);
    }
  });
  const brick = new THREE.InstancedMesh(facets,
    new THREE.MeshStandardMaterial({ roughness: .92, bumpMap: grain, bumpScale: .016 }), 2 * 36 * 40);
  const pose = new THREE.Object3D();
  const tone = new THREE.Color();
  let index = 0;
  for (const side of [-1, 1]) {
    pose.rotation.y = -side * Math.PI / 2;
    for (let row = 0; row < 36; row++) for (let col = 0; col < 40; col++) {
      const height = row * .30 + .15;
      pose.position.set(side * (3.97 + random() * .026), height, -28.7 + col + row % 2 * .5);
      pose.updateMatrix();
      brick.setMatrixAt(index, pose.matrix);
      const light = .19 + random() * .054 + (row > 12 ? .041 : 0);
      tone.setHSL(side < 0 ? .045 : .985, .19 + random() * .15, light, THREE.SRGBColorSpace);
      brick.setColorAt(index++, tone);
    }
  }
  scene.add(brick);
}

export function buildStreetDetails(scene) {
  const random = rng(684);
  masonry(scene, random);

  // 同种几何共享一个批次，位置、颜色和尺度由实例提供。
  const geometry = {
    box: new THREE.BoxGeometry(),
    tube: new THREE.CylinderGeometry(1, 1, 1, 8),
    wheel: new THREE.TorusGeometry(1, .069, 7, 32),
    oval: new THREE.SphereGeometry(1, 12, 8),
    cone: new THREE.ConeGeometry(1, 1, 6),
    litPane: new THREE.BoxGeometry(),
    glow: new THREE.SphereGeometry(1, 10, 7),
  };
  const rows = Object.fromEntries(Object.keys(geometry).map(name => [name, []]));
  const pose = new THREE.Object3D(), tint = new THREE.Color();
  const add = (name, color, x, y, z, w, h, d, yaw = 0, roll = 0) => {
    pose.position.set(x, y, z);
    pose.rotation.set(0, yaw, roll);
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    rows[name].push([pose.matrix.clone(), tint.set(color).clone()]);
  };
  const box = (...args) => add('box', ...args);
  const delta = new THREE.Vector3();
  function tube(color, a, b, radius) {
    const [x, y, z] = a, [xx, yy, zz] = b;
    delta.set(xx - x, yy - y, zz - z);
    pose.position.set((x + xx) / 2, (y + yy) / 2, (z + zz) / 2);
    pose.scale.set(radius, delta.length(), radius);
    pose.quaternion.setFromUnitVectors(Y, delta.normalize());
    pose.updateMatrix();
    rows.tube.push([pose.matrix.clone(), tint.set(color).clone()]);
  }
  const steel = '#54565c', trim = '#756e67', dark = '#252c35', rubber = '#151b23';
  for (const side of [-1, 1]) {
    // 楼层窗框、暖光窗与错落的百叶。
    for (let floor = 0; floor < 3; floor++) for (let bay = 0; bay < 7; bay++) {
      const y = 4 + floor * 2.53, z = 8.1 - bay * 5.17 - floor * .46 + side * .58;
      const lit = (bay + 2 * floor + (side > 0 ? 2 : 0)) % 4 === 0;
      box(trim, side * 3.88, y, z, .17, 1.62, 1.85);
      box(dark, side * 3.77, y, z, .085, 1.46, 1.69);
      box('#746d69', side * 3.75, y - .81, z, .36, .10, 1.97);
      for (const offset of [-.418, .418]) {
        add(lit ? 'litPane' : 'box', lit ? '#f2b77d' : '#3a4f68',
          side * 3.70, y, z + offset, .05, 1.30, .77);
      }
      for (const offset of [-.84, 0, .84]) box(steel, side * 3.65, y, z + offset, .054, 1.46, .041);
      for (const offset of [-.72, .07, .72]) box(steel, side * 3.65, y + offset, z, .056, .047, 1.72);
      if ((bay + floor) % 2) for (let slat = 0; slat < 10; slat++) {
        box(lit ? '#8d735b' : '#555962', side * 3.61, y + .59 - slat * .13, z, .065, .034, 1.64, 0, side * .28);
      }
    }

    for (const z of [8.5, -6.1, -20.1]) {
      const x = side * 3.88;
      tube(steel, [x, .24, z], [x, 10.7, z], .085);
      tube(steel, [x, .25, z], [side * 3.56, .14, z + .18], .077);
      for (const y of [1.42, 3.52, 5.81, 8.29]) {
        add('tube', trim, x, y, z, .106, .083, .106);
        box(dark, side * 3.83, y, z, .25, .065, .24);
      }
    }
    for (const y of [3.53, 3.68, 7.41]) tube(steel, [side * 3.89, y, 10.65], [side * 3.89, y, -28.8], .033);

    // 交错平台用窄钢条排成格栅，并以斜梯连接。
    for (const z of [side < 0 ? 1.65 : -3.45, side < 0 ? -16.6 : -20.4]) {
      for (const y of [3.45, 6.33, 9.21]) {
        const levelZ = z + (y === 6.33 ? 2.75 : 0);
        for (let i = 0; i < 25; i++) box(steel, side * 3.23, y, levelZ - 1.2 + i * .10, 1.39, .036, .043);
        for (const dz of [-.91, 0, .91]) box(steel, side * 3.25, y - .047, levelZ + dz, 1.51, .093, .075);
        for (const x of [2.55, 3.91]) box(steel, side * x, y, levelZ, .095, .14, 2.55);
        for (let i = 0; i < 12; i++) tube(trim,
          [side * 2.55, y, levelZ - 1.21 + i * .22], [side * 2.55, y + .81, levelZ - 1.21 + i * .22], .019);
        for (const h of [.32, .84]) tube(steel, [side * 2.55, y + h, levelZ - 1.25], [side * 2.55, y + h, levelZ + 1.25], .032);
        tube(steel, [side * 3.89, y - .65, levelZ - .85], [side * 2.62, y - .07, levelZ - .85], .054);
        if (y === 9.21) continue;
        const endZ = levelZ + (y === 3.45 ? 2.75 : -2.75);
        for (let step = 0; step < 15; step++) {
          const progress = step / 14;
          box(steel, side * 3.29, y + progress * 2.88, THREE.MathUtils.lerp(levelZ, endZ, progress), .64, .055, .146);
        }
        for (const x of [2.96, 3.62]) for (const h of [0, .68]) tube(trim, [side * x, y + h, levelZ],
          [side * x, y + 2.88 + h, endZ], .034);
      }
    }

    for (const z of [side < 0 ? 7.7 : -.2, -12.3, -25.7]) {
      box('#6e737b', side * 3.79, 1.61, z, .29, .48, .68);
      box(dark, side * 3.63, 1.68, z, .044, .22, .50);
      for (const dz of [-.15, .15]) {
        add('tube', '#b3b49d', side * 3.60, 1.69, z + dz, .074, .03, .074, 0, Math.PI / 2);
        tube(steel, [side * 3.85, 1.37, z + dz], [side * 3.85, .52, z + dz], .022);
      }
    }
  }

  for (const [side, z] of AC_UNITS) {
    const y = 3.20;
    box('#939398', side * 3.67, y, z, .61, .52, .87);
    box(dark, side * 3.35, y, z, .042, .41, .71);
    for (let i = 0; i < 10; i++) box(steel, side * 3.32, y - .20 + i * .044, z, .048, .020, .73);
    add('wheel', trim, side * 3.29, y, z, .182, .182, .16, Math.PI / 2);
    for (const off of [-.31, .31]) {
      box(steel, side * 3.68, y - .32, z + off, .66, .09, .05);
      tube(steel, [side * 3.96, y - .62, z + off], [side * 3.39, y - .33, z + off], .026);
    }
    tube('#8696a7', [side * 3.61, y - .24, z + .34], [side * 3.47, y - .55, z + .43], .022);
  }

  // 越过后墙的屋顶、窗灯和管帽与雾色一起构成远景。
  for (let i = 0; i < 13; i++) {
    const x = -18 + i * 3.15, y = 8.5 + random() * 8, z = -33 - random() * 11;
    box(i % 2 ? '#303e54' : '#3a475a', x, y / 2, z, 3.12, y, 4.2);
    box('#46576c', x, y + .08, z, 3.25, .21, 4.35);
    box('#344159', x - .45, y + .44, z, 1.1, .64, 1.25);
    tube('#58667c', [x + .55, y, z + .91], [x + .55, y + 1.3, z + .91], .083);
    for (const dy of [1, 2, 3]) for (const dx of [-.92, .05, 1.02]) {
      if (random() < .58) box('#85786b', x + dx, y - dy * 1.22, z + 2.12, .38, .56, .05);
    }
  }

  for (const [i, z] of [8.2, .3, -6.5, -14.8, -22].entries()) {
    const at = t => [-4 + 8 * t, 4.96 + i * .34 + .38 * t - 4.28 * t * (1 - t), z - 1.12 * t];
    for (let part = 0; part < 28; part++) tube('#30303a', at(part / 28), at((part + 1) / 28), .018);
    if (i !== 1 && i !== 3) continue;
    for (let j = 0; j < 10; j++) {
      const [x, y, bz] = at((j + .5) / 10);
      box(dark, x, y - .075, bz, .043, .15, .04);
      add('glow', '#ffbd6c', x, y - .18, bz, .064, .087, .064);
    }
  }
  // 斜跨巷口的电缆与现有横向灯串交错，保持入口顶棚下方的净空。
  for (const [z, reach, height] of [[6.85, -9.3, 5.86], [-4.4, 9.8, 5.98], [-8.5, -8.8, 6.5]]) {
    const at = t => [-3.95 + 7.90 * t, height - 4.4 * t * (1 - t) + .32 * t, z + reach * t];
    for (let i = 0; i < 16; i++) tube('#282d39', at(i / 16), at((i + 1) / 16), .024);
  }

  for (const [x, z] of [[-3.46, 2.6], [3.43, -11.7]]) {
    const color = x < 0 ? '#506663' : '#5e6267';
    add('tube', dark, x, .54, z, .33, 1.04, .33);
    add('tube', color, x, 1.05, z, .38, .11, .38);
    box(rubber, x, 1.14, z, .25, .08, .085);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      box(color, x + .324 * Math.cos(a), .55, z + .324 * Math.sin(a), .039, .92, .037);
    }
  }
  for (const [x, y, z, w, h, yaw] of [[-3.3, .25, 5, .74, .5, .21], [-3.52, .21, 5.69, .54, .42, -.2], [-3.33, .68, 4.95, .52, .36, -.3]]) {
    box('#9b7755', x, y, z, w, h, w * .79, yaw);
    box('#bea17a', x, y + h / 2 + .006, z, w * .09, .012, w * .79, yaw);
    box('#d2bd9a', x, y, z + w * .40, .14, .087, .014, yaw);
  }

  const x = -2.96;
  for (const z of [-1.16, -2.56]) {
    add('wheel', rubber, x, .39, z, .37, .37, .38, Math.PI / 2);
    add('wheel', trim, x, .39, z, .33, .33, .13, Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      tube(trim, [x, .39, z], [x, .39 + Math.sin(a) * .34, z + Math.cos(a) * .34], .006);
    }
  }
  const frame = '#8a967a';
  const fork = [x, .94, -2.38], pedals = [x, .47, -1.76], seat = [x, .99, -1.53];
  tube(frame, fork, [x, .39, -2.56], .025);
  tube(frame, pedals, [x, .39, -1.16], .023);
  tube(frame, seat, [x, .39, -1.16], .020);
  tube(frame, seat, pedals, .026);
  tube(frame, fork, pedals, .030);
  tube(frame, fork, seat, .025);
  tube(trim, fork, [x, 1.14, -2.45], .021);
  box(rubber, x, 1.03, -1.50, .15, .064, .24);
  box(rubber, x, 1.15, -2.46, .43, .043, .058);

  add('tube', '#4d5057', -1.63, .021, .71, .475, .031, .475);
  for (let i = -5; i <= 5; i++) box(rubber, -1.63 + i * .063, .039, .71, .028, .006,
    2 * Math.sqrt(.41 ** 2 - (i * .063) ** 2));

  // 消防梯接入左墙最低的平台。
  for (const z of [.73, 1.31]) {
    box(trim, -3.46, 2.24, z, .054, 2.48, .054);
    for (const y of [1.19, 2.18, 3.22]) box(steel, -3.72, y, z, .53, .048, .055);
  }
  for (let i = 0; i < 9; i++) box(trim, -3.46, 1.11 + i * .265, 1.02, .05, .034, .57);

  // 无品牌的纸片和短横线沿电箱正面排列。
  box('#707e80', -3.79, 1.47, 3.36, .32, .91, .85);
  box('#414f56', -3.61, 1.47, 3.36, .054, .83, .75);
  box(trim, -3.59, 1.94, 3.36, .40, .059, .92);
  const notices = [
    [1.68, 3.15, .26, .16, '#bfaa7f', -.15], [1.70, 3.54, .22, .19, '#a78386', .09],
    [1.41, 3.24, .20, .20, '#9baca4', .08], [1.36, 3.54, .22, .14, '#c49b76', -.12],
    [1.22, 3.39, .19, .12, '#b6aaaa', .04],
  ];
  for (const [y, z, w, h, paper, tilt] of notices) {
    box(paper, -3.578, y, z, w, h, .009, Math.PI / 2, tilt);
    for (const offset of [-.024, .022]) box('#4e5057', -3.571, y + offset, z, w * .56, .011, .003, Math.PI / 2, tilt);
  }
  box(trim, -3.572, 1.48, 3.69, .035, .10, .036);

  const fanX = 3.68, fanY = 2.55, fanZ = 6.60;
  box(steel, 3.86, fanY, fanZ, .24, .80, .82);
  add('tube', rubber, fanX + .049, fanY, fanZ, .38, .03, .38, 0, Math.PI / 2);
  add('wheel', trim, fanX - .035, fanY, fanZ, .377, .377, .32, Math.PI / 2);
  add('tube', trim, fanX - .025, fanY, fanZ, .082, .054, .082, 0, Math.PI / 2);

  // 窨井盖略高于路面，盖沿和防滑筋留出可辨识的明暗层次。
  const coverX = -.84, coverZ = 4.13;
  add('tube', '#4d515a', coverX, .023, coverZ, .41, .036, .41);
  add('tube', '#303746', coverX, .042, coverZ, .36, .013, .36);
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      if (i * i + j * j > 6) continue;
      box('#636371', coverX + i * .115, .051, coverZ + j * .115, .075, .009, .023, (i + j) % 2 * Math.PI / 2);
    }
  }

  // 趴卧的猫靠墙留在顾客动线之外。
  const catX = -2.83, catZ = 3.54, fur = '#a77961', muzzle = '#c6a48d';
  add('oval', '#302a31', catX, .034, catZ, .47, .033, .26);
  add('oval', fur, catX, .17, catZ, .36, .155, .205, -.20);
  add('oval', fur, catX + .29, .22, catZ + .10, .16, .147, .142);
  for (const z of [.018, .176]) {
    add('cone', fur, catX + .30, .353, catZ + z, .073, .15, .061, -.3);
    add('cone', '#cb907f', catX + .326, .362, catZ + z + .014, .042, .091, .035, -.3);
  }
  for (const z of [.10, .24]) add('oval', muzzle, catX + .28, .067, catZ + z, .166, .058, .062);
  add('oval', muzzle, catX + .409, .171, catZ + .15, .068, .057, .077);
  add('oval', '#483035', catX + .458, .193, catZ + .175, .023, .016, .024);
  for (const [x, z] of [[.315, .231], [.43, .129]]) {
    tube('#463036', [catX + x - .022, .234, catZ + z], [catX + x + .022, .23, catZ + z + .009], .008);
  }
  const tail = [[-.29, .12, -.05], [-.44, .08, .035], [-.45, .062, .196], [-.32, .061, .273], [-.14, .064, .257]];
  for (let i = 1; i < tail.length; i++) {
    const points = tail.slice(i - 1, i + 1).map(([x, y, z]) => [catX + x, y, catZ + z]);
    tube(fur, ...points, .039 - .004 * i);
  }

  // 巷尾停着四轮推车，握把与车板共用街道的金属和橡胶批次。
  const cartX = -.71, cartZ = -15.6, cartPaint = '#7d958b';
  box(cartPaint, cartX, .30, cartZ, 1.56, .13, .88);
  box(trim, cartX, .38, cartZ, 1.43, .032, .79);
  for (const side of [-1, 1]) {
    const x = cartX + side * .60;
    for (const z of [-.31, .31]) {
      add('tube', rubber, x, .14, cartZ + z, .14, .078, .14, 0, Math.PI / 2);
      add('tube', trim, x + .045, .14, cartZ + z, .078, .025, .078, 0, Math.PI / 2);
      box(steel, x, .235, cartZ + z, .055, .12, .066);
    }
    tube(cartPaint, [cartX + .67, .35, cartZ + side * .34], [cartX + .87, 1.13, cartZ + side * .34], .038);
  }
  tube(rubber, [cartX + .87, 1.13, cartZ - .34], [cartX + .87, 1.13, cartZ + .34], .045);

  const solid = new THREE.MeshStandardMaterial({ roughness: .74, metalness: .23 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(1.42) });
  for (const [name, parts] of Object.entries(rows)) {
    const mesh = new THREE.InstancedMesh(geometry[name], name === 'glow' || name === 'litPane' ? lamp : solid, parts.length);
    for (const [index, [matrix, color]] of parts.entries()) {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color);
    }
    scene.add(mesh);
  }

  const rotor = new THREE.Group();
  rotor.position.set(fanX, fanY, fanZ);
  rotor.rotation.y = -Math.PI / 2;
  scene.add(rotor);
  const blades = batch(rotor, cube.clone(), surface('#8c949d', { metalness: .36 }), 5);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    instance(blades, i, -.17 * Math.sin(angle), .17 * Math.cos(angle), 0, .118, .30, .034,
      undefined, 0, angle + .23);
  }
  return time => { rotor.rotation.z = time * .82; };
}

export function addStreetMist(scene) {
  const { texture } = canvasTexture(96, 96, (g, w, h) => {
    const random = rng(631);
    for (let i = 0; i < 20; i++) {
      const angle = random() * Math.PI * 2, offset = random() * 21, r = 11 + random() * 17;
      const x = w / 2 + Math.cos(angle) * offset, y = h / 2 + Math.sin(angle) * offset;
      const fade = g.createRadialGradient(x, y, 0, x, y, r);
      fade.addColorStop(0, '#fff4');
      fade.addColorStop(1, '#fff0');
      g.fillStyle = fade;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  });
  const sprites = Array.from({ length: 14 }, (_, i) => {
    const material = new THREE.SpriteMaterial({ map: texture, color: i < 8 ? '#a0b1c9' : '#c1c5c7',
      transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    scene.add(sprite);
    return sprite;
  });
  return time => {
    for (const [i, sprite] of sprites.entries()) {
      if (i < 8) {
        const drift = Math.sin(time * .29 + i * 2.7);
        sprite.position.set((i % 3 - 1) * 1.6 + drift * .47, .25 + i % 3 * .16, -6.5 - i * 2.65);
        sprite.scale.set(5.1 + i * .5, .75 + i % 3 * .28, 1);
        sprite.material.opacity = .10 + .034 * drift;
      } else {
        const age = (time + (i - 8) * .67) % 12;
        const a = age / 3.8;
        sprite.visible = a < 1;
        sprite.position.set(-1.63 + a * .78 + Math.sin(age * 2) * .13, .11 + a * 1.52, .71 - a * .91);
        sprite.scale.set(.24 + a * 1.6, .28 + a * 1.3, 1);
        sprite.material.opacity = a < 1 ? .25 * Math.sin(a * Math.PI) : 0;
      }
    }
  };
}
