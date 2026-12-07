import * as THREE from 'three';
import { canvasTexture, createGlow } from '../../venue/scene-kit.js';
import { rng } from '../../render/textures.js';

export const LANE_COLORS = ['#76dcfa', '#b19bff', '#ff91bc', '#ffce80'];
export const laneX = lane => (lane - 1.5) * 2.45;
export const HIT_Z = 1;
export const SPEED = 26;

export function unitMesh(scene, geometry, color, x, y, z, w, h, d, options) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, ...options }));
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  scene.add(mesh);
  return mesh;
}

export function createBatch(scene, geometry, material, capacity, dynamic = false) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}

function facadeTexture(seed, floors, columns, occupancy) {
  const random = rng(seed);
  // 沿用不夜城的钠灯暖色与 LED 冷白，窗内额外混入少量电视蓝光。
  const lights = ['#ffb260', '#ffce94', '#eed6b2', '#dfe8ff', '#cfdcff', '#9dbbef'];
  return canvasTexture(256, 512, (ctx, w, h) => {
    const cellWidth = w / columns;
    const cellHeight = h / floors;
    ctx.fillStyle = '#182235';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < floors; row++) {
      const occupied = occupancy * (.55 + random());
      const y = row * cellHeight;
      ctx.fillStyle = '#334259';
      ctx.fillRect(0, y, w, 2);
      for (let column = 0; column < columns; column++) {
        const x = column * cellWidth + cellWidth * .14;
        const lit = random() < occupied;
        ctx.fillStyle = lit ? lights[Math.floor(random() * lights.length)] : '#0d192b';
        ctx.fillRect(x, y + 4, cellWidth * .72, cellHeight * .57);
        ctx.fillStyle = lit ? '#17213966' : '#5e7fa32e';
        ctx.fillRect(x, y + 4 + cellHeight * .38, cellWidth * .72, cellHeight * .19);
        ctx.fillStyle = '#111d30';
        ctx.fillRect(x + cellWidth * .38, y + 4, 2, cellHeight * .57);
      }
    }
  }).texture;
}

export function glowTexture(vertical = false) {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const gradient = vertical ? ctx.createLinearGradient(0, h, 0, 0) : ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#ffffffe6');
    gradient.addColorStop(.27, '#ffffff55');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }).texture;
}

function addSkyLights(scene, high, low) {
  const random = rng(513);
  const positions = new Float32Array((high ? 100 : low ? 34 : 64) * 3);
  for (let i = 0; i < positions.length; i += 3) {
    positions.set([(random() - .5) * 320, 11 + random() * 81, -220], i);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3));
  scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 1.4, opacity: .57, transparent: true, depthWrite: false, color: '#b8d6ff',
    sizeAttenuation: false, fog: false,
  })));
}

function signTexture(label, tint) {
  return canvasTexture(128, 384, (ctx, w, h) => {
    ctx.fillStyle = '#131b2e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 3;
    ctx.shadowColor = tint;
    ctx.shadowBlur = 16;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = '#f0f8ff';
    ctx.font = '800 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, letter] of [...label].entries()) ctx.fillText(letter, w / 2, h * (.26 + i * .24));
  }).texture;
}

