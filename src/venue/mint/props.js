import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { batch, instance, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

function placeBatch(root, geometry, material, placements, castShadow = false) {
  const pieces = batch(root, geometry, material, placements.length);
  placements.forEach((placement, index) => instance(pieces, index, ...placement));
  pieces.frustumCulled = true;
  pieces.receiveShadow = true;
  pieces.castShadow = castShadow;
  return pieces;
}

function storage(root, shapes, materials) {
  const { box, cylinder } = shapes;
  const { matte, metal } = materials;
  const wood = '#896343', strap = '#3a4547';
  const boards = [], sacks = [], ties = [], drums = [];
  const random = rng(147);
  for (const [x, z] of [[-23.8, -5.7], [-22.9, -2.8], [-26.5, -6.6]]) {
    for (const dx of [-.8, 0, .8]) boards.push([x + dx, .11, z, .16, .22, 2, wood]);
    for (const dz of [-.8, -.4, 0, .4, .8]) boards.push([x, .27, z + dz, 2.1, .12, .32, '#a77d50']);
    for (let row = 0; row < 3; row++) {
      const count = row === 2 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const sx = x + (i - (count - 1) / 2) * .64;
        const sz = z + (row === 1 ? .43 : -.38) + (random() - .5) * .16;
        const y = row === 2 ? 1.01 : .61;
        const yaw = (random() - .5) * .85;
        const tint = ['#baa076', '#a48b62', '#c8ae83'][i];
        sacks.push([sx, y, sz, .65, .59, .72, tint, yaw, .12]);
        ties.push([sx - .028, y + .28, sz, .12, .16, .12, tint, yaw, .16]);
        ties.push([sx - .021, y + .235, sz, .135, .045, .135, '#655037', yaw, .16]);
      }
    }
  }
  // 木箱用分色木板、竖档和翻过箱盖的钢带勾出轮廓。
  for (const [x, y, z] of [[-24.9, .66, -9.2], [-24.9, 1.78, -9.2], [-21.9, .66, -7.9]]) {
    boards.push([x, y, z, 1.83, 1.09, 1.53, wood]);
    for (let i = 0; i < 4; i++) boards.push([x, y - .4 + i * .265, z + .77, 1.82, .246, .045, i % 2 ? '#9b704a' : '#a98155']);
    for (const dx of [-.66, .66]) {
      boards.push([x + dx, y, z + .81, .16, 1.12, .09, '#b0875b']);
      boards.push([x + dx, y + .57, z, .07, .035, 1.59, strap]);
      for (const side of [-1, 1]) boards.push([x + dx, y, z + side * .86, .07, 1.12, .025, strap]);
    }
  }
  for (const [x, z, tint] of [[-25.7, -.8, '#58767a'], [-26.6, -.1, '#924b35'], [-25.6, .52, '#58767a']]) {
    drums.push([x, .62, z, .89, 1.23, .89, tint]);
    for (const y of [.08, .32, .88, 1.23]) drums.push([x, y, z, .94, .065, .94, y === 1.23 ? '#515657' : tint]);
    drums.push([x + .21, 1.28, z, .16, .055, .16, strap]);
  }
  placeBatch(root, box, matte, boards);
  placeBatch(root, new THREE.SphereGeometry(.5, 8, 5), matte, sacks);
  placeBatch(root, cylinder, matte, ties);
  placeBatch(root, cylinder, metal, drums);
}

