import { t } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../scene-kit.js';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { addPuddles, addStreetProps } from './props.js';

const cloth = ['#973e36', '#316e68', '#805329', '#503956', '#486779', '#834b38'];
const lantern = '#ff8450';

export function buildStreet(scene) {
  const timber = surface('#392a2e'), brass = surface('#ae623c', { metalness: .42 });
  const stone = batch(scene, new RoundedBoxGeometry(1, 1, 1, 1, .14), surface('#fff', { roughness: .46, metalness: .10 }), 490);
  mesh(scene, cube, surface('#2a2630'), 0, -.2, -15, 35, .35, 52);
  for (let row = 0; row < 42; row++) for (let col = 0; col < 11; col++) {
    const tone = 29 + (row * 19 + col * 13) % 17;
    instance(stone, row * 11 + col, (col - 5) * 1.43 + (row % 2) * .49, -.035, 12 - row * 1.12,
      1.59, .14, 1.23, 'rgb(' + tone + ',' + (tone + 2) + ',' + (tone + 9) + ')', (row % 3 - 1) * .028);
  }
  const shine = canvasTexture(128, 256, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h * .43, 0, w / 2, h * .43, h * .44);
    glow.addColorStop(0, '#ffd086'); glow.addColorStop(.35, '#ff78368c'); glow.addColorStop(1, '#e33f3800');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    for (let i = 0; i < 21; i++) {
      ctx.fillStyle = i % 4 ? '#fffd' : '#fff4';
      ctx.fillRect(0, i * 13, w, 11);
    }
  }).texture;
  const puddles = batch(scene, new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shine, transparent: true, opacity: .67, depthWrite: false, blending: THREE.AdditiveBlending }), 112);
  puddles.renderOrder = 2;
  const bulb = new THREE.SphereGeometry(1, 20, 14);
  const paper = canvasTexture(192, 128, (ctx, w, h) => {
    const wash = ctx.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, '#7d412d'); wash.addColorStop(.34, '#ffcf91');
    wash.addColorStop(.57, '#ffe2aa'); wash.addColorStop(1, '#965637');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#742d1844' : '#9e482440';
      ctx.fillRect(i * 12, 0, 2, h);
    }
  }).texture;
  const paperLight = new THREE.MeshBasicMaterial({ map: paper, color: '#fff' });
  const lights = batch(scene, bulb, paperLight, 210);
  const caps = batch(scene, new THREE.CylinderGeometry(1, 1, 1, 10), brass, 416);
  const flagShape = new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([-.5, .15, 0, .5, .15, 0, -.14, -.75, -.12], 3));
  flagShape.computeVertexNormals();
  const flags = batch(scene, flagShape, surface('#fff', { side: THREE.DoubleSide }), 216);
  const wires = [];
  for (let lane = 0; lane < 12; lane++) {
    const z = 7 - lane * 3.7;
    for (let i = 0; i < 21; i++) {
      const t = i / 20;
      const x = -7.7 + 15.4 * t, y = 7.65 - 2 * t * (1 - t) * 2.4, depth = z + (t - .5) * (lane % 2 ? 3.3 : -3.3);
      if (i < 20) {
        const next = (i + 1) / 20;
        wires.push(x, y, depth, x + .77, 7.65 - 4.8 * next * (1 - next), depth + (lane % 2 ? .165 : -.165));
      }
      if (i % 3 === 1) {
        instance(lights, lights.count, x, y - .26, depth, .18, .28, .18, lane % 3 === 0 ? '#ffbc66' : lantern);
        instance(caps, caps.count, x, y, depth, .11, .07, .11);
        instance(caps, caps.count, x, y - .55, depth, .11, .07, .11);
        if (lane % 2 === 0) instance(puddles, puddles.count, x, .048, depth + 1.3, .63, 1, 2.35);
      } else if (i > 0 && i < 20) {
        instance(flags, flags.count, x, y - .1, depth, .48, .46, .48, cloth[(lane + i) % cloth.length], .34 + t * .5);
      }
    }
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute(wires, 3)), new THREE.LineBasicMaterial({ color: '#84726d' })));

  const backs = batch(scene, cube, surface('#fff'), 100);
  const windows = batch(scene, cube, lit('#fff'), 90);
  const trims = batch(scene, cube, timber, 100);
  const roofSlats = batch(scene, cube, surface('#63404b'), 220);
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
    const x = side * 7.2, z = 7 - i * 4.6, h = 6.8 + (i % 4) * 1.05;
    instance(backs, backs.count, x, h / 2, z, 1.4, h, 4.55, ['#473542', '#3b4046', '#60404b'][i % 3]);
    for (let k = -1; k <= 1; k++) {
      instance(windows, windows.count, x - side * .72, h - 2.1, z + k * 1.18, .05, 1.25, .66, i % 3 ? '#a46a45' : '#638691');
      instance(trims, trims.count, x - side * .77, h - 2.1, z + k * 1.18, .12, .085, .76);
    }
    instance(trims, trims.count, x - side * .18, 5.9, z, 2.08, .21, 4.6);
    for (let k = 0; k < 10; k++) instance(roofSlats, roofSlats.count, x - side * .35, h + .17, z + (k - 4.5) * .45, 2.22, .41, .25);
  }
  const gate = new THREE.Group();
  gate.position.z = -27;
  gate.scale.y = 1.41;
  scene.add(gate);
  for (const side of [-1, 1]) {
    mesh(gate, cube, surface('#763c34'), side * 4.6, 3.4, 0, .76, 6.8, .73);
    mesh(gate, cube, brass, side * 4.6, .43, 0, 1.3, .84, 1.3);
    mesh(gate, cube, brass, side * 4.6, 6.3, 0, 1.25, .3, 1);
  }
  mesh(gate, cube, timber, 0, 5.9, 0, 10.5, .6, .60);
  mesh(gate, cube, surface('#923e39'), 0, 7.04, 0, 12.1, .46, 1.7);
  const eaves = batch(gate, new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2), brass, 47);
  for (let i = 0; i < 47; i++) {
    const x = (i - 23) * .25;
    instance(eaves, i, x, 7.34 + .42 * (x / 6) ** 6, .055, .16, .16, 1.9);
  }
  const gateSign = sign(gate, 8.8, 1.65, 0, 6.3, .56, { size: 88 });
  gateSign.paint(() => t('citySignBazaar'));

  const stalls = new THREE.Group();
  scene.add(stalls);
  const parts = [
    { geometry: cube, material: surface('#fff'), capacity: 680 },
    { geometry: bulb, material: paperLight, capacity: 177 },
    { geometry: new THREE.CylinderGeometry(1, 1, 1, 12), material: surface('#fff'), capacity: 139 },
  ];
  for (const part of parts) part.object = batch(stalls, part.geometry, part.material, part.capacity);

  function fixtures(x, y, z, i, heat, pulse) {
    const [frames, lamps, jars] = parts.map(part => part.object);
    const box = (a, b, c, w, h, d, tint, tilt) =>
      instance(frames, frames.count, x + a, y + b, z + c, w, h, d, tint, 0, tilt);
    const trim = cloth[i % cloth.length];
    const pole = '#513631';
    box(0, .11, 0, 2.7, .22, 2.33, pole);
    box(0, 1.03, .17, 2.68, .15, 1.38, '#a66e48');
    box(0, .56, .53, 2.53, .87, .76, i % 3 ? '#684935' : '#563946');
    box(0, 1.26, -.92, 2.59, 2.26, .12, '#312929');
    for (const dx of [-1.29, 1.29]) for (const dz of [-.94, .96]) box(dx, 1.55, dz, .11, 3.08, .13, pole);
    for (let k = 0; k < 10; k++) {
      box((k - 4.5) * .30, 3.09, 0, .305, .08, 2.47, k % 3 ? trim : '#c88d59',
        (k < 5 ? 1 : -1) * .06);
      box((k - 4.5) * .30, 2.91 - (k % 2) * .09, 1.25, .29, .35, .08, k % 3 ? trim : '#d0a479');
    }
    for (const dx of [-1.14, 1.14]) {
      box(dx, .34, 1.2, .45, .55, .43, '#8e623d');
      box(dx, .57, 1.2, .48, .08, .45, '#b08352');
      box(dx, .3, 1.43, .45, .1, .035, '#523931');
    }
    for (let j = 0; j < 6; j++) {
      const x0 = x + (j - 2.5) * .34;
      const tint = ['#be7645', '#d0ab67', '#82a197'][j % 3];
      instance(jars, jars.count, x0, y + 1.23, z + .3 + (j % 2) * .27, .115, .28, .115, tint);
    }
    for (let k = 0; k < 7; k++) {
      const power = .34 + .3 * Math.log2(1 + heat) + pulse * 1.8;
      const tint = new THREE.Color(pulse ? '#ffe091' : lantern).multiplyScalar(power);
      instance(lamps, lamps.count, x + (k - 3) * .38, y + 2 - .08 * Math.sin(k / 6 * Math.PI), z + 1.31,
        .125, .19, .13, tint);
    }
  }
  const white = new THREE.Color('#fff');
  for (let i = 0; i < puddles.count; i++) puddles.setColorAt(i, white);
  addStreetProps(scene);
  addPuddles(scene, (x, z, w, d) =>
    instance(puddles, puddles.count, x, .049, z, w, 1, d, '#d5a383'));
  const fixedPuddles = puddles.count;
  function reflections(x, y, z, heat, pulse) {
    if (y < -.3) return;
    const tint = new THREE.Color('#fff').multiplyScalar(.70 + .16 * Math.log2(1 + heat) + pulse);
    for (let k = 0; k < 3; k++) instance(puddles, puddles.count,
      x + (k - 1) * .49, .052, z + 2.46, .53, 1, 2.83, tint);
  }
  return { parts, gateSign, fixtures, reflections, hanging: [lights, caps, flags], resetReflections() {
    puddles.count = fixedPuddles;
  } };
}