export function buildCityscape(scene, box, plane, quality) {
  const high = quality === 'high', low = quality === 'low';
  const layers = high ? [52, 46, 36] : low ? [18, 18, 12] : [38, 32, 24];
  const styles = [[16, 4, .42], [13, 6, .65], [10, 4, .28], [17, 7, .50]];
  const shells = styles.map(([floors, columns, occupancy], i) => {
    const map = facadeTexture(31 + i, floors, columns, occupancy);
    return createBatch(scene, box, new THREE.MeshStandardMaterial({
      map, emissiveMap: map, emissive: '#dce8ff', metalness: .12, roughness: .66,
    }), 2 * layers.reduce((sum, count) => sum + count, 0));
  });
  const structure = createBatch(scene, box, new THREE.MeshStandardMaterial({ roughness: .64 }), high ? 8000 : low ? 900 : 4600);
  const tank = createBatch(scene, new THREE.CylinderGeometry(.5, .5, 1, high ? 12 : 8),
    new THREE.MeshStandardMaterial({ color: '#46566b', roughness: .48, metalness: .36 }), layers[0]);
  const rowMap = facadeTexture(37, 1, 6, 2);
  const sweep = createBatch(scene, plane, new THREE.MeshBasicMaterial({
    map: rowMap, color: '#ffcd92', transparent: true, depthWrite: false,
    blending: low ? THREE.NormalBlending : THREE.AdditiveBlending,
  }), layers[0]);
  sweep.visible = false;
  const aerial = new THREE.MeshBasicMaterial({ color: '#ff475a' });
  const beacons = createBatch(scene, box, aerial, layers[2]);
  const signs = [];
  const dummy = new THREE.Object3D(), color = new THREE.Color(), random = rng(69);
  const roofColors = ['#334058', '#453954', '#30465b'];
  const layersTint = ['#e4d5f5', '#a6bce7', '#839bc7'];

  function place(mesh, x, y, z, w, h, d, tint, rotation = 0) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.y = rotation;
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, dummy.matrix);
    if (tint) mesh.setColorAt(mesh.count, color.set(tint));
    mesh.count++;
  }

  for (const [layer, count] of layers.entries()) for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1, pair = Math.floor(i / 2);
    const foreground = layer === 0;
    const street = pair % 2;
    const x = foreground ? side * (8.7 + street * 8.8 + random() * 4)
      : (i / (count - 1) - .5) * (layer === 1 ? 165 : 218);
    const z = foreground ? -10 - pair * 4.34 - street * 2.6
      : -131 - (layer - 1) * 48 - random() * 22;
    const w = 2.8 + random() * (foreground ? 2.2 : 4.5);
    const h = (foreground ? 5.0 : 7.1) + random() * (foreground ? 8.4 : 14);
    const d = 2.5 + random() * 3.1;
    const style = (i + layer) % styles.length;
    const shell = shells[style];
    const trim = roofColors[(i + layer) % roofColors.length];
    const tiers = i % 4 !== 1;
    const base = tiers ? h * .77 : h;
    const crown = tiers ? w * .68 : w;
    const crownDepth = tiers ? d * .76 : d;
    place(shell, x, base / 2, z, w, base, d, layersTint[layer]);
    if (tiers) place(shells[style], x, (base + h) / 2, z, crown, h - base, crownDepth, layersTint[layer]);
    place(structure, x, h + .055, z, crown * 1.04, .15, crownDepth * 1.04, trim);
    if (tiers) place(structure, x, base + .025, z, w * 1.03, .10, d * 1.03, trim);

    // 混凝土横梁、玻璃窗台与街角立柱共用一批几何，远景和低档降低建模密度。
    const floors = styles[style][0];
    const step = low || layer === 2 ? 4 : high ? 1 : 2;
    for (let floor = step; floor < floors; floor += step) {
      const y = base * floor / floors;
      place(structure, x, y, z, w + .09, .037, d + .09, trim);
      if (!low && layer < 2) for (const edge of [-1, 1]) {
        place(structure, x + edge * w / 2, y - .15, z, .12, .07, d * .73, trim);
        place(structure, x, y - .15, z + edge * d / 2, w * .73, .07, .12, trim);
      }
    }
    if (layer < 2) for (const edge of [-1, 1]) for (const end of [-1, 1]) {
      place(structure, x + edge * w * .487, base / 2, z + end * d * .487, .092, base, .092, trim);
    }
    if (foreground && i % 3 === 0) {
      place(tank, x + w * .10, h + .53, z, .94, .88, .94);
      place(structure, x + w * .10, h + .17, z, 1.13, .16, 1.13, trim);
    } else if (i % 4 === 1) {
      place(structure, x, h + .69, z, .07, 1.36, .07, trim);
      place(structure, x, h + 1.18, z, .68, .055, .06, trim);
      if (layer === 2) place(beacons, x, h + 1.41, z, .23, .16, .23);
    } else if (foreground && i % 4 === 2 && !low) {
      for (const edge of [-1, 1]) {
        place(structure, x + edge * .64, h + .48, z, .065, .86, .07, trim);
        place(structure, x, h + .48 + edge * .34, z, 1.29, .065, .07, trim);
      }
    }

    if (foreground) {
      const y = base * Math.floor(floors / 2) / floors + base * .48 / floors;
      place(sweep, x - side * (w / 2 + .075), y, z, d * .84, base / floors, 1, null, -side * Math.PI / 2);
      // 招牌贴在近处内街转角，斜朝镜头。
      if (!low && (i === 0 || (high && i === 5))) {
        const tint = i === 0 ? '#7fe3ff' : '#ff9bbf';
        const sx = x - side * w * .46, sy = h * .50, sz = z + d * .53;
        const sign = unitMesh(scene, plane, '#fff', sx, sy, sz, .92, 2.76, 1,
          { map: signTexture(i === 0 ? '24H' : 'ARC', tint) });
        sign.rotation.y = -side * .24;
        const glow = createGlow(tint, { size: 4.2, opacity: .22 });
        glow.position.set(sx, sy, sz + .12);
        glow.scale.x *= .60;
        scene.add(glow);
        signs.push({ sign, glow });
      }
    }
  }
  addSkyLights(scene, high, low);

  return {
    update(time, pulse, whale, reduced) {
      for (const [i, shell] of shells.entries()) {
        shell.material.emissiveIntensity = .52 + i * .05 + (reduced ? .06 : pulse * .29 + (whale ? .23 : 0));
      }
      sweep.visible = whale;
      sweep.material.opacity = reduced ? .30 : .61 + .13 * pulse;
      aerial.color.set('#ff475a').multiplyScalar(reduced ? .74 : .36 + .64 * (.5 + .5 * Math.sin(time * 1.7)) ** 3);
      for (const { sign, glow } of signs) {
        sign.material.color.setScalar(reduced ? .88 : .79 + pulse * .20);
        glow.material.opacity = reduced ? .16 : .14 + pulse * .14;
      }
    },
  };
}