function forklift(root, shapes, materials) {
  const { box, cylinderX } = shapes;
  const { matte, metal } = materials;
  const truck = new THREE.Group();
  truck.position.set(-23.1, 0, .2);
  truck.rotation.y = .68;
  root.add(truck);
  const paint = '#c18a25', steel = '#3a464b', rubber = '#24272a', cushion = '#312f2e';
  const frame = [
    [0, .72, 0, 1.68, .37, 2.65, steel],
    [0, 1.02, -.71, 1.64, .56, 1.03, paint],
    [0, .95, .09, 1.29, .18, 1.26, paint],
    [0, 2.49, -.27, 1.65, .13, 1.65, paint],
    [0, 1.30, -.31, .69, .16, .68, cushion],
    [0, 1.55, -.58, .68, .46, .14, cushion],
    [0, 1.37, .45, 1.18, .21, .25, steel],
    [0, .56, 1.51, 1.38, .43, .14, steel],
    [0, 1.05, 1.47, 1.25, .10, .12, steel],
  ];
  const wheels = [];
  for (const side of [-1, 1]) {
    for (const z of [-.98, .43]) frame.push([side * .71, 1.78, z, .11, 1.36, .12, paint]);
    frame.push([side * .53, 1.32, 1.2, .17, 2.33, .22, steel]);
    frame.push([side * .52, .18, 1.61, .19, .68, .12, steel]);
    frame.push([side * .52, .09, 2.10, .19, .11, 1.13, steel]);
    for (const [z, diameter] of [[-.89, .68], [.76, .95]]) {
      const y = diameter / 2;
      wheels.push([side * .82, y, z, .26, diameter, diameter, rubber]);
      wheels.push([side * .96, y, z, .04, diameter * .52, diameter * .52, '#8b7756']);
    }
  }
  frame.push([0, 2.61, -.55, .23, .16, .23, '#f3962c']);
  placeBatch(truck, box, matte, frame, true);
  placeBatch(truck, cylinderX, metal, wheels, true);
}

function foreground(root, shapes, materials) {
  const { box, cylinder, cylinderX } = shapes;
  const { matte, metal } = materials;
  const yellow = '#dbaa2b', dark = '#343a3e';
  const posts = [], feet = [];
  for (const [x, z] of [[-17.6, 8.05], [-12.8, 8.05], [-19.2, 8.05]]) {
    feet.push([x, .055, z, .52, .11, .52, dark]);
    posts.push([x, .57, z, .27, 1.12, .27, yellow], [x, .88, z, .279, .14, .279, dark]);
  }
  const x = -15.2, z = 9.05;
  const cart = [
    [x, .65, z, 1.62, .91, .78, '#864237'],
    [x, 1.14, z, 1.79, .12, .91, dark],
    [x, 1.22, z - .42, 1.79, .10, .07, dark],
    [x + .95, 1.26, z, .13, .11, .77, dark],
    [x - .2, 1.224, z + .06, .44, .052, .083, '#a8a4a0', -.24],
    [x + .25, 1.228, z - .06, .27, .062, .10, '#c5a259', .4],
  ];
  for (const y of [.37, .59, .81, 1.01]) {
    cart.push([x, y, z + .407, 1.48, .16, .04, '#9c5140']);
    cart.push([x, y + .018, z + .45, .47, .04, .056, '#959fa4']);
  }
  const wheels = [];
  for (const dx of [-.61, .61]) for (const dz of [-.28, .28]) {
    wheels.push([x + dx, .105, z + dz, .09, .21, .21, dark]);
  }
  placeBatch(root, box, matte, [...cart, ...feet]);
  placeBatch(root, cylinder, metal, posts);
  placeBatch(root, cylinderX, metal, wheels);
}

