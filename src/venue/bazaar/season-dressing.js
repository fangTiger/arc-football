import * as THREE from 'three';
import { lang } from '../../world/i18n-city.js';
import { cranberry, dressSolids, evergreen, pine, warm, wreath } from '../../season/xmas/dress-geometry.js';
import { getSeasonState } from '../../season/state.js';
import { buildMarketCabins, christmasMarketName, marketSign } from '../../season/xmas/market-geometry.js';
import { batch, cube, disposeMarket, instance, mesh, sparkField, surface } from '../market-scene.js';

function steamField(root) {
  const capacity = 320;
  const positions = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  const born = new THREE.BufferAttribute(new Float32Array(capacity).fill(-10000), 1);
  const geometry = new THREE.BufferGeometry().setAttribute('position', positions).setAttribute('born', born);
  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute float born;
      varying float alpha;
      void main() {
        float age = time - born;
        alpha = smoothstep(0., .24, age) * (1. - smoothstep(.35, 2.6, age));
        vec3 p = position + vec3(.29 * sin(age * 2.7 + position.z) * age, age * .68, age * .2);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = alpha > 0. ? projectionMatrix * mv : vec4(2., 2., 2., 1.);
        gl_PointSize = clamp((120. + 320. * age) / -mv.z, 2., 50.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        vec2 p = gl_PointCoord - .5;
        float cloud = 1. - smoothstep(.04, .25, dot(p, p));
        gl_FragColor = vec4(.60, .79, .90, .38 * alpha * cloud * cloud);
      }`,
  });
  const plume = new THREE.Points(geometry, material);
  plume.frustumCulled = false;
  root.add(plume);
  let cursor = 0;
  return {
    emit(x, y, z, start) {
      const slot = cursor++ % capacity;
      born.setX(slot, start);
      positions.setXYZ(slot, x, y, z);
      born.needsUpdate = positions.needsUpdate = true;
    },
    update(seconds) { time.value = seconds; },
  };
}

function marketLights(root) {
  const garland = dressSolids(), palette = ['#ffe1b8', '#ffca88', warm];
  const bulbs = batch(root, new THREE.OctahedronGeometry(), new THREE.MeshBasicMaterial({ color: '#fff' }), 450);
  const add = ([x, y, z], r, tint) => instance(bulbs, bulbs.count, x, y, z, r, r * 1.4, r, tint);
  for (let lane = 0; lane < 12; lane++) {
    const depth = 7 - lane * 3.7;
    const at = t => [-7.7 + 15.4 * t, 7.65 - 4.8 * t * (1 - t), depth + (t - .5) * (lane % 2 ? 3.3 : -3.3)];
    for (let i = 0; i <= 28; i++) {
      const [x, y, z] = at(i / 28);
      add([x, y - .15, z], .077 + (i % 5 === 2 ? .038 : 0), palette[i % palette.length]);
      if (lane % 2 === 0) {
        garland.piece('round', [x, y + .01, z], [.36, .12 + .04 * (i % 2), .16], i % 2 ? pine : evergreen);
        if (i % 5 === 1) garland.piece('round', [x, y, z + .14], [.09, .07, .10], cranberry);
      }
    }
    if (lane % 2 === 0) {
      const [x, y, z] = at(.5);
      wreath(garland, add, (u, v, w) => [x + u, y - .53 + v, z + w], .47);
    }
  }
  garland.mount(root);
  return bulbs.count;
}

export function mountMarketDressing({ interior }) {
  const root = new THREE.Group();
  root.name = 'christmas-market-interior';
  interior.scene.add(root);

  const hangingLights = marketLights(root);
  const cabins = buildMarketCabins(root, 17);
  const steam = steamField(root), embers = sparkField(root, 768);
  const mugs = batch(root, new THREE.CylinderGeometry(.071, .056, .13, 9), surface('#b38c6e'), 40);
  const scarves = batch(root, cube, surface('#fff'), 80);
  const ribbon = batch(root, cube, surface('#a53247', { emissive: '#4a1321', emissiveIntensity: .3 }), 34);
  marketSign(root, 0, 8.883, -26.42, 8.8, 2.33, christmasMarketName, 81);
  for (const side of [-1, 1]) {
    const x = side * 5.05, z = side === 1 ? 9 : 9.8;
    const trim = surface('#734b31', { emissive: '#351f19', emissiveIntensity: .35 });
    mesh(root, cube, trim, x, .56, z, 1.18, 1.12, .66);
    mesh(root, cube, trim, x, 1.15, z, 1.30, .12, .83);
    const copper = surface('#b1694d', { metalness: .45, roughness: .46 });
    mesh(root, new THREE.CylinderGeometry(.32, .24, .36, 12), copper, x, 1.40, z);
    if (side < 0) mesh(root, new THREE.SphereGeometry(.32, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      copper, x, 1.55, z, 1, .43, 1);
    marketSign(root, x, 1.99, z + .4, 1.84, .54,
      () => side < 0 ? lang() === 'zh' ? '热红酒' : 'Glühwein' : lang() === 'zh' ? '烤栗子' : 'Roast Chestnuts');
  }
  let stalls = 0, steamCount = 0, emberCount = 0;
  const cut = new Map();
  const prop = new THREE.Vector3();
  const dressing = {
    title: christmasMarketName,
    newStall: () => lang() === 'zh' ? '新摊开张' : 'Neu! / New stall',
    clearCabins() { cabins.clear(); stalls = ribbon.count = 0; },
    cabin(stall, now, pulse) {
      const { x, y, z, rank, row } = stall;
      const date = getSeasonState().date;
      const eve = date.getMonth() === 11 && date.getDate() === 24 && date.getHours() < 18;
      cabins.put(x, y, z, 1, 0, rank, row?.brightness ?? 0, eve, pulse);
      stalls++;
      const age = now - (cut.get(row?.pool) ?? -Infinity);
      if (!(age < 2000)) return;
      const u = THREE.MathUtils.smoothstep(age, 150, 2000);
      for (const side of [-1, 1]) {
        instance(ribbon, ribbon.count, x + side * (.58 + .57 * u), y + 1.54 - u * .22, z + 1.23,
          1.16 - 1.03 * u, .07, .045, undefined, 0, -side * .55 * u);
      }
    },
    trade(trade, stall, seed, start) {
      if (trade.opened) {
        if (cut.size >= 17) cut.delete(cut.keys().next().value);
        cut.set(trade.pool, Date.now());
      }
      const x = stall.to[0] - .40, z = stall.to[1] + .60;
      if (trade.direction === 'sell') {
        steamCount++;
        for (let i = 0; i < 4; i++) steam.emit(x + (i - 1.5) * .075, 1.48, z, start + i * .12);
      } else if (trade.direction === 'buy') {
        emberCount++;
        for (let i = 0; i < 4; i++) embers.emit([x + i * .11, 1.12, z],
          [(seed % 13 - 6) * .08 + i * .06, 1.03 + (i * 3 % 5) * .24, .17], '#ffad5b', start + i * .04);
      }
    },
    update(ms) {
      steam.update(ms / 1000);
      embers.update(ms);
      mugs.count = scarves.count = 0;
    },
    dressVisitor(actor, seed, index) {
      const scarf = ['#9a5360', '#aa8256', '#466d69'][seed % 3];
      prop.setFromMatrixPosition(actor.hand.matrixWorld);
      instance(mugs, index, prop.x, prop.y + .065, prop.z, .84, .93, .84);
      prop.set(0, 1.48, 0).applyMatrix4(actor.root.matrixWorld);
      instance(scarves, scarves.count, prop.x, prop.y, prop.z, .24, .09, .23, scarf, actor.root.rotation.y);
      prop.set(.11, 1.33, .07).applyMatrix4(actor.root.matrixWorld);
      instance(scarves, scarves.count, prop.x, prop.y, prop.z, .068, .17, .046, scarf, actor.root.rotation.y, .16);
    },
    snapshot: () => ({ stalls, hangingLights, steam: steamCount, embers: emberCount, ribbons: ribbon.count / 2 }),
  };
  interior.setSeasonDressing(dressing);
  interior.warmSeason?.(root);
  return () => {
    interior.setSeasonDressing(undefined);
    root.removeFromParent();
    disposeMarket(root);
  };
}
