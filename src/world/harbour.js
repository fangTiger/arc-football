import * as THREE from 'three';
import { prism, rng } from './kit.js';
import { NORTH_SUMMIT_X, northFoothill, northHeight, northShore, northSlopeZ } from './macro.js';
import { lampColor } from './atmos.js';
import { nearLine } from './world.js';

function northRoads(bridge) {
  const [x, z] = bridge.pts.at(-1);
  const offset = t => 72 * t * t;
  const pts = Array.from({ length: 26 }, (_, i) => [x + offset(i / 25), z - i * 15]);
  const y = pts.map(([px, pz], i) => Math.max(.12, northHeight(px, pz) - .15)
    + 15 * Math.sin(Math.PI * i / 25) ** 2);
  y[0] = bridge.y.at(-1);
  const roads = [{ pts, y, w: bridge.w, cls: 2, name: 'bridge-approach' }];
  for (const setback of [20, 105, 210, 325]) {
    const avenue = Array.from({ length: 221 }, (_, i) => {
      const px = -5180 + i * 46;
      return [px, northShore(px) - setback];
    });
    roads.push({ pts: avenue, y: avenue.map(([px, pz]) => northHeight(px, pz) - .15), w: setback === 105 ? 18 : 10, cls: 3 });
  }
  for (let px = -4730; px < 4750; px += 155) {
    const pz = northShore(px);
    const street = Array.from({ length: 10 }, (_, i) => [px + i * 2.2, pz - 20 - i * 35]);
    roads.push({ pts: street, y: street.map(([sx, sz]) => northHeight(sx, sz) - .15), w: 10, cls: 3 });
  }
  return roads;
}

const summitLevel = .70;

function batch(scene, name, specs, material = new THREE.MeshBasicMaterial(), geometry = new THREE.BoxGeometry()) {
  if (!specs.length) return;
  geometry.clearGroups();
  const mesh = new THREE.InstancedMesh(geometry, material, specs.length);
  const matrix = new THREE.Matrix4(), heading = new THREE.Matrix4(), color = new THREE.Color(), scale = new THREE.Vector3();
  specs.forEach(([x, y, z, w, h, d, rot, tint, pitch = 0], i) => {
    matrix.makeRotationZ(pitch);
    if (rot) matrix.premultiply(heading.makeRotationY(rot));
    matrix.scale(scale.set(w, h, d)).setPosition(x, y, z);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(tint));
  });
  mesh.name = name;
  scene.add(mesh);
}

export function createSlopeSampler(terrain) {
  const { geometry } = terrain;
  const { widthSegments: columns, heightSegments: rows } = geometry.parameters;
  const { position } = geometry.attributes;
  const indices = geometry.index.array;
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();

  function columnHeight(column) {
    let height = -Infinity;
    for (let row = 0; row < rows; row++) {
      const start = (row * columns + column) * 6;
      for (let i = start; i < start + 6; i += 3) {
        a.fromBufferAttribute(position, indices[i]);
        b.fromBufferAttribute(position, indices[i + 1]);
        c.fromBufferAttribute(position, indices[i + 2]);
        if (ray.intersectTriangle(a, b, c, true, hit)) height = Math.max(height, hit.y);
      }
    }
    return height;
  }

  // 对岸网格未变换，每列顶点的 x 相同。只检测垂直射线所在列的原始三角面。
  return (x, z) => {
    if (x < position.getX(0) || x > position.getX(columns)) return northHeight(x, z);
    let left = 0, right = columns;
    while (right - left > 1) {
      const middle = (left + right) >> 1;
      if (x < position.getX(middle)) right = middle;
      else left = middle;
    }
    ray.origin.set(x, 1500, z);
    let height = columnHeight(left);
    if (left > 0 && x === position.getX(left)) height = Math.max(height, columnHeight(left - 1));
    return height === -Infinity ? northHeight(x, z) : height;
  };
}