export function whaleSilhouette() {
  return canvasTexture(512, 208, (ctx, w, h) => {
    const fill = ctx.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, '#d6edff');
    fill.addColorStop(.43, '#8f9ddd');
    fill.addColorStop(1, '#5c477d');
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#d5e4ff';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = '#afafff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(29, 101);
    ctx.bezierCurveTo(31, 63, 105, 45, 193, 62);
    ctx.quadraticCurveTo(223, 59, 240, 35);
    ctx.quadraticCurveTo(255, 47, 251, 75);
    ctx.bezierCurveTo(302, 82, 363, 114, 407, 92);
    ctx.bezierCurveTo(420, 61, 436, 47, 483, 49);
    ctx.quadraticCurveTo(471, 76, 447, 92);
    ctx.quadraticCurveTo(477, 86, 491, 109);
    ctx.quadraticCurveTo(463, 123, 419, 113);
    ctx.bezierCurveTo(351, 142, 284, 133, 236, 139);
    ctx.quadraticCurveTo(218, 173, 174, 182);
    ctx.quadraticCurveTo(188, 163, 184, 145);
    ctx.bezierCurveTo(109, 150, 24, 135, 29, 101);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e8ebff8c';
    ctx.beginPath();
    ctx.moveTo(40, 116);
    ctx.bezierCurveTo(80, 131, 129, 135, 176, 129);
    ctx.stroke();
    ctx.fillStyle = '#1f254a';
    ctx.beginPath();
    ctx.arc(84, 103, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }).texture;
}
