import { Color, MathUtils, Quaternion, Vector3 } from 'three';
import { SPECTACLE_EFFECT } from '../spectacle-render.js';
import { CHASE_RADIUS } from './chase-state.js';
import { roadSurfaceHeight } from './drive.js';

const { beam, ring, ember, ripple } = SPECTACLE_EFFECT;
const { clamp, smoothstep } = MathUtils;
const gold = new Color('#ffb851'), amber = new Color('#ff9138'), white = new Color('#ffe7ae');
const diameter = radius => radius * 2 / .78;
export const CHASE_FADE_MS = 1300;
export const CHASE_BURST_MS = 950;

// 导航、地面环与庆祝火花全部使用城市大事件的实例池。
export function createChaseEffects() {
  const up = new Vector3(0, 1, 0), right = new Vector3(1, 0, 0);
  const flat = new Quaternion().setFromAxisAngle(right, -Math.PI / 2);
  const facing = new Quaternion(), crown = new Quaternion();
  const crownTilt = new Quaternion().setFromAxisAngle(right, -Math.PI / 2 + .24);

  function beacon(draw, target, now, camera, quiet, opacity) {
    const { point: [x, z] } = target.stop;
    const y = roadSurfaceHeight(target.stop);
    const height = target.top - y;
    const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
    const width = 18 + 96 * smoothstep(distance, 20, 1500);
    const pulse = quiet ? 1 : .94 + .06 * Math.cos(now / 480);
    facing.setFromAxisAngle(up, Math.atan2(camera.position.x - x, camera.position.z - z));
    draw(null, beam, x, y + height * .5, z, width, height, 1.85 * opacity * pulse, facing, gold);
    draw(null, beam, x, y + height * .5, z, width * .32, height, .88 * opacity, facing, white);
    const halo = diameter(31 + 17 * smoothstep(distance, 250, 1500));
    crown.setFromAxisAngle(up, quiet ? .35 : now * .00055).multiply(crownTilt);
    draw(null, ring, x, target.top - 17, z, halo, halo * .76, 1.38 * opacity, crown, gold);
    draw(null, ring, x, y + .30, z, diameter(CHASE_RADIUS), diameter(CHASE_RADIUS), 1.55 * opacity, flat, gold);
    if (!quiet) draw(null, ripple, x, y + .25, z, diameter(CHASE_RADIUS + 1.1),
      diameter(CHASE_RADIUS + 1.1), .42 * pulse * opacity, flat, amber);
  }

  function burst(draw, target, age, camera, quiet) {
    const { point: [x, z] } = target.stop;
    const y = roadSurfaceHeight(target.stop);
    const progress = clamp(age / CHASE_BURST_MS, 0, 1);
    const fade = 1 - smoothstep(progress, .15, 1);
    const reach = diameter(CHASE_RADIUS + (quiet ? 15 : 71) * (1 - (1 - progress) ** 2));
    draw(null, ripple, x, y + .85, z, reach, reach, 2.5 * fade, flat, gold);
    if (quiet) return;
    draw(null, ring, x, y + 2 + 16 * progress, z, reach * .85, reach * .85, 1.65 * fade, flat, white);
    facing.setFromAxisAngle(up, Math.atan2(camera.position.x - x, camera.position.z - z));
    draw(null, beam, x, y + 36, z, 22 + progress * 30, 72, 1.65 * (1 - progress) ** 4, facing, gold);
    for (let i = 0; i < 32; i++) {
      const motion = clamp((age - i % 5 * 14) / (510 + i % 7 * 49), 0, 1);
      if (motion <= 0 || motion >= 1) continue;
      const distance = (23 + i % 11 * 4.2) * motion;
      const angle = i * 2.399963;
      const rise = 2 + (11 + i % 8 * 4) * motion * (1.8 - motion);
      draw(null, ember, x + Math.sin(angle) * distance, y + rise, z + Math.cos(angle) * distance,
        .4 + i % 3 * .27, 1.8 + i % 6 * .64, 2.1 * Math.sin(Math.PI * motion), facing, i % 3 ? gold : white);
    }
  }

  return (draw, now, camera, { low, reduced }, target, result) => {
    const quiet = low || reduced;
    if (target) beacon(draw, target, now, camera, quiet, smoothstep(now - target.at, -50, 230));
    if (!result || now < result.revealAt) return;
    const age = now - result.revealAt;
    if (result.kind === 'hit' && age < CHASE_BURST_MS) burst(draw, result.target, age, camera, quiet);
    if (result.kind === 'expired' && age < CHASE_FADE_MS) {
      beacon(draw, result.target, now, camera, quiet, 1 - smoothstep(age, 0, CHASE_FADE_MS));
    }
  };
}