function slopeLights(groundAt, low, roads, out) {
  const random = rng(381);
  const color = new THREE.Color();
  const put = (x, y, z, strength, size, tint = '#ffc47d') => {
    color.set(tint).multiplyScalar(strength);
    out.push(x, y, z, color.r, color.g, color.b, size);
  };
  // 住宅灯群沿着等高线错落排列，夹有少量远离街坊的灯点。
  for (const [cx, fraction, spread] of [
    [-3890, .43, 265], [-3260, .31, 260], [-2660, .53, 265], [-2020, .36, 285],
    [-1630, .68, 275], [-965, .48, 260], [-730, .79, 130], [-490, .73, 165], [-105, .56, 170],
    [110, .69, 190], [315, .71, 140], [730, .58, 200], [1400, .62, 300], [2050, .36, 350],
  ]) {
    for (let i = 0; i < (low ? 15 : 44); i++) {
      const x = cx + (random() + random() - 1) * spread * 1.45;
      const z = northSlopeZ(x, fraction + (random() + random() - 1) * .19 + .035 * Math.sin(x / 68));
      put(x, groundAt(x, z) + 5 + random() * 6, z, .26 + .95 * random() ** 2, 4.5 + random() * 5.7);
    }
  }
  for (let i = 0; i < (low ? 20 : 65); i++) {
    const x = -4480 + random() * 6100;
    const z = northSlopeZ(x, .22 + random() * .65);
    put(x, groundAt(x, z) + 5, z, .49 + .54 * random(), 5.8 + random() * 1.9);
  }
  for (const [start, length, level, bend] of [[-3250, 1520, .60, 3.5], [-1200, 1680, .64, 4.8], [-515, 1510, .35, 5.2]]) {
    const steps = Math.ceil(length / 21);
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, x = start + length * t;
      return [x, northSlopeZ(x, level + .106 * Math.sin(t * bend + .5) + .065 * Math.sin(t * 11))];
    });
    const y = pts.map(([x, z]) => groundAt(x, z));
    roads.push({ pts, y, w: 6, cls: 3 });
    pts.forEach(([x, z], i) => {
      if (i % (low ? 3 : 2) === 0) put(x, y[i] + 5.5, z, .87 + random() * .41, 8.6, '#ffd09a');
    });
  }
  // 缆车灯从城边斜上山坡，串接峰顶站和观景平台。
  const steps = low ? 26 : 44;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = NORTH_SUMMIT_X - 990 * (1 - t);
    const z = northSlopeZ(x, .09 + (summitLevel - .10) * t);
    put(x, groundAt(x, z) + 8, z, (i % 5 ? .88 : 1.31), 8.3, '#ffdbab');
  }
  for (let i = 0; i < 13; i++) {
    const x = NORTH_SUMMIT_X - 56 + i * 10, z = northSlopeZ(NORTH_SUMMIT_X, summitLevel) + 13;
    put(x, groundAt(NORTH_SUMMIT_X, z) + 24, z, i % 4 ? 1.16 : 1.42, 9, i % 4 ? '#ffd095' : '#fff2da');
  }
}

