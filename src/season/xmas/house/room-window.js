import * as THREE from 'three';
import { candle } from './room-hearth.js';
import { plane } from './room-parts.js';

const wood = 0x71452d, trim = 0x4c2e23, gold = 0xcf9e58;

// 护墙板和细纹壁纸沿四面墙铺开，局部坐标的正 Z 朝向室内。
function wall(put, width) {
  put('box', 0xd2ae86, 0, 1.67, 0, width, 3.4, .09);
  put('box', wood, 0, .454, .057, width, .91, .088);
  for (let i = 0; i < width / .146; i++) {
    put('box', 0xb88c68, -width / 2 + .146 * i, 2.06, .047, .011, 2.222, .003);
  }
  for (let i = 0; i < width / .52; i++) {
    const x = -width / 2 + .52 * i;
    put('box', trim, x, .456, .116, .049, .77, .048);
    put('box', 0x84573a, x + .265, .449, .115, .368, .566, .026);
  }
  for (const y of [.094, .88, 3.218]) {
    put('box', trim, 0, y, .112, width, .137, .088);
    put('box', wood, 0, y + .052, .129, width, .042, .101);
  }
}

function frame(put) {
  put('box', trim, 0, 2.453, .117, 1.487, .986, .122);
  put('box', gold, 0, 2.453, .183, 1.42, .94, .035);
  put('box', 0xe6c89d, 0, 2.453, .206, 1.349, .862, .024);
  put('box', 0x354563, 0, 2.453, .224, 1.236, .754, .029);
  put('ball', 0xffdb95, .263, 2.634, .249, .226, .226, .023);
  put('box', 0xc0cede, 0, 2.177, .247, 1.233, .196, .021);
  for (let i = 0; i < 8; i++) {
    const x = -.506 + .142 * i, height = .238 + .071 * (i * 7 % 5);
    put('cone', i % 2 ? 0x1d3934 : 0x38615a, x, 2.192 + height / 2, .269 + i * .006, .235, height, .019);
    put('cone', 0xa5c2cf, x, 2.192 + height * .765, .275 + i * .006, .137, height * .474, .021);
  }
}

