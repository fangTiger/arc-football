import { distance2, MAILBOXES, random, VEHICLES, waypoint } from './world.js';
import { size, STEP } from './vehicles.js';

export function leading(cargo) {
  const counts = {};
  for (const mail of cargo) counts[mail.bag] = (counts[mail.bag] ?? 0) + size(mail);
  let bag, count = 0;
  for (const b of MAILBOXES) {
    if (counts[b.bag] > count) { bag = b.bag; count = counts[bag]; }
  }
  return { bag, count };
}

export function pilot(s, car) {
  car.decisionIn -= STEP;
  let dash = false;
  if (car.decisionIn <= 1e-8) {
    car.decisionIn = .3;
    let target;
    if (car.tail.length >= 8) {
      car.mode = 'deliver';
      const { bag } = leading(car.cargo);
      target = MAILBOXES.find(b => b.bag === bag);
    } else if (s.player.tail.length > car.tail.length && distance2(car, s.player) < 400) {
      car.mode = 'chase';
      target = s.player.tail.at(-1);
      dash = random(s) < .07;
    } else {
      car.mode = 'seek';
      let nearest = Infinity;
      for (const list of [s.letters, s.scattered]) {
        for (const l of list) {
          const d = distance2(car, l);
          if (d < nearest) { nearest = d; target = l; }
        }
      }
    }
    if (target) {
      const p = waypoint(car, target, VEHICLES[car.vehicle].radius + .35);
      const spread = car.mode === 'chase' ? 4 : .6;
      car.aim = { x: p.x + (random(s) - .5) * spread, z: p.z + (random(s) - .5) * spread };
    } else car.aim = null;
  }
  return { steer: car.aim && { x: car.aim.x - car.x, z: car.aim.z - car.z }, dash };
}