export function harbourSkyline(scene, quality, bridge, terrain) {
  const r = rng(914), lots = [], accents = [], spires = [], foundations = [], reflections = [];
  const lights = [], beacons = [], blockRandom = rng(117);
  const low = quality === 'low';
  const groundAt = createSlopeSampler(terrain);
  const roads = northRoads(bridge);
  // 路灯和车流按城市道路分级：滨海主道最亮，其余沿岸道和街道次之。坡道的灯在下面单独布置
  const litRoads = roads.map((road, i) => ({ ...road, cls: i === 2 ? 1 : 2 }));
  const [bridgeX] = bridge.pts.at(-1);
  const clump = (x, center, spread) => Math.exp(-(((x - center) / spread) ** 2));
  // 从西向东依次是阶梯冠、斜切冠、尖顶和双柱冠。塔身沿岸线前后错开。
  const towers = [
    [-2790, 251, 91, 62, .24, '#dec29d'],
    [-1545, 372, 107, 158, .18, '#e0cdb0'],
    [310, 503, 116, 62, .14, '#e6d5bd'],
    [1090, 458, 98, 155, .20, '#d9c19c'],
  ];
  const heightScale = x => (.32 + .68 * THREE.MathUtils.smoothstep(x, -3350, -1350))
    * (1 - .18 * THREE.MathUtils.smoothstep(x, -150, 300));
  // 四座塔不是孤立的：越靠近塔，四周的楼越高，天际线由此逐级升上去
  const shoulder = (x, room) => towers.reduce((most, [tx, th]) => Math.max(most, th * room * clump(x, tx, 215)), 0);
  const addTower = ({ x, z, w, d, h, rot, style, y }) => {
    const base = { x, z, rot, district: 'harbor' };
    const shaped = r() < .33;
    const shaft = shaped ? h * .9 : h;
    lots.push({ ...base, y, w, d, h: shaft, style, occ: style === 1 ? .49 : .38 + r() * .16 });
    if (shaped) {
      const crown = h - shaft;
      lots.push({ ...base, y: y + shaft - .4, w: w * .76, d: d * .76, h: crown * .69, style, occ: .50 });
      lots.push({ ...base, y: y + shaft + crown * .68, w: w * .52, d: d * .51, h: crown * .32, style: 7 });
    }
    if (r() < .29) {
      lots.push({ ...base, y: y - .4, w: w * 1.16, d: d * 1.14, h: Math.min(17, h * .18), style: 6, occ: .28 });
    }
  };

  const sloped = [], crownColors = [null, '#a17ed2', '#59a9b9', '#ba6d99'];
  for (const [i, [x, h, w, setback, crownRatio, tint]] of towers.entries()) {
    const z = northShore(x) - setback, y = northHeight(x, z) - 1;
    const d = 35 + r() * 6, crown = h * crownRatio, collar = y + h - crown;
    const base = { x, z, rot: 0, district: 'harbor' };
    lots.push({ ...base, y, w, d, h: h - crown, style: 10, occ: .56 });
    lots.push({ ...base, y: y - .4, w: w * 1.16, d: d * 1.14, h: 17, style: 6, occ: .28 });
    const tier = (dx, bottom, width, depth, height, style = 5) => {
      lots.push({ ...base, x: x + dx, y: bottom, w: width, d: depth, h: height, style, occ: .50 });
      accents.push([x + dx, bottom + height - 1.6, z, width + 2, 3.2, depth + 2, 0, tint]);
    };
    const firstAccent = accents.length;
    let beaconX = x, beaconY = y + h;
    if (i === 0) {
      tier(0, collar, w * .86, d * .84, crown * .43, 1);
      tier(w * .07, collar + crown * .43, w * .64, d * .65, crown * .34);
      tier(w * .13, collar + crown * .77, w * .41, d * .48, crown * .23);
      beaconX += w * .13;
    } else if (i === 1) {
      const width = w * .79, depth = d * .79, rise = crown * .74;
      tier(0, collar, w * .92, d * .86, crown - rise, 1);
      sloped.push([x, y + h - rise, z, width, rise, depth, 0, '#343944']);
      accents.push([x, y + h - rise * .35, z, Math.hypot(width, rise * .70), 3.5, depth + 2,
        0, tint, Math.atan2(rise * .70, width)]);
      beaconX += width / 2;
    } else if (i === 2) {
      tier(0, collar, w * .82, d * .83, crown * .68, 1);
      tier(0, collar + crown * .68, w * .46, d * .47, crown * .32);
      spires.push([x, y + h + 21, z, 13, 42, 13, 0, '#777780']);
      beaconY += 42;
    } else {
      tier(0, collar, w * .85, d * .85, crown * .45, 1);
      tier(-w * .23, collar + crown * .45, w * .30, d * .55, crown * .55);
      tier(w * .23, collar + crown * .45, w * .30, d * .55, crown * .43);
      beaconX -= w * .23;
    }
    if (!low && crownColors[i]) {
      let crownBand = accents[firstAccent];
      for (let j = firstAccent + 1; j < accents.length; j++) {
        if (accents[j][1] > crownBand[1]) crownBand = accents[j];
      }
      crownBand[4] *= 1.5;
      crownBand[7] = crownColors[i];
    }
    if (!low) beacons.push(beaconX, beaconY + 1.5, z, 1.65, .18, .09, 16);
  }
  for (let row = 0; row < 3; row++) {
    for (let x = -5120 + row * 33; x < 4850; x += (low ? 88 : 41) + 18 * r()) {
      const depth = [53, 145, 181][row] + (r() - .5) * 13;
      const z = northShore(x) - depth;
      const w = 20 + r() * 17, d = 19 + r() * 10;
      if (roads.some(road => nearLine(road.pts, x, z, road.w / 2 + Math.max(w, d) * .48))) continue;
      if (row < 2 && towers.some(([tx]) => Math.abs(tx - x) < 43)) continue;
      const density = Math.max(clump(x, -2160, 930), clump(x, -470, 1250), clump(x, 1780, 1150));
      const y = northHeight(x, z) - 1;
      const own = r() ** 1.46;
      const h = (24 + (38 + 152 * density) * own) * heightScale(x) + shoulder(x, .10 + .36 * own);
      const start = lots.length;
      addTower({ x, y, z, w, d, h, rot: (r() - .5) * .11, style: r() < .69 ? 1 : 0 });
      // 临海塔脚多留一点空隙，沿用原街区的随机序列。
      if (row === 0 && towers.some(([tx, , tw]) => Math.abs(tx - x) < (tw + w) / 2 + 6)) lots.length = start;
    }
  }

  // 台地街区用交错的宽板楼、方塔和低层住宅填满街坊，桥头接线从街坊间穿过。
  const bridgeApproach = roads[0], waterfrontRoads = roads.slice(1, 5);
  const terraceZ = (x, fraction) => THREE.MathUtils.lerp(northShore(x) - 120, northFoothill(x), fraction);
  for (const [row, fraction] of [.30, .43, .57, .70, .83, .96].entries()) {
    for (let x = -5100 + row * 29; x < 4800;) {
      const slender = r() < .13;
      const w = slender ? 23 + r() * 12 : 36 + r() * 34;
      const d = slender ? 22 + r() * 12 : 24 + r() * 17;
      const lotX = x + w / 2;
      x += w + (low ? 44 : 5) + r() * 10;
      const z = terraceZ(lotX, fraction) + (r() - .5) * 16;
      if (nearLine(bridgeApproach.pts, lotX, z, bridgeApproach.w / 2 + w * .65)) continue;
      if (waterfrontRoads.some(road => nearLine(road.pts, lotX, z, road.w / 2 + d * .58))) continue;
      const density = Math.max(clump(lotX, -2520, 860), clump(lotX, -880, 790),
        clump(lotX, 430, 720), clump(lotX, 1680, 960));
      const infill = r() < .33 + .18 * (1 - density);
      const own = infill ? r() : r() ** 1.3;
      const h = (infill ? 12 + own * 24 : 34 + (38 + density * (slender ? 139 : 94)) * own) * heightScale(lotX)
        + (infill ? 0 : shoulder(lotX, .30 * own * (1 - fraction)));
      const y = Math.min(groundAt(lotX, z + d * .46), groundAt(lotX, z)) - 1.5;
      lots.push({ x: lotX, y, z, w, d, h, rot: (r() - .5) * .13, style: !infill && r() < .48 ? 1 : 0,
        district: 'harbor', occ: .42 + r() * .14, atmosphere: .24 + row * .046 });
    }
  }
  const roadRandom = rng(549);
  for (const [start, end, fraction] of [
    [-3220, -2110, .48], [-1990, -1020, .66], [-1120, -270, .46],
    [-540, 480, .68], [230, 1070, .45], [1020, 1790, .66], [1690, 2480, .48],
  ]) {
    const pts = Array.from({ length: Math.ceil((end - start) / 30) + 1 }, (_, i) => {
      const x = Math.min(end, start + i * 30);
      return [x, terraceZ(x, fraction) + 17 * Math.sin(i / 8)];
    });
    const y = pts.map(([x, z]) => groundAt(x, z) - .1);
    roads.push({ pts, y, w: 9, cls: 3 });
    pts.forEach(([x, z], i) => {
      if (i % (low ? 3 : 2) !== 0 || Math.abs(x - bridgeX) < 25) return;
      const c = lampColor(roadRandom, 1.28, true);
      lights.push(x, y[i] + 6, z, c.r, c.g, c.b, 6.3);
    });
  }
  // 住宅沿等高线成组，较宽的板楼与少量细塔逐排错开。
  for (const [center, width, setback] of [
    [-4510, 560, 22], [-3850, 695, 14], [-2960, 870, 42], [-1940, 890, 14],
    [-880, 900, 38], [90, 850, 26], [1010, 875, 20], [1980, 870, 36], [2920, 890, 21],
  ]) {
    for (let row = 0; row < 4; row++) {
      for (let dx = -width / 2 + row * 14; dx < width / 2;) {
        const slender = r() < .10;
        const w = slender ? 20 + r() * 8 : 34 + r() * 34;
        const d = 26 + r() * 14;
        const x = center + dx + w / 2;
        dx += w + (low ? 53 : 5) + r() * 9;
        const z = northFoothill(x) - (setback + row * 50 + 14 * Math.sin(dx / 85)) + (r() - .5) * 12;
        const infill = r() < .24 + row * .045;
        const h = (infill ? 13 + r() * 25 : 31 + r() ** 1.4 * (slender ? 125 : 69) - row * 3)
          * heightScale(x);
        const y = Math.min(groundAt(x - w * .44, z + d * .48), groundAt(x + w * .44, z + d * .48)) - 1.5;
        lots.push({ x, y, z, w, d, h, rot: (r() - .5) * .16, style: 9, district: 'harbor',
          occ: .51 - row * .035 + r() * .085, atmosphere: .58 + row * .085 });
      }
    }
  }

  // 楼脚灯放在低层住宅面向水的一侧，沿街块分布。
  for (const { x, y, z, w, d, h, atmosphere = 0 } of lots) {
    if (atmosphere < .24 || h > 38 || blockRandom() > (low ? .22 : .48)) continue;
    const lx = x + (blockRandom() - .5) * w * .72, lz = z + d * .56;
    const c = lampColor(blockRandom, .78, true);
    lights.push(lx, Math.max(y, groundAt(lx, lz)) + 4.5, lz, c.r, c.g, c.b, 5.8);
  }
  slopeLights(groundAt, low, roads, lights);
  const summitZ = northSlopeZ(NORTH_SUMMIT_X, summitLevel);
  const summitY = groundAt(NORTH_SUMMIT_X, summitZ);
  for (const [dx, dz, w, h, d] of [[0, 0, 118, 23, 36], [-41, -13, 40, 33, 27], [68, 2, 45, 17, 39]]) {
    const x = NORTH_SUMMIT_X + dx, z = summitZ + dz;
    const y = Math.min(summitY, groundAt(x, z)) - 3;
    lots.push({ x, y, z, w, h, d, rot: 0, style: 6, district: 'harbor', occ: .85 });
    accents.push([x, y + h, z, w + 1.8, 2.2, d + 1.8, 0, '#a99069']);
  }
  const color = new THREE.Color();
  const promenadeStep = low ? 76 : 38;
  for (let x = -5150; x < 4850; x += promenadeStep) {
    const z = northShore(x), next = northShore(x + promenadeStep), dz = next - z;
    foundations.push([x + promenadeStep / 2, .55, (z + next) / 2 - 1,
      Math.hypot(promenadeStep, dz) + .5, 1.1, 5, -Math.atan2(dz, promenadeStep), '#252c3c']);
  }
  for (let x = -5150; x < 4850; x += 38) {
    const z = northShore(x);
    if (Math.abs(x - bridgeX) < 29) continue;
    const tint = r() < .85 ? '#ffc17f' : '#ffe0b4';
    const c = color.set(tint).multiplyScalar(.85 + r() * .7);
    lights.push(x, 6.5, z - 10, c.r, c.g, c.b, 6.5);
    if (low && r() > .64) continue;
    reflections.push([x, z + 8, tint, 11 + r() * 14, 510 + r() * 550, .32 + r() * .32, true]);
  }
  for (const [i, [x, h]] of towers.entries()) {
    const tint = i === 2 ? '#ffe2c1' : '#ffd3a1';
    reflections.push([x, northShore(x) + 12, tint, 26, 620 + h * 1.35, .60, true]);
  }
  const approach = roads[0];
  for (let i = 2; i < approach.pts.length - 2; i++) {
    const [x, z] = approach.pts[i], y = approach.y[i], ground = northHeight(x, z);
    foundations.push([x, y - .63, z, approach.w, 1.6, 15.4, -.39 * i / 25, '#252d3b']);
    if (i % 3 === 0 && y - ground > 3) {
      for (const side of [-1, 1]) foundations.push([x + side * 7, (y + ground) / 2, z, 2.7, y - ground, 4, 0, '#333b48']);
    }
  }
  batch(scene, 'harbour-promenade-and-approach', foundations);
  batch(scene, 'harbour-accents', accents, new THREE.MeshBasicMaterial({ fog: false }));
  batch(scene, 'harbour-sloped-crown', sloped, new THREE.MeshBasicMaterial({ fog: false }),
    prism([[-.5, 0], [.5, 0], [.5, 1], [-.5, .30]], 1).translate(0, 0, -.5));
  batch(scene, 'harbour-spires', spires, new THREE.MeshBasicMaterial({ fog: false }), new THREE.CylinderGeometry(0, .5, 1, 5));
  return { lots, reflections, roads, litRoads, lights, beacons };
}
