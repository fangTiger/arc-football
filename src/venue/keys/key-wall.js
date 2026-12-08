import * as THREE from 'three';
import { USDC } from '../../config.js';
import { TOKENS } from '../venue-tokens.js';
import { batch, cube, hash, instance, lit, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { keyPosition, showcaseSlots } from './shop.js';
import { projectKeyWall } from './presentation.js';

const movingRingX = -.27;
const movingRingScale = 3.6;

function wallPose(index) {
  const close = index < showcaseSlots;
  return {
    scale: close ? 1.88 : .95,
    yaw: close ? (index % 3 - 1) * .14 + .30 : 0,
    tilt: (index % 3 - 1) * .08 - .09,
  };
}

export function keyLanding() {
  const [x, y, z] = keyPosition(0);
  const { scale, yaw, tilt } = wallPose(0);
  const rotation = new THREE.Euler(0, yaw, tilt);
  const size = scale / movingRingScale;
  const position = new THREE.Vector3(-movingRingX * size, 0, 0).applyEuler(rotation);
  position.add(new THREE.Vector3(x + .008, y, z + .038));
  return { position, rotation, size };
}

const ringGeometry = new THREE.TorusGeometry(.053, .017, 6, 12);
const brass = '#ddad65';
const tokenColor = token => token === USDC ? '#78b5f2' : TOKENS[token]?.symbol === 'EURC' ? '#8adbc7'
  : new THREE.Color().setHSL(hash(token) % 360 / 360, .55, .64);

export const sandRatio = (key, now) => key.permit2
  ? THREE.MathUtils.clamp((key.expiration * 1000 - now) / Math.max(1, key.expiration * 1000 - key.at), 0, 1) : 0;

export function buildKeyWall(scene) {
  const keyMetal = new THREE.MeshStandardMaterial({ color: '#fff', metalness: .48, roughness: .29 });
  const rings = batch(scene, ringGeometry, keyMetal, 300);
  const blades = batch(scene, cube, keyMetal, 300);
  const teeth = batch(scene, cube, keyMetal, 3600);
  const masterMetal = new THREE.MeshStandardMaterial({
    color: '#e73324', emissive: '#ff150d', emissiveIntensity: 2.2, metalness: .22, roughness: .43,
  });
  const redBlades = batch(scene, cube, masterMetal, 300);
  const redTeeth = batch(scene, cube, masterMetal, 3600);
  const shadowMap = canvasTexture(48, 48, ctx => {
    const shade = ctx.createRadialGradient(24, 24, 5, 24, 24, 23);
    shade.addColorStop(0, '#170b07d9');
    shade.addColorStop(1, '#170b0700');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 48, 48);
  }).texture;
  const shadows = batch(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: shadowMap, transparent: true, opacity: .58, depthWrite: false,
  }), showcaseSlots);
  const hookMetal = surface('#a79070', { metalness: .42, roughness: .46 });
  const visibleHooks = batch(scene, new THREE.TorusGeometry(.041, .010, 8, 20, 1.75 * Math.PI), hookMetal, showcaseSlots);
  const filledHooks = batch(scene, new THREE.TorusGeometry(.041, .010, 4, 6, 1.75 * Math.PI), hookMetal, 300);
  const glass = new THREE.CylinderGeometry(.025, .004, .066, 8, 1, true).translate(0, .033, 0);
  const shells = batch(scene, glass, surface('#b4c9b7', { side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: .62, depthWrite: false }), 600);
  const sand = batch(scene, glass, lit('#ffca7d'), 600);
  const caps = batch(scene, cube, keyMetal, 600);

  const hanging = [rings, blades, teeth, redBlades, redTeeth, visibleHooks, filledHooks, shadows, shells, sand, caps];
  let master = 0, hourglasses = 0, deferred = 0;
  const rowFor = new Map([[rings, []], [blades, []], [redBlades, []]]);

  function paint(rows, now, showing, queue) {
    hanging.forEach(part => { part.count = 0; });
    const projection = projectKeyWall(rows, showing, queue);
    const { keys } = projection;
    deferred = projection.deferred;
    for (let i = 0; i < Math.max(showcaseSlots, keys.length); i++) {
      const [x, y, z] = keyPosition(i);
      const close = i < showcaseSlots;
      const hooks = close ? visibleHooks : filledHooks;
      const scale = close ? 1.47 : .90;
      if (close) instance(shadows, i, x + .073, y + .064, -2.996, keys[i] ? .27 : .18, .13, 1);
      instance(hooks, hooks.count, x + .018, y + .097 * scale, z - .02,
        scale, scale, scale, undefined, Math.PI * .34);
    }
    master = hourglasses = 0;
    rowFor.set(rings, keys);
    rowFor.set(blades, []);
    rowFor.set(redBlades, []);
    keys.forEach((key, index) => {
      const [x, y, z] = keyPosition(index);
      const { scale, yaw, tilt } = wallPose(index);
      const unlimited = key.type === 'master';
      instance(rings, index, x + .008, y, z + .038, scale, scale, scale * 1.34, tokenColor(key.ring), yaw, tilt);
      const shafts = unlimited ? redBlades : blades;
      rowFor.get(shafts).push(key);
      const piece = (part, dx, dy, w, h) => instance(part, part.count,
        x + scale * (dx * Math.cos(tilt) - dy * Math.sin(tilt)), y + scale * (dy * Math.cos(tilt) + dx * Math.sin(tilt)),
        z + .044 - scale * dx * Math.sin(yaw), scale * w, scale * h, scale * .043,
        unlimited ? undefined : brass, yaw, tilt);
      piece(shafts, .148, 0, .20, .037);
      const cuts = unlimited ? redTeeth : teeth;
      for (let i = 0; i < key.teeth; i++) piece(cuts, .080 + i * .013, -.033 - i % 3 * .006,
        .008, .030 + i % 3 * .012);
      if (unlimited) master++;
      if (!key.permit2) return;
      hourglasses++;
      const ratio = sandRatio(key, now);
      for (const side of [-1, 1]) {
        const hx = x + .274 * scale, hy = y - .038 * scale;
        instance(shells, shells.count, hx, hy, z + .046, scale, scale, scale, undefined, 0, side === 1 ? 0 : Math.PI);
        instance(caps, caps.count, hx, hy + side * .067 * scale, z + .046, .057 * scale, .010 * scale, .049 * scale, brass);
        const fill = Math.cbrt(side === 1 ? ratio : 1 - ratio);
        if (fill > 0) instance(sand, sand.count, hx, hy + side * .019 * (1 - fill) * scale, z + .046, .82 * fill * scale, .87 * fill * scale, .82 * fill * scale,
          undefined, 0, side === 1 ? 0 : Math.PI);
      }
    });
    for (const part of rowFor.keys()) {
      if (part.count) part.computeBoundingSphere();
      else part.boundingSphere = null;
    }
  }
  return { paint, targets: [...rowFor.keys()], action: hit => rowFor.get(hit.object)?.[hit.instanceId], stats: () => ({ master, hourglasses, deferred }) };
}

