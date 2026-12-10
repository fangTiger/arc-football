import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batch, cube, instance, lit, mesh, surface } from '../market-scene.js';
import { canvasTexture, createGlow } from '../scene-kit.js';

const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 12);
export const CONTAINER = [1.38, 1.02, 2.78];
export const SHIP_LIFT = new THREE.Vector3(-9, 2.65, -.99);
export const LAND_RAIL = [-4.8, 23.1];

export function beam(root, material, from, to, width) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const center = a.clone().lerp(b, .5);
  const part = mesh(root, cube, material, center.x, center.y, center.z, width, a.distanceTo(b), width);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
}

export function createContainerGeometry() {
  const [w, h, d] = CONTAINER;
  const parts = [new THREE.BoxGeometry(w - .065, h - .07, d - .065)];
  const part = (x, y, z, sx, sy, sz) => parts.push(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z));
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      part(x * (w / 2 - .036), y * (h / 2 - .035), 0, .07, .07, d);
      for (const z of [-1, 1]) part(x * (w / 2 - .052), y * (h / 2 - .064), z * (d / 2 - .056), .101, .124, .109);
    }
    for (const z of [-1, 1]) part(x * (w / 2 - .036), 0, z * (d / 2 - .037), .07, h, .071);
    for (let i = 0; i < 10; i++) part(x * (w / 2 - .032), 0, (i - 4.5) * .25, .047, h - .13, .048);
  }
  for (const z of [-1, 1]) for (const y of [-1, 1]) part(0, y * (h / 2 - .035), z * (d / 2 - .036), w, .07, .071);
  // 箱门锁杆和底梁共用箱体批次。
  for (const x of [-.39, -.2, .2, .39]) part(x, 0, d / 2 - .021, .027, .81, .035);
  const geometry = mergeGeometries(parts);
  parts.forEach(piece => piece.dispose());
  return geometry;
}

export function containerMaterial() {
  const { texture } = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#9ca3a7';
    ctx.fillRect(0, 0, w, h);
    for (let x = 10; x < w - 6; x += 17) {
      ctx.fillStyle = '#677176';
      ctx.fillRect(x, 7, 5, h - 15);
      ctx.fillStyle = '#bfc4c6';
      ctx.fillRect(x + 5, 7, 3, h - 15);
    }
    ctx.strokeStyle = '#d2d4d3';
    ctx.lineWidth = 7;
    ctx.strokeRect(3, 4, w - 6, h - 8);
    ctx.fillStyle = '#dfe4e4';
    ctx.fillRect(19, 18, 43, 12);
    ctx.fillStyle = '#c9d3d3';
    ctx.fillRect(157, 84, 78, 29);
    ctx.fillStyle = '#414c50';
    ctx.font = 'bold 21px monospace';
    ctx.fillText('P-07', 164, 106);
    ctx.fillStyle = '#383e43';
    for (let i = 0; i < 8; i++) ctx.fillRect(22 + 4.7 * i, 21, 1 + i % 2, 5);
  });
  texture.anisotropy = 4;
  return surface('#ffffff', { map: texture, roughness: .66, metalness: .16 });
}

