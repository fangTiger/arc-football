// 拍摄工具只从已经裁剪的真实回放取样。常规游戏无需准备满载场景。
import { createRun } from './rules.js';
import { vehicle, size, updateTail, SPACING } from './vehicles.js';

export function loadTestRun(state) {
  if (!state.pool.length) return state;
  const sample = state.pool;
  const repeated = Array.from({ length: 30 }, (_, i) => sample[i % sample.length]);
  const s = createRun({ seed: state.rng, best: state.best, pool: repeated });
  const car = vehicle(0, 7, 3, 3);
  for (let i = 0; i < car.trail.length; i++) {
    const p = car.trail[(car.head - i + car.trail.length) % car.trail.length];
    p.x -= i * SPACING / 2;
    p.z -= Math.sin(i / 10);
  }
  let slots = 0;
  for (const letter of repeated) {
    if (slots + size(letter) > car.capacity) continue;
    car.cargo.push({ ...letter, id: ++s.nextId });
    slots += size(letter);
    if (slots === car.capacity) break;
  }
  updateTail(car);
  const rivals = [[-2, -6], [2, -8], [11, -6], [14, 8], [6, 10]].map(([x,z], i) => vehicle(i + 1, x, z, 3));
  return { ...s, player: car, rivals, shift: 4, shiftName: 'overnight' };
}
