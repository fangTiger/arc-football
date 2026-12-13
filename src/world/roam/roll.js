export const ROLL_CLEARANCE = 1.2;
const ROLL_DURATION = 1.15;
const bell = (u, start, end) => u <= start || u >= end ? 0 : Math.sin(Math.PI * (u - start) / (end - start));

export function createRoamRoll() {
  let roll = null, elapsed = 0;

  return {
    start({ air, clearance, steer }) {
      if (roll || !air || (!air.airborne && !(clearance > ROLL_CLEARANCE))) return false;
      elapsed = 0;
      roll = { progress: 0, angle: 0, direction: steer > 0 ? -1 : 1, strafe: 0 };
      return true;
    },
    update(dt) {
      if (!roll) return;
      elapsed += dt;
      if (elapsed >= ROLL_DURATION) {
        roll = null;
        return;
      }
      const u = elapsed / ROLL_DURATION;
      const eased = u * u * u * (u * (u * 6 - 15) + 10);
      roll.progress = u;
      roll.angle = roll.direction * eased * Math.PI * 2;
      // 起转和收尾各喷一次，末段用反方向喷口稳住车身。
      roll.strafe = roll.direction * (bell(u, 0, .35) - .8 * bell(u, .68, 1));
    },
    reset() { roll = null; },
    get state() { return roll; },
  };
}
