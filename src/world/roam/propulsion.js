const clamp = value => Math.max(0, Math.min(1, value));
const CRUISE_FLAME = .42;
const CRUISE_SOUND = .20;
const STOP_FADE = .5;

// 保留 Mars Roadster 的按加速度增推公式，巡航底火由外层保持。
export function driveThrust(acceleration, throttle) {
  return throttle ? clamp((acceleration - 6) / 22) : 0;
}

export function createTailThrust() {
  let strength = 0, sound = 0, remaining = 0;
  return {
    update(dt, { speed = 0, throttle = false, acceleration = 0, boost = false, boostDetails = true, flightPower = 0 } = {}) {
      const moving = Math.abs(speed) > 1 / 3.6 || throttle;
      if (moving || flightPower > 0) {
        const normal = driveThrust(acceleration, throttle);
        const boosted = throttle && boost;
        const visual = boosted && boostDetails ? 1 : normal;
        const audible = boosted ? 1 : normal;
        strength = Math.max(flightPower, moving ? CRUISE_FLAME + (1 - CRUISE_FLAME) * visual : 0);
        sound = Math.max(flightPower, moving ? CRUISE_SOUND + (1 - CRUISE_SOUND) * audible : 0);
        remaining = STOP_FADE;
      } else {
        remaining = Math.max(0, remaining - dt);
      }
      const fade = remaining / STOP_FADE;
      return { strength: strength * fade, sound: sound * fade };
    },
    reset() { strength = sound = remaining = 0; },
  };
}

export function flightThrust({ age, firing, boosting, steer = 0, strafe = 0, verticalSpeed, landingLift = 0 }) {
  const progress = clamp(age / 3);
  const ease = progress * progress * (3 - 2 * progress);
  const lift = firing ? 1 - ease + .3 * ease : Math.max(landingLift, verticalSpeed < 0 ? .4 : 0);
  // 平移由同侧喷口提供反推，转向由对角喷口提供偏航力矩。
  const yawLeft = clamp(-steer * .8), yawRight = clamp(steer * .8);
  const slideLeft = clamp(strafe), slideRight = clamp(-strafe);
  const rcs = [clamp(slideRight + yawRight), clamp(slideLeft + yawLeft),
    clamp(slideRight + yawLeft), clamp(slideLeft + yawRight)];
  return { thrust: firing ? boosting ? 1 : .8 : 0, lift, rcs };
}
