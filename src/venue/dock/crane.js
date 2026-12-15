import * as THREE from 'three';
import { batch, cube, instance, lit, mesh, surface } from '../market-scene.js';
import { dressing } from '../interior-dressing.js';
import { beam, LAND_RAIL, SHIP_LIFT } from './props.js';

const HEIGHT = 10.4;
const CLEAR = 8.45;
const { lerp, smootherstep } = THREE.MathUtils;

function brace(root, material, x, y, z, dx, dy, width) {
  const beam = mesh(root, cube, material, x, y, z, width, Math.hypot(dx, dy), width);
  beam.rotation.z = -Math.atan2(dx, dy);
}

export function createDockCrane(scene, cargo, container) {
  const steel = surface('#ab754c', { roughness: .58, metalness: .22 });
  const dark = surface('#303941', { metalness: .36 });
  const edges = surface('#be8e59', { roughness: .61 });
  const light = lit('#e2b180'), red = lit('#d37056');
  const wheels = new THREE.CylinderGeometry(.5, .5, 1, 12);
  const gantry = new THREE.Group();
  scene.add(gantry);
  const [shore, land] = LAND_RAIL;
  for (const x of LAND_RAIL) {
    mesh(gantry, cube, steel, x, .75, 0, 1.38, .72, 3.95);
    for (const z of [-1.34, 1.34]) {
      mesh(gantry, wheels, dark, x, .33, z, .67, .96, .67).rotation.z = Math.PI / 2;
      mesh(gantry, cube, steel, x, 5.37, z, .51, 9.3, .61);
      brace(gantry, steel, x + (x === shore ? 1.35 : -1.35), 8.35, z, 2.7, x === shore ? 3 : -3, .28);
    }
    mesh(gantry, cube, edges, x, 5.9, 0, .37, .29, 2.75);
  }
  // 门架跨在两条平行岸轨上，海侧悬臂由斜拉杆分担载荷。
  const towerX = shore + 1.35;
  for (const z of [-1.32, 1.32]) {
    const peak = [towerX, 16.35, z];
    beam(gantry, steel, [shore - 1.25, HEIGHT + 1.46, z], peak, .31);
    beam(gantry, edges, [shore + 4.2, HEIGHT + 1.46, z], peak, .24);
    beam(gantry, dark, peak, [-13.8, HEIGHT + 1.45, z], .105);
    beam(gantry, dark, peak, [-9.4, HEIGHT + 1.45, z], .072);
    beam(gantry, dark, peak, [land - 1.2, HEIGHT + 1.45, z], .102);
  }
  mesh(gantry, cube, steel, towerX, 16.32, 0, .38, .28, 2.85);
  mesh(gantry, cube, red, towerX, 16.55, 1.34, .18, .19, .18);
  const startX = -14.9, endX = land + 1.08, length = endX - startX, center = (startX + endX) / 2;
  for (const z of [-1.32, 1.32]) {
    for (const y of [HEIGHT, HEIGHT + 1.49]) mesh(gantry, cube, steel, center, y, z, length, .3, .39);
    const web = batch(gantry, cube, steel, 28);
    for (let i = 0; i < 14; i++) {
      const span = length / 14, x = startX + (i + .5) * span;
      const y = HEIGHT + .745;
      instance(web, web.count, x, y, z, .15, Math.hypot(span, 1.49), .18, undefined, 0, (i % 2 ? 1 : -1) * Math.atan2(span, 1.49));
      instance(web, web.count, x + span / 2, y, z, .155, 1.35, .16);
    }
    mesh(gantry, cube, dark, center, HEIGHT + .19, z - .12 * Math.sign(z), length, .105, .11);
  }
  const ties = batch(gantry, cube, steel, 15);
  for (let i = 0; i < 15; i++) instance(ties, i, startX + i * length / 14, HEIGHT + 1.49, 0, .18, .19, 2.72);
  mesh(gantry, cube, dark, shore - 1.25, 9.9, 1.98, 2.85, .18, 1.18);
  mesh(gantry, cube, edges, shore - 1.19, 10.54, 2.01, 1.85, 1.08, .96);
  mesh(gantry, cube, lit('#36525b'), shore - 1.19, 10.65, 2.50, 1.37, .47, .042);
  const walk = batch(gantry, cube, dark, 70);
  const rails = batch(gantry, cube, edges, 58);
  instance(walk, walk.count, center, HEIGHT - .14, 1.82, length - .85, .11, .69);
  const railLength = length - .9;
  for (const y of [HEIGHT + .28, HEIGHT + .69]) instance(rails, rails.count, center, y, 2.15, railLength, .04, .047);
  for (let i = 0; i < 34; i++) {
    const x = center + (i / 33 - .5) * railLength;
    instance(rails, rails.count, x, HEIGHT + .28, 2.15, .044, .84, .045);
    instance(walk, walk.count, x, HEIGHT - .09, 1.83, .08, .03, .68);
  }
  const ladderX = shore + .4, ladderZ = 1.74;
  for (const x of [ladderX - .27, ladderX + .27]) instance(rails, rails.count, x, HEIGHT / 2 + .21, ladderZ, .047, HEIGHT - .11, .049);
  for (let i = 0; i < 28; i++) instance(walk, walk.count, ladderX, .45 + i * .35, ladderZ, .54, .037, .044);
  for (const y of [3.42, 6.7, 9.8]) {
    instance(walk, walk.count, shore, y, 1.77, 1.55, .11, 1.09);
    instance(rails, rails.count, shore - .7, y + .44, 2.3, .046, .87, .045);
    instance(rails, rails.count, shore + .7, y + .44, 2.3, .046, .87, .045);
    instance(rails, rails.count, shore, y + .85, 2.3, 1.41, .043, .045);
  }
  mesh(gantry, cube, lit('#a8916d'), shore - 1.19, 10.61, 2.527, .56, .3, .022);
  mesh(gantry, cube, dark, land - 1.33, HEIGHT + .41, 0, 2.37, 1.56, 1.89);
  mesh(gantry, cube, steel, land - 1.33, HEIGHT + .41, 1.01, 2.13, 1.34, .11);
  for (const x of [startX + .28, endX - .28]) mesh(gantry, cube, red, x, HEIGHT + 1.72, 1.32, .25, .18, .25);

  // 工作灯和双端警示灯随门架移动，静态灯具在门架局部坐标合批。
  const fixtures = dressing(gantry, ({ box }) => {
    for (const x of [startX + 3.5, shore + 2.55, land - 3.55]) {
      box(dark, x, HEIGHT - .24, 1.10, .44, .27, .38);
      box(edges, x, HEIGHT - .40, 1.16, .57, .23, .43).rotation.x = -.32;
      box(light, x, HEIGHT - .49, 1.30, .45, .072, .22).rotation.x = -.32;
    }
    for (const x of [startX + .55, endX - .55]) {
      box(dark, x, HEIGHT + .14, 1.55, .75, .20, .095);
      for (const offset of [-.23, .23]) box(red, x + offset, HEIGHT + .14, 1.606, .15, .096, .04);
    }
  });
  fixtures.name = 'dock-crane-dressing';

  const trolley = new THREE.Group();
  gantry.add(trolley);
  mesh(trolley, cube, dark, 0, HEIGHT + .02, 0, 1.56, .52, 2.5);
  mesh(trolley, cube, edges, 0, HEIGHT + .48, 0, 1.01, .42, 1.23);
  mesh(trolley, cube, light, 0, HEIGHT - .29, .56, .5, .105, .19);
  const spreader = new THREE.Group();
  trolley.add(spreader);
  mesh(spreader, cube, edges, 0, 0, 0, 1.46, .16, 2.91);
  for (const x of [-.62, .62]) for (const z of [-1.26, 1.26]) {
    mesh(spreader, cube, dark, x, -.10, z, .14, .15, .16);
  }
  const pulley = new THREE.CylinderGeometry(.5, .5, 1, 16);
  for (const x of [-.55, .55]) for (const z of [-1.06, 1.06]) {
    mesh(trolley, pulley, dark, x, HEIGHT - .09, z, .47, .18, .47).rotation.x = Math.PI / 2;
  }
  const cables = [-.51, .51].flatMap(x => [-.7, .7].map(z =>
    mesh(trolley, cube, dark, x, 0, z, .027, 1, .027)));
  const box = mesh(scene, container, cargo.clone(), 0, 0, 0);
  const staged = mesh(scene, container, box.material, 0, 0, 0);
  staged.visible = false;
  const lift = new THREE.Vector3(), hook = new THREE.Vector3();
  const arrive = new THREE.Vector3(), drop = new THREE.Vector3(), home = new THREE.Vector3();

  function set(x, z, y, loaded) {
    gantry.position.z = z;
    trolley.position.x = x;
    spreader.position.y = y;
    for (const cable of cables) {
      cable.scale.y = HEIGHT - .19 - y;
      cable.position.y = (HEIGHT - .19 + y) / 2;
    }
    box.visible = loaded;
    if (loaded) box.position.set(x, y - .64, z);
  }

  set(SHIP_LIFT.x, -5.2, CLEAR, false);
  let idleTime = 0;
  return {
    box, staged, gantry,
    setColor(color) { box.material.color.copy(color); },
    start(action, source, target, duration) {
      staged.position.copy(source);
      staged.visible = true;
      return { action, source, target, duration, elapsed: 0, committed: false, phase: 'trolley',
        x: trolley.position.x, z: gantry.position.z, y: spreader.position.y };
    },
    rest() {
      staged.visible = false;
      set(SHIP_LIFT.x, -5.2, CLEAR, false);
    },
    park(dt) {
      idleTime += dt;
      const speed = 1 - Math.exp(-dt * 2.8);
      const swing = .5 - .5 * Math.cos(idleTime * Math.PI / 7);
      const x = lerp(trolley.position.x, lerp(SHIP_LIFT.x, 15.2, swing), speed);
      const z = lerp(gantry.position.z, -5.2, speed);
      const y = lerp(spreader.position.y, CLEAR - 2.9 * swing ** 3, speed);
      set(x, z, y, false);
    },
    update(move) {
      const u = Math.min(1, move.elapsed / move.duration);
      const { source, target } = move;
      let from, to, a, b, phase;
      hook.set(source.x, source.y + .64, source.z);
      lift.set(source.x, CLEAR, source.z);
      arrive.set(target.x, CLEAR, target.z);
      drop.set(target.x, target.y + .64, target.z);
      if (u < .23) {
        [phase, a, b] = ['trolley', 0, .23];
        from = home.set(move.x, move.y, move.z);
        to = lift;
      } else if (u < .41) {
        [phase, a, b] = ['lower', .23, .41];
        from = lift; to = hook;
      } else if (u < .56) {
        [phase, a, b] = ['lift', .41, .56];
        from = hook; to = lift;
      } else if (u < .79) {
        [phase, a, b] = ['travel', .56, .79];
        from = lift; to = arrive;
      } else if (u < .93) {
        [phase, a, b] = ['place', .79, .93];
        from = arrive; to = drop;
      } else {
        [phase, a, b] = ['raise', .93, 1];
        from = drop; to = arrive;
      }
      const k = smootherstep(u, a, b);
      set(lerp(from.x, to.x, k), lerp(from.z, to.z, k), lerp(from.y, to.y, k), u >= .41 && u < .93);
      staged.visible = u < .41;
      move.phase = phase;
      return { done: u >= 1, committed: u >= .93 };
    },
  };
}
