import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, IcosahedronGeometry,
  LatheGeometry, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector2,
} from 'three';
import { Shape } from 'three/src/extras/core/Shape.js';
import { ExtrudeGeometry } from 'three/src/geometries/ExtrudeGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roomFlame } from './room-flame.js';
import { mulberry32 } from './room-materials.js';
import { createNeedleBatch } from './tree/fir.js';

const brass = 0xb8894a, walnut = 0x4a2e22, iron = 0x2a2626, cream = 0xffe9bb;
const tau = Math.PI * 2;

export function candle(put, x, y, z, size = 1) {
  put('lathe', brass, x, y + .022, z, .116, .044, .116, 0, 0, 0, 'brass');
  put('cylinder', cream, x, y + .102 * size, z, .066, .18 * size, .066);
  put('leaf', 0xffc98a, x, y + .223 * size, z, .029, .068, .031, -.14, 0, 0, true);
  put('ball', 0xffe6bc, x, y + .207 * size, z, .016, .042, .017, 0, 0, 0, true);
}

function illustration(materials, size, draw, base = null) {
  if (!globalThis.document) return null;
  if (materials?.deferTexture) return materials.deferTexture(size, size, base, draw);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  for (const _ of draw(canvas.getContext('2d'), size)) { /* 无调度器时同步生成。 */ }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return materials?.own(map) ?? map;
}

function materialPicture(root, map, w, h, x, y, z, rotation = 0) {
  const mesh = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map, roughness: .92 }));
  mesh.position.set(x, y, z);
  mesh.rotation.z = rotation;
  root.add(mesh);
  return mesh;
}

function moulding(width) {
  const profile = new Shape();
  profile.moveTo(-.346, -.094);
  profile.lineTo(.246, -.094);
  profile.quadraticCurveTo(.265, -.070, .262, -.038);
  profile.bezierCurveTo(.261, .004, .328, -.012, .343, .033);
  profile.quadraticCurveTo(.363, .047, .359, .080);
  profile.lineTo(.364, .093);
  profile.lineTo(-.346, .093);
  profile.closePath();
  const geometry = new ExtrudeGeometry(profile, { depth: width, steps: 1, curveSegments: 5, bevelEnabled: false });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(width / 2 - .51, 1.398, -2.473);
  return geometry;
}