function addWater(scene) {
  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { dockTime: time },
    vertexShader: `
      varying vec2 water;
      void main() {
        vec4 point = modelMatrix * vec4(position, 1.0);
        water = point.xz;
        gl_Position = projectionMatrix * viewMatrix * point;
      }
    `,
    fragmentShader: `
      uniform float dockTime;
      varying vec2 water;
      float glow(float x, float scale) { return exp(-abs(x) * scale); }
      void main() {
        float a = sin(water.y * 7.3 + water.x * 1.9 + dockTime * 1.7);
        float b = sin(water.y * 12.4 - water.x * .7 - dockTime * 1.2);
        float c = sin(water.y * .48 + water.x * .87 + dockTime * .62);
        float ripples = pow(max(0., a * .47 + b * .29 + c * .24), 3.);
        vec3 color = vec3(.010, .026, .038) + ripples * vec3(.009, .025, .032);
        float shore = .7 + .3 * cos(water.y * .39);
        color += glow(water.x + 7., .52) * shore * (.12 + ripples) * vec3(.38, .19, .060);
        float ribbon = glow(water.x + 32. + sin(water.y * .78 + dockTime) * .7, .94);
        color += ribbon * glow(water.y + 31., .025) * (.08 + ripples) * vec3(.25, .35, .29);
        float bow = glow(water.x + 15. + c * .4, .76) * glow(water.y - 9., .13);
        color += bow * ripples * vec3(.22, .12, .06);
        float farWater = smoothstep(33., 105., distance(vec3(water.x, -.75, water.y), cameraPosition));
        color = mix(color, vec3(.018, .032, .054), farWater);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mesh(scene, new THREE.PlaneGeometry(), material, -1, -.75, -25, 200, 180).rotation.x = -Math.PI / 2;
  return time;
}

function shipOutline(scale = 1) {
  return [[-3.9, -11.2], [-3.9, 9.6], [-2.7, 12.8], [-.65, 15.4], [.65, 15.4], [2.7, 12.8],
    [3.9, 9.6], [3.9, -11.2], [3.35, -14.1], [-3.35, -14.1]].map(([x, z]) => [x * scale, z * scale]);
}

// 凸多边形轮廓直接拉成棱柱：顶面、底面扇形三角化，侧面每条边一个四边形。
// 不用 Shape/ExtrudeGeometry，因为 three 整体打在首包里，场所里新用到的几何类也会被带进首包。
export function prismGeometry(outline, height) {
  const positions = [];
  const cx = outline.reduce((sum, [x]) => sum + x, 0) / outline.length;
  const cz = outline.reduce((sum, [, z]) => sum + z, 0) / outline.length;
  // 按给定朝向补三角形：法线与 outward 反向时交换顶点顺序，保证正面朝外。
  const face = (a, b, c, outward) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const flip = nx * outward[0] + ny * outward[1] + nz * outward[2] < 0;
    positions.push(...a, ...(flip ? c : b), ...(flip ? b : c));
  };
  for (let i = 1; i < outline.length - 1; i++) {
    const [p0, p1, p2] = [outline[0], outline[i], outline[i + 1]];
    face([p0[0], height, p0[1]], [p1[0], height, p1[1]], [p2[0], height, p2[1]], [0, 1, 0]);
    face([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p2[0], 0, p2[1]], [0, -1, 0]);
  }
  for (let i = 0; i < outline.length; i++) {
    const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % outline.length];
    const outward = [(ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz];
    face([ax, 0, az], [bx, 0, bz], [bx, height, bz], outward);
    face([ax, 0, az], [bx, height, bz], [ax, height, az], outward);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function hull(scene, outline, material, y, height) {
  mesh(scene, prismGeometry(outline, height), material, -11.2, y, -2.5);
}

function addShip(scene, cargo, container) {
  const steel = surface('#395667', { metalness: .24 });
  const red = surface('#674039');
  const deck = surface('#495762');
  const trim = surface('#827d73');
  const cabin = surface('#a6a397');
  const glass = surface('#294152', { emissive: '#456b79', emissiveIntensity: .23 });
  const bright = lit('#f1b868');
  hull(scene, shipOutline(.96), red, -1.25, .9);
  hull(scene, shipOutline(), steel, -.35, 1.78);
  hull(scene, shipOutline(1.003), trim, .57, .035);
  hull(scene, shipOutline(.96), deck, 1.43, .17);
  const rail = shipOutline(.94);
  for (let i = 0; i < rail.length; i++) {
    const [a, b] = [rail[i], rail[(i + 1) % rail.length]];
    beam(scene, trim, [a[0] - 11.2, 1.91, a[1] - 2.5], [b[0] - 11.2, 1.91, b[1] - 2.5], .048);
  }
  const posts = batch(scene, cube, trim, 32);
  for (const side of [-1, 1]) for (let i = 0; i < 16; i++) {
    instance(posts, posts.count, -11.2 + side * 3.66, 1.74, -12.5 + i * 1.37, .041, .36, .041);
  }
  mesh(scene, cube, steel, -11.2, 1.82, -1.05, 6.6, .41, 16.3);
  mesh(scene, cube, deck, -11.2, 2.06, -1.05, 6.4, .13, 16.08);
  mesh(scene, cube, cabin, -11.2, 2.83, -12.3, 6.17, 2.45, 3.8);
  mesh(scene, cube, cabin, -11.2, 4.48, -11.73, 5.92, 1.02, 2.86);
  mesh(scene, cube, steel, -11.2, 5.05, -11.76, 6.17, .21, 3.02);
  mesh(scene, cube, glass, -11.2, 4.63, -10.29, 5.58, .43, .045);
  const frames = batch(scene, cube, cabin, 7);
  for (let i = 0; i < 7; i++) instance(frames, i, -13.9 + .91 * i, 4.63, -10.25, .09, .48, .045);
  mesh(scene, cube, red, -12.86, 5.48, -12.97, .92, 1.36, .86);
  mesh(scene, cylinder, steel, -10.01, 5.85, -11.48, .12, 1.65, .12);
  mesh(scene, cube, trim, -10.01, 6.1, -11.48, 1.53, .085, .1);
  mesh(scene, cube, bright, -10.01, 6.69, -11.48, .17, .13, .17);
  mesh(scene, cylinder, steel, -11.2, 1.88, 9.32, 1.25, .45, .9);
  const grey = batch(scene, container, cargo, 26);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 5; row++) {
    if (column === 3 && row % 2 === 0) continue;
    const x = -13.47 + column * 1.49, z = -7.15 + row * 3.08;
    instance(grey, grey.count, x, 2.66, z, ...CONTAINER, (row + column) % 2 ? '#737f88' : '#9e9d99');
    if (column < 2 && row < 3) instance(grey, grey.count, x, 3.72, z, ...CONTAINER, '#7e858a');
  }
  const ports = batch(scene, cylinder, lit('#a18b70'), 40);
  const collars = batch(scene, cylinder, surface('#2b3941'), 40);
  const deckLights = batch(scene, cube, lit('#deb583'), 22);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const z = -12.3 + i * 1.27;
      instance(collars, collars.count, -11.2 + side * 3.899, .99, z, .223, .04, .223, undefined, 0, Math.PI / 2);
      if (i % 4 !== 0) instance(ports, ports.count, -11.2 + side * 3.927, .99, z, .123, .025, .123, undefined, 0, Math.PI / 2);
    }
    for (let i = 0; i < 8; i++) instance(deckLights, deckLights.count, -11.2 + side * 3.52, 1.99, -9.7 + i * 2.39, .16, .13, .15);
    for (let i = 0; i < 3; i++) instance(deckLights, deckLights.count, -11.2 + side * 2.97, 4.62, -12.62 + i * .57, .05, .21, .36);
  }
  const bridgeLights = batch(scene, cube, lit('#c8a77d'), 6);
  for (let i = 0; i < 6; i++) instance(bridgeLights, i, -13.45 + i * .91, 4.62, -10.255, .65, .26, .037,
    i % 3 ? '#b99f85' : '#6d8b8e');
  const rubber = surface('#282e32');
  for (const z of [-8.35, -1.1, 5.9]) {
    mesh(scene, cylinder, rubber, -7.20, .14, z, .63, .32, .63).rotation.z = Math.PI / 2;
    beam(scene, trim, [-7.66, 1.75, z - .28], [-7.2, .31, z], .035);
  }
  for (const z of [-11.5, 9.5]) {
    beam(scene, trim, [-8.42, 1.75, z], [-6.88, .85, z + .48], .044);
    beam(scene, trim, [-6.88, .85, z + .48], [-5.76, .47, z + 1.15], .044);
  }
  for (const [x, z, color] of [[-7.51, -10.42, '#53baa0'], [-14.92, -10.42, '#be635b']]) {
    mesh(scene, cube, lit(color), x, 2, z, .24, .18, .29);
  }
}

function pavement() {
  const { texture } = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4b5156';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5400; i++) {
      ctx.fillStyle = i % 4 ? '#858d9423' : '#161b2444';
      ctx.fillRect((i * 197.21) % w, (i * i * .74191) % h, 1 + i % 5, 1 + i % 3);
    }
    ctx.strokeStyle = '#27313b';
    ctx.lineWidth = 2;
    ctx.strokeRect(.5, .5, w - 1, h - 1);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 11);
  texture.anisotropy = 4;
  return surface('#c6c8ca', { map: texture });
}

function softLightTexture() {
  return canvasTexture(96, 96, (ctx, w, h) => {
    const fade = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    fade.addColorStop(0, '#ffdfae99');
    fade.addColorStop(.38, '#ffcf8e63');
    fade.addColorStop(1, '#efb77300');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }).texture;
}

function lightPool(target, geometry, material, x, y, z, width, length, rotation = 0) {
  const plane = mesh(target, geometry, material, x, y, z, width, length);
  plane.rotation.set(-Math.PI / 2, 0, rotation);
}

function addLightPools(scene) {
  const geometry = new THREE.PlaneGeometry();
  const texture = softLightTexture();
  const soft = new THREE.MeshBasicMaterial({
    map: texture, color: '#bc8c55', opacity: .36, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1,
  });
  for (const [x, z, width, length] of [[1, -16, 15, 11], [18, -15.8, 18, 14], [24, 14.3, 18, 13], [1, 14, 12, 10]]) {
    lightPool(scene, geometry, soft, x, .035, z, width, length);
  }
  const reflection = soft.clone();
  reflection.opacity = .32;
  for (const [x, z, width, length] of [[-17, 4.9, 2.2, 12], [-19, -8, 1.25, 8], [-31.8, -35, 2.2, 22], [-23.8, -19, 1.4, 11]]) {
    lightPool(scene, geometry, reflection, x, -.735, z, width, length, -.08);
  }
}

function addStorage(scene, cargo, container) {
  // 装饰箱只用偏灰的中性色，不带红褐，避免和“撤流动性”的红纹箱混淆。
  const colors = ['#62696d', '#6d6f6e', '#5c6266', '#696e73', '#545f68', '#74736d', '#4f5458'];
  const boxes = batch(scene, container, cargo, 170);
  // 箱列留出吊运位、轨道和前沿行车道。
  const rows = [
    { x: .9, z: -23, units: 14, tiers: 3 }, { x: .9, z: -19.96, units: 13, tiers: 2 },
    { x: 1.25, z: -15.08, units: 12, tiers: 2 }, { x: 1.15, z: 18, units: 8, tiers: 1 },
    { x: 14.1, z: 18, units: 5, tiers: 1 }, { x: 17, z: 6.52, units: 4, tiers: 2 },
    { x: 24.9, z: -15.1, units: 6, tiers: 2 }, { x: 24.9, z: -.83, units: 6, tiers: 2 },
    { x: 1.8, z: 23.4, units: 10, tiers: 2 },
  ];
  rows.forEach(({ x, z, units, tiers }, row) => {
    for (let i = 0; i < units; i++) for (let level = 0; level < tiers; level++) {
      if (level && (i * 3 + row + level) % 7 < level + 1) break;
      instance(boxes, boxes.count, x + i * 1.46, .53 + level * 1.065, z, 1, 1, 1, colors[(row * 2 + i * 3 + level) % colors.length]);
    }
  });
  const rack = batch(scene, cube, surface('#676e67'), 32);
  const power = batch(scene, cube, surface('#89938b'), 16);
  const lamps = batch(scene, cube, lit('#83bfaa'), 12);
  const cable = surface('#252c31');
  for (let i = 0; i < 7; i++) {
    const x = 2.2 + i * 1.46;
    instance(rack, rack.count, x, 1.04, -13.25, .095, 2.03, .12);
    instance(power, power.count, x + .28, 1.5, -13.25, .33, .27, .15);
    instance(lamps, lamps.count, x + .32, 1.51, -13.159, .05, .045, .025);
    beam(scene, cable, [x + .28, 1.42, -13.29], [x + .3, .72, -13.71], .033);
  }
  for (const y of [.47, 1.95]) instance(rack, rack.count, 6.58, y, -13.25, 9.13, .095, .12);
  const booth = surface('#637173'), roof = surface('#323e44'), glass = lit('#776c54');
  mesh(scene, cube, booth, 26.7, 1.17, 14.28, 2.65, 2.31, 2.3);
  mesh(scene, cube, roof, 26.7, 2.38, 14.28, 3.05, .15, 2.68);
  mesh(scene, cube, glass, 26.7, 1.65, 15.44, 1.95, .63, .035);
  mesh(scene, cube, roof, 26.7, 1.65, 15.47, .065, .65, .045);
  mesh(scene, cube, lit('#dcab6d'), 26.7, 2.16, 15.51, .44, .1, .23);
  const road = batch(scene, cube, surface('#a59a75'), 12);
  for (let i = 0; i < 9; i++) instance(road, i, 22.4 + i * .51, .053, 15.8, .20, .025, 2.27);
}

function addQuay(scene) {
  const stone = surface('#323942');
  const stripe = surface('#ae8945');
  const iron = surface('#292e34', { metalness: .28 });
  const rail = surface('#6c7276', { metalness: .35 });
  const warm = lit('#efbc85');
  mesh(scene, cube, stone, 16, -.53, 1, 44, 1.04, 57);
  mesh(scene, cube, pavement(), 16, -.017, 1, 44, .068, 57);
  mesh(scene, cube, stripe, -5.77, .055, .15, .18, .038, 51.5);
  for (const x of LAND_RAIL) {
    mesh(scene, cube, iron, x, .04, 0, .42, .045, 49);
    mesh(scene, cube, rail, x, .076, 0, .11, .038, 49);
  }
  const markings = batch(scene, cube, stripe, 84);
  for (let i = 0; i < 18; i++) {
    const z = -23 + 2.7 * i;
    for (const x of [-2.55, -.87, 20.66]) instance(markings, markings.count, x, .045, z, .075, .019, 1.45);
    instance(markings, markings.count, -5.48, .045, z, .33, .019, .14, undefined, .52);
  }
  for (const z of [11.9, 16.45]) instance(markings, markings.count, 10.5, .048, z, 22.7, .02, .08);
  for (let i = 0; i < 10; i++) instance(markings, markings.count, 2.1 + i * 1.83, .05, 14.13, 1.1, .02, .075);
  const bollards = batch(scene, cylinder, iron, 24);
  for (let i = 0; i < 12; i++) {
    const z = -23 + i * 4.1;
    instance(bollards, bollards.count, -5.79, .22, z, .32, .42, .32);
    instance(bollards, bollards.count, -5.79, .43, z, .41, .12, .41);
  }
  const fenders = batch(scene, cube, iron, 18);
  for (let i = 0; i < 18; i++) instance(fenders, i, -6.005, -.33, -25 + i * 2.9, .38, .7, .79);
  for (const [x, z, height] of [[-.1, -17.8, 12.8], [19.2, -17.8, 13.8], [25.9, 13.1, 10.8]]) {
    mesh(scene, cylinder, iron, x, height / 2, z, .17, height, .17);
    mesh(scene, cube, stone, x, .19, z, .73, .38, .73);
    mesh(scene, cube, iron, x, height, z, 1.7, .22, .43);
    for (const side of [-1, 1]) {
      mesh(scene, cube, warm, x + side * .52, height - .12, z + .16, .56, .09, .23);
    }
    const halo = createGlow('#f9ae61', { size: 4.2, opacity: .19 });
    halo.position.set(x, height, z + .22);
    scene.add(halo);
    const lamp = new THREE.PointLight('#ffd5a3', 62, 22, 1.65);
    lamp.position.set(x, height - .3, z);
    scene.add(lamp);
  }
}

function addHorizon(scene) {
  const island = surface('#141d29'), concrete = surface('#33333c');
  mesh(scene, cube, island, -31, -1, -49, 23, 1.6, 9.2);
  mesh(scene, new THREE.CylinderGeometry(.54, 1, 1, 12), concrete, -32, 2.4, -47, 2.5, 5.4, 2.5);
  mesh(scene, cylinder, lit('#ffdfaa'), -32, 5.53, -47, 1.36, .55, 1.36);
  mesh(scene, new THREE.CylinderGeometry(0, .5, 1, 10), island, -32, 6.08, -47, 1.96, .96, 1.96);
  const buoys = batch(scene, cylinder, concrete, 12);
  const beacons = batch(scene, cube, lit('#ffffff'), 6);
  for (const [x, z, color] of [[-24, -23, '#83bcaa'], [-39, -38, '#d17b60'], [-16, -43, '#91ac8e']]) {
    instance(buoys, buoys.count, x, -.6, z, .91, .4, .91);
    instance(buoys, buoys.count, x, -.14, z, .18, .76, .18);
    instance(beacons, beacons.count, x, .28, z, .22, .17, .22, color);
  }
  const glow = createGlow('#f8db9b', { size: 5.7, opacity: .48 });
  glow.position.set(-32, 5.55, -47);
  scene.add(glow);
  const farLights = batch(scene, cube, lit('#b99572'), 36);
  for (let i = 0; i < 36; i++) {
    instance(farLights, i, -48 + i * 2.6, .82 + (i % 3) * .19, -64 + Math.sin(i * .3) * 7, .24, .13, .14);
  }
  mesh(scene, cube, island, 18, -.2, -30, 30, 1.2, 6);
  const shed = surface('#303d48'), window = lit('#c19c69');
  for (const [x, width] of [[8, 11], [24, 13]]) {
    mesh(scene, cube, shed, x, 2.6, -29.8, width, 4.9, 5);
    mesh(scene, cube, island, x, 5, -29.8, width + .5, .3, 5.4);
    const fenestration = batch(scene, cube, window, 8);
    for (let i = 0; i < 8; i++) instance(fenestration, i, x + (i - 3.5) * 1.1, 3.94, -27.29, .64, .24, .03);
  }
}

export function addDockProps(scene, cargo, container) {
  const water = addWater(scene);
  addHorizon(scene);
  addQuay(scene);
  addShip(scene, cargo, container);
  addStorage(scene, cargo, container);
  addLightPools(scene);
  return water;
}
