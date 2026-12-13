import { STEP, goal } from './rules.js';
import { MAILBOXES, VEHICLES, distance2, waypoint } from './world.js';

export function createStepper(step) {
  let last = null, remainder = 0;
  return {
    reset() { last = null; remainder = 0; },
    frame(now) {
      const dt = last === null ? 0 : Math.max(0, (now - last) / 1000);
      last = now;
      remainder = Math.min(8 * STEP, remainder + dt);
      const steps = Math.floor(remainder / STEP);
      remainder -= steps * STEP;
      for (let i = 0; i < steps; i++) step();
      return remainder / STEP;
    },
  };
}

// 与规则校准的进攻驾驶员相同，切下的格数优先，收益相同时选最近的切点。
export function createAutopilot() {
  let post;
  return state => {
    const car = state.player;
    if (post && !car.cargo.some(l => l.bag === post.bag)) post = null;
    if (!post && car.cargo.length >= 5) post = MAILBOXES.find(b => b.bag === goal(state).bag);
    let target = post ?? [...state.letters, ...state.scattered].reduce((best, l) =>
      !best || distance2(car, l) < distance2(car, best) ? l : best, null);
    let gain = 0, closest = Infinity;
    const forwardX = Math.cos(car.heading), forwardZ = Math.sin(car.heading);
    for (const rival of state.rivals) {
      if (rival.eliminated || rival.tail.length < 4) continue;
      for (const [i, slot] of rival.tail.entries()) {
        const dx = slot.x - car.x, dz = slot.z - car.z, distance = Math.hypot(dx, dz);
        if (distance > 8 || dx * forwardX + dz * forwardZ < distance * Math.cos(Math.PI / 6)) continue;
        const count = rival.tail.length - i;
        if (count > gain || (count === gain && distance < closest)) {
          target = slot;
          gain = count;
          closest = distance;
        }
      }
    }
    const aim = target && waypoint(car, target, VEHICLES[car.vehicle].radius + .4);
    return { steer: aim && { x: aim.x - car.x, z: aim.z - car.z }, dash: gain > 0 };
  };
}