function mantelClock(root, materials) {
  const shell = new Shape();
  shell.moveTo(-.212, 0);
  shell.lineTo(.212, 0);
  shell.lineTo(.198, .158);
  shell.bezierCurveTo(.188, .329, -.188, .329, -.198, .158);
  shell.closePath();
  const wood = materials?.get('wood') ?? new MeshStandardMaterial({ color: walnut, roughness: .72 });
  const geometry = new ExtrudeGeometry(shell, { depth: .135, bevelEnabled: true, bevelSize: .011,
    bevelThickness: .012, bevelSegments: 2, curveSegments: 12 });
  const shellMesh = new Mesh(geometry, wood.clone());
  shellMesh.material.color.set(0x644331);
  shellMesh.position.set(-.16, 1.495, -2.357);
  shellMesh.castShadow = shellMesh.receiveShadow = true;
  root.add(shellMesh);

  const ring = new Mesh(new CylinderGeometry(.128, .128, .027, 48),
    materials?.get('brass') ?? new MeshStandardMaterial({ color: brass, metalness: .55 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-.16, 1.658, -2.211);
  root.add(ring);
  const map = illustration(materials, 256, function* (ctx, size) {
    const center = size / 2, face = ctx.createRadialGradient(103, 97, 10, center, center, 128);
    face.addColorStop(0, '#f5e9c6');
    face.addColorStop(1, '#bfab7e');
    ctx.fillStyle = face;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#634936';
    ctx.lineWidth = 1;
    for (const r of [96, 118]) {
      ctx.beginPath(); ctx.arc(center, center, r, 0, tau); ctx.stroke();
    }
    ctx.font = '22px Georgia';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#342b24';
    const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 60; i++) {
      const a = tau * i / 60, x = Math.sin(a), y = -Math.cos(a), outer = i % 5 ? 111 : 108;
      ctx.beginPath(); ctx.moveTo(center + x * 114, center + y * 114); ctx.lineTo(center + x * outer, center + y * outer); ctx.stroke();
      if (!(i % 5)) ctx.fillText(roman[i / 5], center + x * 79, center + y * 79);
      if (i % 20 === 19) yield;
    }
    for (const [angle, length, width] of [[-.98, 57, 6], [.58, 86, 4]]) {
      ctx.save(); ctx.translate(center, center); ctx.rotate(angle);
      ctx.fillStyle = '#263453';
      ctx.beginPath(); ctx.moveTo(-width, 15); ctx.lineTo(-width / 2, -length + 10);
      ctx.lineTo(0, -length); ctx.lineTo(width / 2, -length + 10); ctx.lineTo(width, 15); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#af8a50'; ctx.beginPath(); ctx.arc(center, center, 5, 0, tau); ctx.fill();
  }, '#ecddbc');
  const dial = new Mesh(new CircleGeometry(.116, 48), new MeshStandardMaterial({ color: map ? 0xffffff : cream, map, roughness: .85 }));
  dial.position.set(-.16, 1.658, -2.196);
  dial.name = 'hearth-clock';
  root.add(dial);
}

function crayonPicture(root, put, materials) {
  put('rounded', brass, -.557, 1.628, .223, .229, .274, .046, -.08, 0, 0, 'brass');
  put('box', 0xdbceae, -.557, 1.628, .248, .206, .245, .014, -.08);
  const map = illustration(materials, 256, function* (ctx, size) {
    ctx.fillStyle = '#deca9f'; ctx.fillRect(0, 0, size, size);
    const stroke = (color, width, path) => {
      for (let i = 0; i < 8; i++) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width * (.34 + .66 * (i % 3) / 2);
        ctx.globalAlpha = .22;
        ctx.beginPath();
        path.forEach(([x, y], k) => {
          const dx = Math.sin(14.8 * i + k * 32) * 7, dy = Math.cos(17.3 * i + k * 43) * 5;
          if (k) ctx.lineTo(x + dx, y + dy);
          else ctx.moveTo(x + dx, y + dy);
        });
        ctx.stroke();
      }
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    stroke('#597984', 8, [[19, 188], [80, 180], [147, 189], [235, 183]]);
    stroke('#8c4e3f', 10, [[38, 128], [111, 68], [172, 128], [160, 173], [51, 171], [49, 121]]);
    stroke('#796345', 11, [[105, 170], [102, 133], [125, 130], [128, 173], [102, 173]]);
    stroke('#ba8e47', 7, [[56, 124], [82, 119], [86, 145], [59, 147], [56, 124], [85, 144]]);
    stroke('#5b6059', 7, [[148, 192], [157, 173], [169, 167], [175, 172], [184, 164], [190, 180], [196, 188], [208, 182]]);
    stroke('#626755', 6, [[30, 61], [26, 78], [41, 73], [29, 70], [38, 86], [33, 68]]);
    ctx.globalAlpha = 1;
    ctx.font = 'italic 29px cursive';
    ctx.fillStyle = '#5a6d79'; ctx.fillText('2026', 151, 226);
    const random = mulberry32(2026);
    for (let i = 0; i < 2300; i++) {
      const x = random() * size, y = random() * size;
      ctx.fillStyle = i % 2 ? '#fff2d228' : '#503e1e19'; ctx.fillRect(x, y, 1 + i % 3, 1);
      if (i % 180 === 179) yield;
    }
  }, '#deca9f');
  if (map) materialPicture(root, map, .173, .195, -1.067, 1.635, -2.282, -.08);
}

function logs(root, materials) {
  const barkMap = illustration(materials, 256, function* (ctx, size) {
    ctx.fillStyle = '#3e2b26'; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 190; i++) {
      const x = i * 13.46 % size;
      ctx.beginPath();
      ctx.moveTo(x, -5);
      ctx.bezierCurveTo(x + Math.sin(i) * 9, 116, x + Math.cos(i) * 11, 177, x + Math.sin(i * .7) * 6, 260);
      ctx.lineWidth = 1 + i % 5;
      ctx.strokeStyle = ['#100e0db0', '#9a6a4054', '#493832b0', '#251b16b5'][i % 4];
      ctx.stroke();
      if (i % 25 === 24) yield;
    }
  }, '#3e2b26');
  const ringMap = illustration(materials, 128, function* (ctx, size) {
    ctx.fillStyle = '#745238'; ctx.fillRect(0, 0, size, size);
    for (let k = 0; k < 19; k++) {
      const r = 2 + k * 3.52;
      ctx.beginPath();
      for (let j = 0; j <= 90; j++) {
        const a = j * tau / 90, w = r + 1.8 * Math.sin(a * 7.0 + k * .2) + Math.cos(a * 4.0) * 3;
        ctx.lineTo(57 + w * Math.cos(a), 66 + w * Math.sin(a));
      }
      ctx.strokeStyle = ['#533a2b', '#af8753', '#9d6a42'][k % 3];
      ctx.lineWidth = 1.2 + .32 * (k % 4);
      ctx.stroke();
      if (k % 5 === 4) yield;
    }
    ctx.strokeStyle = '#30241d'; ctx.lineWidth = 2.3;
    for (const a of [.37, 2.41, 4.4]) {
      ctx.beginPath(); ctx.moveTo(57 + 61 * Math.cos(a), 66 + 61 * Math.sin(a));
      ctx.lineTo(57 + 30 * Math.cos(a - .1), 66 + 30 * Math.sin(a - .1)); ctx.stroke();
    }
  }, '#745238');
  const emberMap = illustration(materials, 256, function* (ctx, size) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
    const random = mulberry32(51239);
    const points = Array.from({ length: 36 }, (_, i) => [i % 6 * 50 + (random() - .5) * 26, Math.floor(i / 6) * 52 + (random() - .5) * 36]);
    const data = ctx.createImageData(size, size);
    // 最近两个木炭单元的边界形成裂纹，焦黑的壳聚在每个单元中央。
    for (let y = 0; y < size; y++) {
      const fade = Math.sin(y / size * Math.PI);
      for (let x = 0; x < size; x++) {
        let first = Infinity, second = Infinity;
        for (const [px, py] of points) {
          const d = (x - px) ** 2 + (y - py) ** 2;
          if (d < first) { second = first; first = d; }
          else if (d < second) second = d;
        }
        const dist = (second - first) / (Math.sqrt(second) + Math.sqrt(first));
        const cell = 1 - Math.min(1, dist / (2.6 + 1.1 * Math.sin(x * .11 + y * .18)));
        const glow = fade * cell * (.74 + .26 * Math.sin(x * .061 + y * .024));
        const i = (y * size + x) * 4;
        data.data[i] = 255 * glow;
        data.data[i + 1] = 180 * glow * glow;
        data.data[i + 2] = 95 * glow ** 3;
        data.data[i + 3] = 255;
      }
      if (y % 4 === 3) yield;
    }
    ctx.putImageData(data, 0, 0);
  }, '#000');
  const bark = new MeshStandardMaterial({ color: barkMap ? 0xa58e7f : 0x4a2a1f, map: barkMap,
    bumpMap: barkMap, bumpScale: .008, roughness: .91, emissive: emberMap ? 0xffa453 : 0x38120a,
    emissiveMap: emberMap, emissiveIntensity: 1 });
  const ends = new MeshStandardMaterial({ color: ringMap ? 0xf0bd7b : 0x7e532e, map: ringMap, roughness: .87 });
  const transform = new Object3D(), sidePieces = [], cookies = [];
  for (const [i, [x, y, z, yaw, roll, length]] of [
    [-.62, .27, -2.39, .10, 1.63, .84], [-.40, .281, -2.22, -.28, 1.47, .86],
    [-.63, .379, -2.30, 1.24, 1.74, .48], [-.37, .396, -2.31, 1.03, 1.28, .53],
  ].entries()) {
    const radius = .065 + i % 3 * .009;
    const geometry = new CylinderGeometry(radius * .84, radius, length, 10, 3, true);
    const pos = geometry.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const [px, py, pz] = [pos.getX(k), pos.getY(k), pos.getZ(k)];
      const wobble = 1 + .13 * Math.sin(px * 328 + pz * 194 + py * 8 + i);
      pos.setXYZ(k, px * wobble, py, pz * wobble);
    }
    geometry.computeVertexNormals();
    transform.position.set(x, y, z);
    transform.rotation.set(0, yaw, roll, 'YXZ');
    transform.updateMatrix();
    sidePieces.push(geometry.applyMatrix4(transform.matrix));
    for (const dir of [-1, 1]) {
      const face = new CircleGeometry(radius * (dir < 0 ? 1 : .86), 10);
      face.rotateX(-Math.PI / 2 * dir);
      face.translate(0, dir * length / 2, 0);
      cookies.push(face.applyMatrix4(transform.matrix));
    }
  }
  for (const [batch, mat] of [[sidePieces, bark], [cookies, ends]]) {
    const mesh = new Mesh(mergeGeometries(batch), mat);
    mesh.receiveShadow = true;
    for (const piece of batch) piece.dispose();
    root.add(mesh);
  }
  return bark;
}