function safetySigns(root, box, matte, back) {
  const { texture } = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e1e9e7';
    ctx.fillRect(0, 0, w, h);
    for (const x of [64, 192]) {
      ctx.fillStyle = '#144a89';
      ctx.beginPath();
      ctx.arc(x, 64, 49, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f7f8ee';
    ctx.beginPath();
    ctx.ellipse(64, 72, 31, 31, 0, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.fillRect(28, 70, 72, 9);
    ctx.strokeStyle = '#144a89';
    ctx.lineWidth = 4;
    ctx.strokeRect(60, 40, 8, 22);
    ctx.strokeStyle = '#f7f8ee';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(156, 58);
    ctx.lineTo(228, 58);
    ctx.moveTo(185, 66);
    ctx.lineTo(199, 66);
    for (const x of [171, 213]) {
      ctx.moveTo(x + 14, 66);
      ctx.ellipse(x, 66, 14, 11, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
  });
  placeBatch(root, box, matte, [[-29.84, 3.85, -4.25, 1.8, .9, .11, '#35424a', Math.PI / 2],
    [-20.9, 4.65, back + .18, 1.8, .9, .11, '#35424a'],
    [20.75, 4.05, back + .18, 1.8, .9, .11, '#35424a']]);
  const signs = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: .2, roughness: .83 });
  placeBatch(root, new THREE.PlaneGeometry(), signs, [
    [-29.78, 3.85, -4.25, 1.68, .8, 1, undefined, Math.PI / 2],
    [-20.9, 4.65, back + .24, 1.68, .8, 1],
    [20.75, 4.05, back + .24, 1.68, .8, 1],
  ]);
}

function wallServices(root, shapes, materials, back) {
  const { box, cylinder, cylinderX, cylinderZ } = shapes;
  const { matte, metal } = materials;
  const zinc = '#758892', flange = '#a7b2b9', red = '#aa3f33', gray = '#617177';
  const runs = [], risers = [], feeds = [], trim = [], wheels = [];
  const sideX = -28.94, rearZ = back + 1.06;
  for (const y of [4.95, 5.6]) {
    feeds.push([sideX, y, -4.8, .28, .28, 30, zinc]);
    for (const z of [-18, -11, -4, 3, 9]) {
      feeds.push([sideX, y, z, .44, .44, .12, flange]);
      trim.push([-29.5, y - .16, z, .98, .1, .14, gray]);
    }
    for (const [x, length] of [[-22.8, 11.6], [21.35, 13.2]]) {
      runs.push([x, y, rearZ, length, .27, .27, zinc]);
      for (const dx of [-4, 0, 4]) {
        runs.push([x + dx, y, rearZ, .12, .43, .43, flange]);
        trim.push([x + dx, y - .16, back + .5, .14, .1, .99, gray]);
      }
    }
  }
  for (const x of [-25.5, 18.1, 24.8]) {
    risers.push([x, 3.42, rearZ, .24, 3.05, .24, zinc]);
    feeds.push([x, 3.88, rearZ + .26, .26, .26, .71, zinc]);
    wheels.push([x, 3.88, rearZ + .67]);
    for (let i = 0; i < 3; i++) trim.push([x, 3.88, rearZ + .67, .57, .045, .047, red, 0, i * Math.PI / 3]);
  }
  for (const z of [-12.5, 2.4]) {
    risers.push([sideX, 4, z, .24, 1.9, .24, zinc]);
    trim.push([-29.56, 2.37, z, .75, 2.48, 1.62, gray]);
    for (const dz of [-.39, .39]) {
      trim.push([-29.16, 2.38, z + dz, .09, 2.33, .72, '#819197']);
      trim.push([-29.09, 2.42, z + dz - .16, .08, .36, .06, '#374550']);
      trim.push([-29.09, 3.12, z + dz, .02, .12, .17, '#c9a349']);
    }
  }
  placeBatch(root, cylinderX, metal, runs);
  placeBatch(root, cylinder, metal, risers);
  placeBatch(root, cylinderZ, metal, feeds);
  placeBatch(root, box, matte, trim);
  placeBatch(root, new THREE.TorusGeometry(.29, .04, 6, 14), surface(red), wheels);
  safetySigns(root, box, matte, back);
}

function ventilation(root, shapes, materials) {
  const { box, cylinderZ } = shapes;
  const { matte, metal } = materials;
  const zinc = '#778590', steel = '#46545b';
  const x = -21.2, y = 13.2;
  const ducts = [[x, y, -3, 1.13, 1.13, 30, zinc]];
  const hangers = [];
  for (const z of [-18, -10.5, -3, 4.5, 12]) {
    ducts.push([x, y, z, 1.25, 1.25, .14, steel]);
    for (const side of [-1, 1]) hangers.push([x + side * .54, 14.1, z, .055, 1.15, .055, steel]);
  }
  for (const z of [-12.5, -5, 2.5]) {
    hangers.push([x, y - .61, z, .85, .25, .89, zinc]);
    for (const dx of [-.28, -.14, 0, .14, .28]) hangers.push([x + dx, y - .75, z, .065, .03, .68, steel]);
  }
  placeBatch(root, cylinderZ, metal, ducts);
  placeBatch(root, box, matte, hangers);
}

export function addMintProps(scene, back) {
  const root = new THREE.Group();
  root.name = 'mint-props';
  scene.add(root);
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 12);
  const shapes = {
    box: new THREE.BoxGeometry(),
    cylinder,
    cylinderX: cylinder.clone().rotateZ(Math.PI / 2),
    cylinderZ: cylinder.clone().rotateX(Math.PI / 2),
  };
  const materials = { matte: surface('#ffffff'), metal: surface('#ffffff', { metalness: .36, roughness: .52 }) };
  storage(root, shapes, materials);
  forklift(root, shapes, materials);
  foreground(root, shapes, materials);
  wallServices(root, shapes, materials, back);
  ventilation(root, shapes, materials);
}
