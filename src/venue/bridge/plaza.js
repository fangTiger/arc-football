import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lang, t } from '../../world/i18n-city.js';
import { waterMaterial } from '../../world/water.js';
import { canvasTexture } from '../scene-kit.js';
import { addApproach, riverBoats } from './props.js';
import { chainName, drawRoutes, inboundColor, outboundColor } from './routes.js';

const { Vector3, MathUtils } = THREE;
export const laneX = [-16, -9.6, -3.2, 3.2, 9.6, 16, 22.4];
export const cityEdge = 72, islandEdge = -170;
export const rampZ = direction => direction === 'in' ? 11 : -12;
import { asphaltMaterial, lightDecals } from './lighting.js';
import { SAME_CHAIN } from './traffic.js';

function standard(color, metalness = .18, roughness = .69) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}
function lamp(color, boost = 1.7) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost) });
}

function placard(parent, x, y, z, w, h, width = 512, height = 128) {
  const { texture, redraw } = canvasTexture(width, height);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: texture, side: THREE.DoubleSide, color: 0xffffff,
  }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return { mesh, redraw };
}

function nightSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new THREE.Color('#071528') },
      horizon: { value: new THREE.Color('#304961') },
    },
    vertexShader: `varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `uniform vec3 zenith, horizon;
      varying vec3 vRay;
      void main() {
        vec3 ray = normalize(vRay);
        float haze = exp(-7.5 * abs(ray.y + .035));
        float glow = pow(max(0., dot(ray, normalize(vec3(-.6, 0., -1.)))), 7.);
        gl_FragColor = vec4(mix(zenith, horizon, haze * (.48 + .43 * glow)), 1.);
      }`,
  }));
  sky.renderOrder = -5;
  scene.add(sky);
}

function signText(ctx, w, h, text, color) {
  ctx.fillStyle = '#0b1b26';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.floor(h * .48)}px system-ui`;
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2, w - 22);
}