export function windowView(root, solids, windowTexture) {
  wall(solids.local(0, 0, -3.02), 8.1);
  wall(solids.local(-4, 0, .35, Math.PI / 2), 7.15);
  wall(solids.local(4, 0, .35, -Math.PI / 2), 7.15);
  wall(solids.local(0, 0, 3.843, Math.PI), 8.1);
  const put = solids.local();
  put('box', 0xdbbc96, 0, 3.352, .25, 8.24, .121, 7.11);
  for (let i = 0; i < 5; i++) put('box', trim, -3.6 + 1.8 * i, 3.209, .25, .149, .229, 7.11);
  frame(solids.local(-.51, 0, -2.526));
  // 左侧书架与用小木夹固定的红绳。
  const shelves = solids.local(-2.844, 0, -2.81);
  shelves('box', trim, 0, 1.94, 0, 1.584, 1.198, .098);
  const spines = [0xad5443, 0xc69b60, 0x32504c, 0x4b5971, 0x833735, 0xf2d09c];
  for (let j = 0; j < 3; j++) {
    const y = 1.398 + j * .365;
    shelves('box', wood, 0, y, .092, 1.68, .057, .357);
    for (let i = 0; i < 15; i++) {
      const h = .197 + .025 * ((i + j) * 7 % 5), x = -.678 + i * .095;
      shelves('box', spines[(i * 19 + j * 3) % spines.length], x, y + .032 + h / 2, .134, .082, h, .174);
      shelves('box', gold, x, y + .072, .227, .081, .012, .009);
    }
  }
  shelves('box', wood, 0, 2.521, .091, 1.68, .083, .357);
  for (const s of [-1, 1]) shelves('box', wood, s * .761, 1.953, .094, .068, 1.102, .317);
  const hanging = solids.local(-3.85, 0, .092, Math.PI / 2);
  for (let i = -7; i <= 7; i++) {
    const high = .006 * i * i;
    hanging('box', 0x91373a, i * .225, 2.033 + high, .056, .233, .012, .014, i * .053);
    if (i % 2) hanging('box', 0xb58359, i * .225, 2.044 + high, .068, .027, .091, .029, .16);
  }

  const win = solids.local(2.201, 1.841, -2.832);
  const glass = plane(root, windowTexture, 2.201, 1.841, -2.832, 2.952, 1.842, {});
  glass.name = 'city-window';
  for (const s of [-1, 1]) {
    win('box', trim, 1.48 * s, 0, .069, .112, 2.071, .165);
    win('box', trim, 0, .946 * s, .076, 3.108, .116, .19);
    win('box', wood, .491 * s, 0, .072, .049, 1.86, .089);
    // 聚拢的厚窗帘，金带收腰。
    for (let i = 0; i <= 5; i++) {
      const c = i % 2 ? 0x863338 : 0x692e33;
      win('box', c, (1.179 + i * .091) * s, .446, .162 + .012 * (i % 2), .134, 1.391, .121, s * (.237 - i * .052));
      win('box', c, (1.301 + i * .077) * s, -.637, .162 + .014 * (i % 2), .135, .863, .124, s * (-.195 + i * .058));
    }
    win('box', gold, s * 1.508, -.229, .223, .518, .096, .141);
    for (const v of [-1, 1]) for (let i = 0; i < 13; i++) {
      win('leaf', 0xc1d8ed, s * (1.357 - .041 * i), v * (.873 - .026 * (i * 7 % 3)), .022,
        .087, .152 - .009 * i, .013, s * v * .47);
    }
  }
  win('box', wood, 0, -.024, .078, 2.998, .056, .097);
  win('box', wood, 0, -.992, .122, 3.29, .074, .361);
  win('cylinder', gold, 0, 1.091, .181, .046, 3.42, .046, Math.PI / 2);
  for (let i = 0; i < 7; i++) candle(win, -.948 + i * .323, -.949, .21, .47 + .12 * (i % 3));

  // 城市只在进屋时取景，窗内的雪和远方松树上的灯保持独立运动。
  const positions = new THREE.Float32BufferAttribute(new Float32Array(248 * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', positions),
    new THREE.PointsMaterial({ color: 0xe4f1ff, size: .013, transparent: true, opacity: .82, depthWrite: false }));
  snow.name = 'window-snow';
  const mist = plane(root, null, 2.201, 1.841, -2.824, 2.945, 1.835, {
    color: 0xcfe0f5, transparent: true, opacity: .46, depthWrite: false,
  });
  mist.name = 'dawn-mist';
  snow.frustumCulled = false;
  snow.position.set(2.201, 1.841, -2.815);
  root.add(snow);
  const lights = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.3, 1.94, .71), transparent: true, depthWrite: false,
  }), 28);
  lights.position.set(2.201, 1.841, -2.812);
  lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(lights);
  const matrix = new THREE.Matrix4();
  return (now, morning, lit, eve) => {
    mist.visible = !!morning;
    snow.geometry.setDrawRange(0, eve ? positions.count : 156);
    glass.material.color.set(morning ? 0xb6cff2 : 0xb6cee9);
    const time = now * .001;
    for (let i = 0; i < snow.geometry.drawRange.count; i++) {
      positions.setXYZ(i, 2.718 * ((i * .618033989) % 1 - .5) + Math.sin(i * 7.32 + time) * .081,
        .88 - (time * (.153 + i % 13 * .023) + i * .4291) % 1.76, 0);
    }
    positions.needsUpdate = true;
    for (let i = 0; i < lights.count; i++) {
      const distant = i < 16, frac = distant ? i / 16 : (i - 16) / 12;
      const radius = distant || lit ? (.009 + Math.sin(time * 2.6 + i * 4.1) * .005) * (distant ? 1 : 1.8) : 0;
      matrix.makeScale(radius, radius, radius);
      matrix.setPosition((distant ? .37 : -.76) + Math.sin(i * 7.531) * frac * (distant ? .24 : .618),
        .694 - frac * 1.393, 0);
      lights.setMatrixAt(i, matrix);
    }
    lights.instanceMatrix.needsUpdate = true;
  };
}