export function movingKey(root) {
  const metal = surface(brass, { metalness: .41, roughness: .34 });
  const ring = mesh(root, ringGeometry, surface('#fff', { metalness: .3 }), movingRingX, 0, 0, movingRingScale, movingRingScale, movingRingScale);
  mesh(root, cube, metal, .18, 0, 0, .67, .115, .085);
  const teeth = batch(root, cube, metal, 12);
  const glass = new THREE.Group();
  glass.position.set(.67, .02, .07);
  root.add(glass);
  const cup = new THREE.CylinderGeometry(.13, .016, .22, 12, 1, true).translate(0, .11, 0);
  const shell = surface('#ccdfcf', { side: THREE.DoubleSide, transparent: true, depthWrite: false, opacity: .47 });
  const fill = lit('#ffca75');
  const sand = [];
  for (const side of [1, -1]) {
    const bowl = mesh(glass, cup, shell, 0, 0, 0);
    bowl.rotation.z = side === 1 ? 0 : Math.PI;
    mesh(glass, cube, metal, 0, side * .226, 0, .30, .038, .29);
    const grains = mesh(glass, cup, fill, 0, 0, 0);
    grains.rotation.z = bowl.rotation.z;
    sand.push(grains);
  }
  function style(key) {
    glass.visible = key.permit2;
    const unlimited = key.type === 'master';
    ring.material.color.set(tokenColor(key.ring));
    metal.color.set(unlimited ? '#f54027' : brass);
    metal.emissive.set(unlimited ? '#ec170b' : '#000000');
    metal.emissiveIntensity = unlimited ? 1.15 : 0;
    teeth.count = 0;
    for (let i = 0; i < key.teeth; i++) {
      instance(teeth, i, .03 + i * .040, -.083 - i % 3 * .019, 0, .026, .098 + i % 3 * .034, .085);
    }
  }
  return {
    style,
    update(key, now) {
      if (!key.permit2) return;
      const ratio = sandRatio(key, now);
      sand.forEach((grains, i) => {
        const level = Math.cbrt(i === 0 ? ratio : 1 - ratio);
        grains.visible = level > 0;
        grains.scale.set(.88 * level, .94 * level, .88 * level);
        grains.position.y = (i === 0 ? 1 : -1) * .032 * (1 - level);
      });
    },
  };
}
