import * as THREE from 'three';
import { batch, cube, instance, lit, mesh } from '../market-scene.js';

const duration = 2000;
const { lerp, smoothstep } = THREE.MathUtils;

export function nextScaleState(action, active, now, lastStart, weighing = false) {
  if (!active || action.type !== 'price' || action.animate === false) return 'ignore';
  return weighing || now - lastStart < 2500 ? 'blink' : 'weighing';
}

export function createGoldScale(scene, brass, barGeo, gold) {
  const depth = 1.12, pivotY = 2.10, panX = -.54, panY = -.31;
  const disk = new THREE.CylinderGeometry(1, 1, 1, 24);
  const pedestal = batch(scene, disk, brass, 4);
  instance(pedestal, 0, 0, 1.38, depth, .31, .06, .22);
  instance(pedestal, 1, 0, 1.43, depth, .20, .04, .15);
  instance(pedestal, 2, 0, 1.78, depth, .05, .67, .05);
  instance(pedestal, 3, 0, 2.14, depth, .092, .09, .092);

  const beam = new THREE.Group();
  beam.position.set(0, pivotY, depth);
  scene.add(beam);
  const arms = batch(beam, cube, brass, 7);
  instance(arms, 0, 0, 0, 0, 1.25, .043, .063);
  for (const [i, x] of [-.54, .54].entries()) {
    for (const [j, [offset, z, tilt, yaw]] of [
      [-.07, .035, -.47, .46], [.07, .035, .47, -.46], [0, -.079, .5, Math.PI / 2],
    ].entries()) {
      instance(arms, i * 3 + j + 1, x + offset, -.15, z, .015, .33, .015, undefined, yaw, tilt);
    }
  }
  const pans = batch(beam, new THREE.CylinderGeometry(1, .8, 1, 24), brass, 2);
  instance(pans, 0, panX, panY, 0, .22, .034, .22);
  instance(pans, 1, -panX, panY, 0, .22, .034, .22);

  // 机位较远，柜台光线偏暗：称量用的金条放大并带一点自发光，避免和店员的手混在一起。
  const shine = new THREE.MeshStandardMaterial({ color: '#ffd25a', metalness: .55, roughness: .28, emissive: '#b26b00', emissiveIntensity: .55 });
  const bar = mesh(scene, barGeo, shine, 0, 0, 0, .44, .62, .44);
  mesh(scene, cube, brass, 0, 1.17, 2.635, .225, .06, .036);
  const lamp = mesh(scene, cube, lit('#693b1c'), 0, 1.17, 2.654, .177, .026, .012);
  const unlit = lamp.material.color.clone(), flash = new THREE.Color('#ffc15b');
  const barOnPan = new THREE.Vector3();
  let round, lastStart = -Infinity, flashAt = -Infinity, flashCount = 0, shows = 0, blinks = 0;
  bar.visible = false;

  function apply(action, active, now) {
    switch (nextScaleState(action, active, now, lastStart, !!round && now - lastStart < duration)) {
      case 'weighing':
        lastStart = now;
        round = action;
        shows++;
        break;
      case 'blink':
        flashCount = flashAt === now ? flashCount + 1 : 1;
        flashAt = now;
        blinks++;
        break;
    }
  }

  function update(now) {
    const age = now - lastStart;
    if (age >= duration) round = undefined;
    // 同一批成交在 300 毫秒内闪完，后续成交可以立即点亮。
    const flashAge = now - flashAt;
    const pulse = flashAge >= 0 && flashAge < 300
      ? 1 - smoothstep((flashAge * flashCount) % 300, 45, 240)
      : 0;
    lamp.material.color.copy(unlit).lerp(flash, pulse);
    bar.visible = !!round;
    beam.rotation.z = 0;
    if (!round) return;

    const swing = Math.max(0, age - 410) / 1000;
    beam.rotation.z = .24 * Math.sin(swing * 17) * Math.exp(-swing * 4.5) * (1 - smoothstep(age, 1050, 1370));
    beam.updateMatrix();
    barOnPan.set(panX, panY + .07, 0).applyMatrix4(beam.matrix);
    bar.position.copy(barOnPan);

    if (age < 410) {
      const drop = smoothstep(age, 210, 410);
      bar.position.z = lerp(depth - .24, depth, drop);
      bar.position.y += .24 * (1 - drop);
    } else if (age > 1370) {
      const slide = smoothstep(age, 1370, duration);
      bar.position.z += (round.direction === 'sell' ? -.59 : .64) * slide;
      // 金条完全滑出托盘边缘后再下降。
      bar.position.y += .07 * Math.sin(Math.PI * slide) - .38 * smoothstep(slide, .55, 1);
    }
    bar.rotation.z = beam.rotation.z;
  }

  return {
    apply, update,
    reach(now) {
      if (!round) return 0;
      const age = now - lastStart;
      return Math.max(
        smoothstep(age, 0, 220) * (1 - smoothstep(age, 410, 655)),
        smoothstep(age, 1250, 1500) * (1 - smoothstep(age, 1780, duration)),
      );
    },
    suspend() { round = undefined; flashAt = -Infinity; update(performance.now()); },
    stats: () => ({ state: round ? 'weighing' : 'idle', shows, blinks }),
  };
}
