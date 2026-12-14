import { STEP } from './rules.js';
export { createAutopilot } from './autopilot.js';

// 墙钟管理反馈时长，规则时钟始终只接受完整的 1/60 秒。
export function createStepper(step) {
  const visual = { time: 0, dt: 0, slowLeft: 0, hitstopLeft: 0 };
  let last = null, remainder = 0;
  function clearEffects() {
    visual.slowLeft = visual.hitstopLeft = 0;
  }
  function elapse(seconds) {
    const dt = Math.max(0, seconds);
    const slow = Math.min(dt, visual.slowLeft);
    const held = Math.min(dt, visual.hitstopLeft);
    visual.dt = dt - held;
    visual.time += visual.dt;
    visual.slowLeft = Math.max(0, visual.slowLeft - dt);
    visual.hitstopLeft = Math.max(0, visual.hitstopLeft - dt);
    remainder = Math.min(8 * STEP, remainder + dt - .65 * slow);
    const steps = Math.floor((remainder + 1e-10) / STEP);
    remainder = Math.max(0, remainder - steps * STEP);
    for (let i = 0; i < steps; i++) step();
    return remainder / STEP;
  }
  return {
    visual, clearEffects, elapse,
    reset() {
      last = null;
      remainder = visual.time = visual.dt = 0;
      clearEffects();
    },
    impact(e, reduced) {
      if (reduced || e.type !== 'crash') return;
      if (e.by === 0) {
        visual.hitstopLeft = .07;
        if (e.letters >= 20) visual.slowLeft = Math.max(.35, visual.slowLeft);
      }
      if (e.victim === 0) visual.slowLeft = .4;
    },
    frame(now) {
      const dt = last === null ? 0 : (now - last) / 1000;
      last = now;
      return elapse(dt);
    },
  };
}