function garland(root, put, materials) {
  const needles = createNeedleBatch(308);
  needles.name = 'hearth-garland';
  needles.castShadow = false;
  needles.position.set(-.51, 0, -2.54);
  if (needles.material.map) materials?.own(needles.material.map);
  root.add(needles);

  const spans = [[-1.15, -.22, .13], [-.22, .51, .095], [.51, 1.09, .082]];
  const point = f => {
    const x = -1.16 + f * 2.28;
    const [a, b, sag] = spans.find(([, r]) => x < r) ?? spans[2];
    const t = (x - a) / (b - a);
    return [x, 1.475 - sag * (1 - (2 * t - 1) ** 2) + .023 * x, .477];
  };
  const object = new Object3D(), tint = new Color();
  for (let i = 0; i < needles.count; i++) {
    const [x, y, z] = i < 278 ? point(i / 277) : [-1.132 + .021 * Math.cos(i), 1.46 - .26 * (i - 278) / 30, .45];
    object.position.set(x + .038 * Math.sin(i * 14.81), y + .056 * Math.sin(i * 7.65), z + .037 * Math.cos(i * 5.23));
    object.rotation.set(.6 * Math.cos(i * 4.6), 1.2 * Math.sin(i * 6.2), Math.sin(i * 3.12) * 2.47);
    object.scale.setScalar(.14 + .084 * (i % 4) / 3);
    object.updateMatrix();
    needles.setMatrixAt(i, object.matrix);
    needles.setColorAt(i, tint.setScalar(.73 + .40 * (i % 11) / 10));
  }

  const orange = illustration(materials, 128, function* (ctx, size) {
    const center = size / 2;
    for (const [r, color] of [[61, '#995828'], [56, '#d79b55'], [51, '#89502d']]) {
      ctx.beginPath(); ctx.arc(center, center, r, 0, tau); ctx.fillStyle = color; ctx.fill();
    }
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9, b = (i + 1) * tau / 9;
      ctx.beginPath();
      ctx.moveTo(center + 1.5, center + 1.5);
      ctx.arc(center, center, 47 + i % 3, a + .041, b - .043);
      ctx.closePath();
      ctx.fillStyle = ['#d09148', '#bb773b', '#a76031'][i % 3]; ctx.fill();
    }
    const random = mulberry32(3518);
    for (let i = 0; i < 800; i++) {
      const a = random() * tau, r = random() ** .5 * 55;
      ctx.fillStyle = i % 2 ? '#f8be6a54' : '#83472758';
      ctx.fillRect(center + r * Math.sin(a), center + r * Math.cos(a), 1 + i % 2, 1);
      if (i % 150 === 149) yield;
    }
  });
  const orangeMaterial = new MeshStandardMaterial({ color: orange ? 0xffffff : 0xc0823c, map: orange, roughness: 1, alphaTest: .5, transparent: false });
  const orangeSlices = [];
  for (let i = 0; i < 12; i++) {
    const [x, y, z] = point((i + .45 + .3 * Math.sin(i * 8.5)) / 12);
    const size = .063 + i % 4 * .008;
    const geo = new PlaneGeometry(size, size);
    geo.rotateY(.5 * Math.cos(i * 8.3));
    geo.translate(x - .51, y - .036, z - 2.49);
    orangeSlices.push(geo);
  }
  const slices = new Mesh(mergeGeometries(orangeSlices), orangeMaterial);
  root.add(slices);
  for (const slice of orangeSlices) slice.dispose();

  const cones = [];
  for (let i = 0; i < 8; i++) {
    const [x, y, z] = point((i + .9 + .18 * Math.cos(i * 4.6)) / 9);
    const profile = [.004, .019, .012, .025, .016, .023, .014, .018, .01, .003].map((r, j) => new Vector2(r, .009 * j));
    const g = new LatheGeometry(profile, 10);
    g.rotateZ((i % 2 ? -.54 : .43) + .17 * Math.sin(i));
    g.translate(x - .51, y - .085, z - 2.49);
    cones.push(g);
  }
  const pinecones = new Mesh(mergeGeometries(cones), new MeshStandardMaterial({ color: 0x76513a, roughness: 1 }));
  for (const cone of cones) cone.dispose();
  root.add(pinecones);

  for (let i = 0; i < 5; i++) {
    const [x, y, z] = point((i + .36 + .22 * Math.sin(i * 5)) / 5);
    put('lathe', brass, x, y - .073, z + .044, .041, .052, .041, .4 * Math.sin(i), 0, 0, 'brass');
  }
  for (let i = 0; i < 40; i++) {
    const [x, y, z] = point((i + .50 + .40 * Math.cos(i * 7.92)) / 40);
    const r = .013 + .004 * (i % 3);
    put('ball', 0xffc98a, x, y + .041 * Math.sin(i * 4.7), z + .048 + .013 * Math.sin(i * 7.5), r, r, r, 0, 0, 0, true);
  }
}

