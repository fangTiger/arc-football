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

// 与五封策略校准机器人共用目标与绕街区算法，每六步重新规划。
export function createAutopilot() {
  let mailbox, aim;
  return state => {
    const car = state.player;
    if (!aim || state.tick % 6 === 0) {
      const objective = goal(state);
      if (mailbox && !car.tail.some(slot => slot.bag === mailbox.bag)) mailbox = null;
      if (!mailbox && objective.count >= 5) mailbox = MAILBOXES.find(box => box.bag === objective.bag);
      const stock = [...state.letters, ...state.scattered].filter(letter =>
        letter.tier !== 'large' || car.tail.length <= car.capacity - 3);
      const matching = stock.filter(letter => letter.bag === objective.bag);
      const target = mailbox ?? (matching.length ? matching : stock).reduce((best, letter) =>
        !best || distance2(car, letter) < distance2(car, best) ? letter : best, null);
      aim = target && waypoint(car, target, VEHICLES[car.vehicle].radius + .4);
    }
    return { steer: aim && { x: aim.x - car.x, z: aim.z - car.z }, dash: Boolean(aim) };
  };
}