function reflections(scene, points) {
  const { texture } = canvasTexture(64, 256, (ctx, w, h) => {
    const random = rng(812);
    for (let y = 0; y < h; y += 3 + random() * 4) {
      const r = (13 + random() * 16) * (1 - .67 * y / h);
      const g = ctx.createLinearGradient(w / 2 - r, 0, w / 2 + r, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(.5, `rgba(255,255,255,${(.19 + random() * .30) * (1 - y / h) ** 1.4})`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, 2 + random() * 2);
    }
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false,
      opacity: .51, blending: THREE.AdditiveBlending }), points.length);
  const actor = new THREE.Object3D();
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  points.forEach(({ color }, i) => mesh.setColorAt(i, new THREE.Color(color)));
  scene.add(mesh);
  return (camera, time) => {
    points.forEach(({ x, y, z, width, length }, i) => {
      const angle = Math.atan2(camera.position.x - x, camera.position.z - z);
      actor.rotation.y = angle;
      actor.position.set(x + Math.sin(angle) * length / 2, y, z + Math.cos(angle) * length / 2);
      actor.scale.set(width * (1 + .10 * Math.sin(time * 1.35 + i)), 1,
        length * (1 + .035 * Math.sin(time * .9 + i)));
      actor.updateMatrix();
      mesh.setMatrixAt(i, actor.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export function buildPlaza(scene) {
  nightSky(scene);
  const cube = new THREE.BoxGeometry(1, 1, 1), actor = new THREE.Object3D();
  const metal = standard('#26394a', .55), pillar = standard('#7c92a3', .34);
  const asphalt = asphaltMaterial(), curb = standard('#344856');
  const amber = lamp('#ffb676'), teal = lamp('#86f0de'), white = lamp('#d9f5ff', 2.5);
  const armMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .46 });
  const hazard = lamp('#ea754b', 1.1), dark = standard('#111c26');
  const glows = [], boards = [], arms = [], signals = [], signs = [];
  const rounded = new RoundedBoxGeometry(1, 1, 1, 3, .12);
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 14);
  const head = new THREE.SphereGeometry(.5, 12, 8);
  const glass = new THREE.MeshStandardMaterial({ color: '#82b0b6', transparent: true,
    opacity: .18, metalness: .14, roughness: .18, depthWrite: false });
  const boothPaint = standard('#bcc1bc', .45, .42);
  const warning = standard('#eebd37', .2, .43);
  const warm = lamp('#ffcb92', 1.3), shade = new THREE.MeshBasicMaterial({ color: '#1d2326' });
  const green = lamp('#4deb9a', 1.45), red = lamp('#f04437', 1.32);
  const floorLights = lightDecals(scene, 160);
  const paint = new THREE.MeshStandardMaterial({ color: '#b6b7a3', emissive: '#9b947d',
    emissiveIntensity: .19, roughness: .29 });
  const materialBatches = new Map();
  function batch(geo, mat, x, y, z, w, h, d, yaw = 0, roll = 0) {
    if (!materialBatches.has(geo)) materialBatches.set(geo, new Map());
    const batches = materialBatches.get(geo);
    if (!batches.has(mat)) batches.set(mat, []);
    actor.position.set(x, y, z);
    actor.rotation.set(0, yaw, roll);
    actor.scale.set(w, h, d);
    actor.updateMatrix();
    batches.get(mat).push(actor.matrix.clone());
  }
  const box = (mat, ...args) => batch(cube, mat, ...args);
  addApproach(batch, box, floorLights, laneX, { metal, pillar, curb, paint });

  box(asphalt, 0, -.47, -55, 39.2, .9, 270);
  box(asphalt, 22.4, -.47, 7, 6.25, .9, 135);
  box(curb, -25, -.46, 12, 13.5, .86, 65);
  box(curb, 26, -.55, 12, .65, 1, 105);
  for (const side of [-1, 1]) {
    box(asphalt, side * 22, -.46, side < 0 ? 21 : -23, 9, .91, 30, side < 0 ? -.62 : .55);
    box(curb, side * 19.5, .14, -77, .3, .38, 147);
    box(pillar, side * 19.5, .86, -76, .12, .1, 147);
    for (let z = -147; z < -8; z += 6.5) {
      box(metal, side * 19.5, .55, z, .12, 1.13, .12);
      box(side < 0 ? teal : amber, side * 19.36, .46, z, .15, .10, .25);
    }
    for (let z = -148; z < -8; z += 18) {
      box(pillar, side * 19.5, 2.61, z, .17, 5.26, .17);
      box(metal, side * 18.8, 5.19, z, 1.58, .15, .21);
      box(amber, side * 18.05, 5.08, z, .39, .12, .24);
      floorLights.add(side * 17.6, .025, z, 7, 10, 0, '#efa778', .18);
    }
    for (let z = -151; z < -12; z += 5.2) {
      box(teal, side * 19.54, .92, z, .16, .16, .32);
      if (Math.round((z + 151) / 5.2) % 3 === 0) {
        glows.push({ x: side * 22, y: -5.88, z, width: 2.7, length: 17, color: '#7dafac' });
      }
    }
  }
  for (let i = 0; i <= 7; i++) {
    const x = (i - 3) * 6.4;
    for (let z = i === 7 ? -53 : -166; z < 71; z += 6.2) box(paint, x, .007, z, .115, .015, 5.95);
  }
  // 顶棚钢梁、立柱、斜撑及下沿灯带沿六个收费口连成一体。
  box(metal, 0, 7.27, -2.8, 39.8, .40, 11.1);
  box(metal, 0, 6.73, 2.64, 39.8, 1.03, .46);
  box(metal, 0, 6.76, -8.23, 39.8, .91, .45);
  box(white, 0, 6.19, 2.9, 39.55, .075, .12);
  box(white, 0, 6.23, -8.46, 39.55, .08, .11);
  for (let x = -19.2; x <= 19.3; x += 1.28) {
    box(pillar, x, 6.73, 2.894, .038, .99, .018);
    box(metal, x, 7.52, -2.8, .11, .1, 10.8);
  }
  for (const x of [-19.3, -6.4, 6.4, 19.3]) for (const z of [-6.8, 1.7]) {
    box(pillar, x, 3.13, z, .43, 6.28, .46);
    box(curb, x, .31, z, .71, .62, .73);
    box(metal, x + .7, 5.68, z, .18, 1.83, .27, 0, -.83);
  }
  const title = placard(scene, 0, 7.19, 3.01, 19.2, 2.45, 2048, 256);
  const redrawTitle = () => title.redraw((ctx, w, h) => {
    ctx.fillStyle = '#14212a'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bda980'; ctx.fillRect(12, h - 7, w - 24, 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5ead5'; ctx.font = '800 128px system-ui';
    ctx.letterSpacing = '23px';
    ctx.fillText(lang() === 'zh' ? '跨链桥收费站' : 'CROSS-CHAIN TOLL', w / 2, 144, w - 96);
    ctx.font = '700 61px system-ui';
    ctx.letterSpacing = '12px';
    if (lang() === 'zh') ctx.fillText('CROSS-CHAIN TOLL', w / 2, 220);
  });

  for (let i = 0; i < laneX.length; i++) {
    const x = laneX[i], local = i === 6;
    const staffed = i > 0 && i < 5;
    box(curb, x, .12, -.7, 1.31, .24, 6.9);
    batch(rounded, boothPaint, x, staffed ? .53 : .83, -.9, 1.16, staffed ? .58 : 1.22, 2.55);
    batch(rounded, metal, x, 2.62, -.9, 1.34, .30, 2.83);
    box(warm, x, 2.44, -.9, .98, .07, 2.28);
    box(warm, x, 1.96, -2.08, .89, .92, .04);
    for (const side of [-1, 1]) {
      box(glass, x + side * .55, 1.93, -.9, .04, 1.03, 2.45);
      for (const z of [-2.13, -.88, .36]) box(metal, x + side * .56, 1.94, z, .10, 1.10, .08);
    }
    box(glass, x, 1.93, .36, 1.12, 1.03, .035);
    if (staffed) box(glass, x, 1.09, .36, 1.12, .65, .035);
    else {
      batch(rounded, shade, x, 1.65, -.84, .61, .62, .33);
      batch(head, shade, x, 2.04, -.80, .30, .34, .30);
    }
    for (const z of [-4.01, 2.65]) {
      batch(rounded, warning, x, .43, z, 1.12, .48, .70);
      for (let stripe = -1; stripe <= 1; stripe++) box(dark, x + stripe * .28, .43, z + .353, .13, .42, .02, 0, -.32);
      for (const side of [-1, 1]) {
        batch(cylinder, warning, x + side * .47, .61, z, .16, .98, .16);
        batch(cylinder, dark, x + side * .47, .77, z, .166, .15, .166);
      }
    }
    const number = placard(scene, x, staffed ? .55 : 2.94, staffed ? .41 : .55, .65, staffed ? .31 : .47, 128, 96);
    number.redraw((g, w, h) => signText(g, w, h, String(i + 1).padStart(2, '0'), '#eadabd'));

    for (const side of [-1, 1]) {
      const inbound = side === -1, z = inbound ? -3.8 : 3.8;
      const stream = i * 2 + Number(!inbound);
      const lightX = x + side * .95;
      const signal = new THREE.Mesh(cylinder, red);
      signal.rotation.x = Math.PI / 2;
      signal.position.set(lightX, 2.95, .64);
      signal.scale.set(.29, .12, .29);
      scene.add(signal);
      box(dark, lightX, 2.95, .54, .45, .48, .22);
      signals[stream] = { signal, red, green };
      const carX = x + side * 1.77;
      box(paint, carX, .012, z, 2.50, .018, .19);
      for (let bump = 0; bump < 2; bump++) {
        const zz = z + side * (2 + bump * 1.25);
        batch(rounded, dark, carX, .015, zz, 2.46, .085, .31);
        for (const dx of [-.92, -.30, .30, .92]) box(warning, carX + dx, .058, zz, .27, .015, .22);
      }
      const pivot = new THREE.Group();
      pivot.position.set(x + side * .50, 1.05, inbound ? -.13 : 1.13);
      pivot.rotation.y = inbound ? Math.PI : 0;
      scene.add(pivot);
      // 道闸的红白段合并成一根带顶点色的杆。
      const barParts = Array.from({ length: 8 }, (_, segment) => {
        const geo = cube.clone().scale(.343, .085, .10).translate(.172 + segment * .34, 0, 0);
        const color = new THREE.Color(segment % 2 ? '#f1e7d1' : '#ed6336');
        geo.setAttribute('color', new THREE.Float32BufferAttribute(
          Array.from({ length: geo.attributes.position.count }, () => color.toArray()).flat(), 3));
        return geo;
      });
      const armGeo = mergeGeometries(barParts);
      barParts.forEach(geo => geo.dispose());
      pivot.add(new THREE.Mesh(armGeo, armMaterial));
      arms[stream] = pivot;
      for (const zz of [1.95, -3.65, -7.55]) {
        if (!local) {
          batch(cylinder, metal, carX, 6.12, zz, .46, .17, .46);
          batch(cylinder, white, carX, 6.019, zz, .32, .075, .32);
        }
        floorLights.add(carX, .026, zz + 1.3, 4.4, 6.1, 0, '#ffe3b7', local ? .15 : .34);
      }
      floorLights.add(carX, .029, 5.8, 1.6, 9.4, 0, local ? '#cdb182' : '#62b5a9', .26);
    }

    if (local) {
      box(pillar, x + 3.0, 2.8, -2.8, .22, 5.6, .23);
      box(metal, x, 5.60, -2.8, 6.25, .27, .52);
    }
    box(metal, x, 5.55, 2.78, 6.24, 1.07, .32);
    boards.push(placard(scene, x, 5.54, 2.96, 6.16, 1.02, 1024, 176));
  }
  floorLights.end();
  for (const [x, z, rotation, y] of [[-21.2, 12, -.13, 1.45], [24, -16, .16, 3.22]]) {
    box(pillar, x - 2.3, y / 2, z, .12, y, .12);
    box(pillar, x + 2.3, y / 2, z, .12, y, .12);
    const sign = placard(scene, x, y, z, 5.4, 1.03, 1024, 160);
    sign.mesh.rotation.y = rotation;
    signs.push([sign, 'bridgeRamp', outboundColor]);
  }

  // 控制室正面与侧面采用独立玻璃，透过玻璃仍能读到航线屏。
  const roomX = -24.5, roomZ = .6;
  box(curb, roomX, .23, roomZ, 12.7, .47, 10.1);
  box(metal, roomX, 5.95, roomZ, 13.3, .47, 10.4);
  box(teal, roomX, 5.70, roomZ + 5.05, 13.2, .07, .10);
  box(dark, roomX, 3, roomZ - 4.92, 12.7, 5.65, .17);
  box(glass, roomX, 3, roomZ + 4.91, 12.6, 5.53, .05);
  box(glass, roomX + 6.32, 3, roomZ, .065, 5.53, 9.82);
  for (const x of [-6.28, -2.12, 2.12, 6.28]) box(pillar, roomX + x, 3.01, roomZ + 4.94, .11, 5.57, .16);
  box(pillar, roomX + 6.31, 3.0, roomZ - 4.91, .18, 5.55, .17);
  box(metal, roomX + 2.7, 1.43, roomZ + 1.92, 4.8, .16, 1.3);
  box(curb, roomX + 2.7, .82, roomZ + 1.92, 3.9, 1.2, .88);
  box(teal, roomX + 3.9, 1.84, roomZ + 1.45, .77, .45, .075);
  const routeBoard = placard(scene, roomX + .7, 3.37, roomZ + .35, 11.9, 3.83, 1024, 512);
  routeBoard.mesh.rotation.y = .34;
  signs.push([placard(scene, roomX, 5.65, roomZ + 5.22, 8.60, .56, 1024, 96), 'bridgeControl', inboundColor]);
  const cables = [], cableLights = [];
  const beaconMaterial = lamp('#541e24', 1);
  const beaconOn = new THREE.Color('#ff3932').multiplyScalar(2.7);
  const beaconOff = new THREE.Color('#541e24');
  let beacon = false;
  for (const [z, top] of [[-55, 24], [-110, 28]]) {
    for (const side of [-1, 1]) {
      box(pillar, side * 19.38, (top - 6) / 2, z, 1.65, top + 6, 2.18);
      box(teal, side * 19.38, top * .55, z + 1.112, .32, top * .91, .085);
      box(hazard, side * 19.38, top + .18, z, .54, .36, .52);
      if (side === (z === -55 ? -1 : 1)) {
        box(beaconMaterial, side * 19.38, top + .49, z, .35, .26, .35);
      }
      box(curb, side * 19.38, -3.4, z, 3.3, 5.1, 3.8);
      for (const direction of [-1, 1]) for (let i = 1; i <= 7; i++) {
        const y = top - i * .57, anchorZ = z + direction * i * 5.15;
        cables.push(side * 19.38, y, z, side * 19.45, .72, anchorZ);
        cableLights.push(side * 19.38, y - .34, z + direction * .44,
          side * 19.45, 1.22, anchorZ - direction * .51);
      }
    }
    box(pillar, 0, top - 5, z, 39.3, .9, 1.42);
    box(teal, 0, top - 5.48, z + .72, 38.6, .09, .07);
  }
  const wire = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cables, 3)),
    new THREE.LineBasicMaterial({ color: '#627c90', transparent: true, opacity: .71 }));
  scene.add(wire);
  scene.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cableLights, 3)),
    new THREE.LineBasicMaterial({ color: '#9ac6c9', transparent: true, opacity: .34, depthWrite: false })));

  const island = new THREE.Mesh(new THREE.CylinderGeometry(1, .94, 4.1, 64), dark);
  island.scale.set(116, 1, 41);
  island.position.set(-5, -3.5, -208);
  scene.add(island);
  const random = rng(113);
  // 对岸使用与城市地图相同的三处分布，桥头留出进城道路。
  for (const [centerX, centerZ, spread, tower] of [[-67, -197, 29, 22], [28, -212, 35, 35], [79, -202, 21, 17]]) {
    for (let i = 0; i < 38; i++) {
      const x = centerX + (random() + random() - 1) * spread;
      const z = centerZ + (random() - .50) * 32;
      const w = 2.6 + random() * 5.1, d = 2.8 + random() * 4.7;
      const h = 4 + Math.pow(random(), 2.2) * tower;
      box(i % 3 === 0 ? metal : dark, x, h / 2 - 1, z, w, h, d);
      box(dark, x, h - .68, z, w * .74, .69, d * .81);
      const cols = Math.floor(w / .88), floors = Math.floor(h / 1.26);
      for (let row = 1; row < floors; row++) for (let col = 0; col < cols; col++) {
        if (random() < .50) continue;
        box(random() < .77 ? warm : teal, x + (col - (cols - 1) / 2) * .87,
          row * 1.26, z + d / 2 + .02, .40, .46, .035);
      }
      if (i % 2 === 0) {
        const nearShore = -166 + random() * 6, length = 24 + random() * 18;
        if (i % 4 === 0) glows.push({ x, y: -5.87, z: nearShore, width: 3.6,
          length, color: i % 3 ? '#cc986f' : '#68a1a6' });
      }
    }
  }
  const distant = new THREE.MeshBasicMaterial({ color: '#202e40', fog: false });
  const farRandom = rng(604);
  for (let x = -136; x < 141; x += 4.5 + farRandom() * 5.5) {
    const h = 9 + farRandom() ** 1.3 * 34;
    box(distant, x, h / 2 - 4, -255 - farRandom() * 23, 3.3 + farRandom() * 5, h, 5 + farRandom() * 5);
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(760, 760).rotateX(-Math.PI / 2),
    waterMaterial('#36536d', 26));
  sea.position.set(0, -5.92, -140);
  scene.add(sea);
  const aimReflections = reflections(scene, glows);
  const updateBoats = riverBoats(scene, sea.position.y);
  const ambient = new THREE.HemisphereLight('#c0dce7', '#343143', 1.8);
  const moon = new THREE.DirectionalLight('#bedbfc', 1.5);
  moon.position.set(-15, 35, 17);
  scene.add(ambient, moon);
  for (const [color, at, strength] of [['#d9e7e3', [-12, 5.8, 3], 46], ['#ffe2bc', [12, 5.8, 3], 53],
    ['#83e8d7', [roomX + 2, 4.7, roomZ + 2], 34]]) {
    const glow = new THREE.PointLight(color, strength, 26, 1.65);
    glow.position.set(...at);
    scene.add(glow);
  }
  for (const [geometry, batches] of materialBatches) for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    scene.add(mesh);
  }

  let lastLayout, lastRoutes, lastTrips, lastWaiting, flip = 1, drawn = false;
  function redrawSigns() {
    redrawTitle();
    signs.forEach(([sign, key, color]) => sign.redraw((g, w, h) => {
      signText(g, w, h, (key === 'bridgeRamp' ? '↱  ' : '') + t(key), color);
    }));
    lastLayout = lastRoutes = lastTrips = undefined;
    drawn = false;
  }
  redrawSigns();

  function updateSigns(state, dt, waiting) {
    const lanes = state?.lanes ?? [], key = lanes.join(',');
    if (lastLayout !== key) {
      flip = lastLayout == null || (lastWaiting && !waiting) ? 1 : 0;
      lastLayout = key;
      drawn = false;
    }
    flip = Math.min(1, flip + dt * 2.4);
    const changedTrips = lastTrips !== state?.laneTrips;
    if (flip >= .5 && (!drawn || changedTrips || lastWaiting !== waiting)) {
      boards.forEach(({ redraw }, index) => redraw((ctx, w, h) => {
        const domain = index === 6 ? SAME_CHAIN : index === 5 ? 'other' : lanes[index];
        const name = domain === 'other' ? t('bridgeOther') : domain == null ? '—' : chainName(domain);
        const color = index === 6 ? outboundColor : '#e5f0da';
        ctx.fillStyle = '#15262a'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#81948a'; ctx.lineWidth = 4; ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '750 91px system-ui'; ctx.fillStyle = color;
        ctx.fillText(name + '  ↔', w / 2, 57, w - 40);
        ctx.font = '600 55px system-ui'; ctx.fillStyle = '#d2dbce';
        ctx.fillText(waiting || t('bridgeTrips') + ' ' + (state?.laneTrips?.[domain] ?? 0), w / 2, 132, w - 40);
      }));
      lastTrips = state?.laneTrips;
      lastWaiting = waiting;
      drawn = true;
    }
    for (const { mesh } of boards) {
      mesh.rotation.x = flip < .5 ? Math.PI * flip : Math.PI * (flip - 1);
    }
    const routes = state?.routes;
    if (routes !== lastRoutes || lastRoutes === undefined) {
      routeBoard.redraw((ctx, width, height) => drawRoutes(ctx, { width, height }, routes ?? []));
      lastRoutes = routes ?? null;
    }
  }
  return { arms, signals, updateSigns, redrawSigns, canopy: white, signFlip: () => flip,
    beacon: () => beacon,
    updateNight(camera, time, now) {
      aimReflections(camera, time);
      updateBoats(time);
      beacon = now % 1500 < 300;
      beaconMaterial.color.copy(beacon ? beaconOn : beaconOff);
    },
    disposeSignals() {
      // 未被任何信号灯引用的材质不会经过场景遍历。
      for (const material of [red, green]) {
        if (!signals.some(({ signal }) => signal.material === material)) material.dispose();
      }
    },
  };
}