export function hearth(root, solids, materials) {
  const put = solids.local(-.51, 0, -2.54);
  // 弧拱由两侧砖墩和一块弧形楣石围成，烟熏砖留作后壁和内胆。
  put('box', 0x221714, 0, .652, -.324, 1.49, 1.11, .10, 0, 0, 0, 'firebrick');
  put('box', 0x665143, 0, .088, .09, 2.38, .17, .98);
  put('rounded', 0x725a4c, 0, .176, .09, 2.41, .039, 1);
  put('box', 0xffffff, 0, 2.294, -.195, 2.06, 2.096, .43, 0, 0, 0, 'brick');
  for (const s of [-1, 1]) {
    put('box', 0xffffff, s * .854, .666, -.023, .37, .984, .53, 0, 0, 0, 'brick');
    put('box', 0x291c19, s * .667, .663, -.025, .04, .941, .495, 0, 0, 0, 'firebrick');
    put('lathe', 0x6a4833, s * 1.004, .776, .29, .147, 1.164, .142, 0, 0, 0, 'wood');
    put('rounded', walnut, s * 1.004, .246, .247, .199, .133, .194, 0, 0, 0, 'wood');
    put('rounded', walnut, s * 1.004, 1.264, .247, .214, .152, .198, 0, 0, 0, 'wood');
  }
  const masonry = new Shape();
  masonry.moveTo(-.714, .91);
  masonry.quadraticCurveTo(0, 1.36, .714, .91);
  masonry.lineTo(.714, 1.35);
  masonry.lineTo(-.714, 1.35);
  masonry.closePath();
  const stone = new ExtrudeGeometry(masonry, { depth: .20, bevelEnabled: false, curveSegments: 12 });
  stone.translate(-.51, 0, -2.49);
  if (solids.custom) solids.custom(stone, 'brick', undefined, 0xffffff);
  else {
    const lintel = new Mesh(stone, new MeshStandardMaterial({ color: 0x735043, roughness: 1 }));
    lintel.castShadow = lintel.receiveShadow = true;
    root.add(lintel);
  }
  if (solids.custom) solids.custom(moulding(2.30), 'wood', undefined, 0x6d4833);
  else put('box', walnut, 0, 1.402, .071, 2.30, .16, .648);
  put('rounded', 0x6a432f, 0, 1.485, .07, 2.35, .047, .706, 0, 0, 0, 'wood');
  put('box', brass, 0, 1.441, .403, 2.22, .006, .010, 0, 0, 0, 'brass');

  for (let i = 0; i < 5; i++) put('box', iron, -.48 + i * .24, .232, .08, .031, .047, .398, 0, 0, 0, 'iron');
  const ember = logs(root, materials);
  const updateFlame = roomFlame(root);

  // 防火栏保留六个交互位的下方轮廓，杆件让炉光从缝隙漏到地板。
  for (const y of [.221, .342]) put('ironRod', iron, 0, y, .498, .018, 1.69, .018, Math.PI / 2, 0, 0, 'iron');
  for (let i = -5; i <= 5; i++) {
    const end = Math.abs(i) === 5;
    put('ironRod', iron, i * .166, .282, .497, end ? .038 : .014, end ? .26 : .15, .02, 0, 0, 0, 'iron');
    if (end) put('lathe', brass, i * .166, .426, .497, .057, .074, .057, 0, 0, 0, 'brass');
  }
  for (let i = 0; i < 3; i++) {
    const x = -1.39 + i * .079;
    put('ironRod', iron, x, .391, .21, .019, .683, .019, -.09, 0, 0, 'iron');
    put('ring', brass, x + .031, .76, .21, .066, .09, .066, 0, 0, 0, 'brass');
    put(i ? 'cylinder' : 'box', iron, x - .028, .099, .21, i ? .053 : .103, .151, .06, 0, 0, 0, 'iron');
  }
  put('box', brass, -1.313, .632, .185, .307, .026, .024, 0, 0, 0, 'brass');
  put('cylinder', iron, -1.313, .342, .158, .034, .662, .034, 0, 0, 0, 'iron');
  put('cylinder', iron, -1.313, .03, .188, .329, .054, .233, 0, 0, 0, 'iron');

  garland(root, put, materials);
  for (let i = 0; i < 6; i++) put('ring', brass, -.922 + i * .369, 1.308, .393, .055, .091, .065, 0, 0, .45, 'brass');
  put('lathe', brass, -.91, 1.621, .22, .152, .24, .152, 0, 0, 0, 'brass');
  candle(put, -.91, 1.73, .22, .83);
  put('lathe', brass, 1.086, 1.577, .216, .145, .155, .145, 0, 0, 0, 'brass');
  candle(put, 1.086, 1.656, .216, .64);
  mantelClock(root, materials);
  crayonPicture(root, put, materials);

  const pickle = new Mesh(new IcosahedronGeometry(.05, 1), new MeshStandardMaterial({ color: 0x68a556 }));
  pickle.scale.set(1.75, .65, .66);
  pickle.position.set(.045, 1.529, -2.27);
  pickle.visible = false;
  root.add(pickle);
  return (heat, onShelf, now = 0, options = {}) => {
    updateFlame(heat, now, options);
    const { banked } = options;
    const breath = .73 + .27 * Math.sin(now * .0003 * Math.PI);
    ember.emissiveIntensity = banked ? .45 * breath : .44 + 1.3 * heat;
    if (materials) materials.get('firebrick', true).emissiveIntensity = banked ? .38 * breath : .4 + .8 * heat;
    pickle.visible = !!onShelf;
  };
}
