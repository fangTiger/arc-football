import { VEHICLES, MAILBOXES, distance2, street, waypoint } from './world.js';

// 比较两车到交点的时间。提前量过大时猎物能绕开，过小时会迎头相撞。
function interception(s, destination) {
  const car = s.player;
  if (!destination || car.speed < 3) return;
  const speed = VEHICLES[car.vehicle].speed * 1.65;
  const r = VEHICLES[car.vehicle].radius;
  let cut, best = 0;
  for (const prey of s.rivals) {
    if (prey.crashed || prey.invulnerable || prey.tail.length < 10 || prey.speed < 3 || distance2(car, prey) > 144) continue;
    for (const eta of [.4, .6, .8, 1]) {
      const cross = { x: prey.x + eta * prey.vx, z: prey.z + eta * prey.vz };
      const dx = cross.x - car.x, dz = cross.z - car.z, reach = Math.hypot(dx, dz);
      if (reach < .5) continue;
      const nx = dx / reach, nz = dz / reach;
      if (Math.abs(nx * prey.vz - nz * prey.vx) < prey.speed * .55) continue;
      const point = { x: cross.x + nx * 2, z: cross.z + nz * 2 };
      if (!street(point.x, point.z, r) || waypoint(car, point, r + .3) !== point) continue;
      const turn = Math.acos(Math.min(1, Math.max(-1, nx * Math.cos(car.heading) + nz * Math.sin(car.heading))));
      const arrival = turn / VEHICLES[car.vehicle].turn + reach / speed;
      const margin = eta - arrival;
      if (margin < .12 || margin > .4) continue;
      const detour = reach + 2 + Math.sqrt(distance2(point, destination)) - Math.sqrt(distance2(car, destination));
      if (detour > 5) continue;
      const value = prey.tail.length * (prey.id === s.ranking[0] ? 1.5 : 1) / (1 + detour + turn);
      if (value > best) {
        best = value;
        cut = { id: prey.id, point, until: s.tick + Math.ceil((arrival + 2 / speed) * 60) };
      }
    }
  }
  return cut;
}

// 按规则校准的进攻策略取件、存分、截路，再折回捡散信。
function driveRoute(s, route) {
  const car = s.player;
  if (car.crashed) { route.post = route.cut = null; return {}; }
  if (s.tick % 6 && route.command) return route.command;
  if (!car.tail.length) route.post = null;
  if (car.tail.length >= 20 && !route.post) {
    route.post = MAILBOXES.reduce((a, b) => {
      const cost = p => distance2(p, car) * (p === MAILBOXES[s.hotBox] ? .36 : 1);
      return cost(b) < cost(a) ? b : a;
    });
  }
  let target = route.post, cutting = false;
  if (!target) {
    let best = 0;
    for (const l of [...s.letters, ...s.scattered]) {
      const value = (l.gold ? 5 : 1) / (1 + distance2(car, l));
      if (value > best) { best = value; target = l; }
    }
  }
  // 截路后折回吃掉被截长龙的散信，完成这一次横切再恢复取送路线。
  if (s.tick < route.lootUntil && !car.delivering) {
    const pieces = s.scattered.filter(l => l.owner === route.victim && l.dropped === route.crashTick && distance2(car, l) < 81);
    if (pieces.length) target = pieces.reduce((a, b) => distance2(car, a) < distance2(car, b) ? a : b);
  } else if (!car.delivering && car.tail.length >= 4) {
    if (!route.cut || s.tick >= route.cut.until || s.rivals[route.cut.id - 1].crashed || distance2(car, route.cut.point) < 1)
      route.cut = interception(s, target);
    if (route.cut) {
      target = route.cut.point;
      cutting = true;
    }
  }
  if (!target) return route.command = {};
  const parking = target === route.post && distance2(car, target) < 2;
  const p = waypoint(car, target, VEHICLES[car.vehicle].radius + .35);
  const angle = Math.atan2(p.z - car.z, p.x - car.x);
  let safest = angle, best = -Infinity;
  const nearby = [];
  for (const c of s.rivals) {
    if (c.crashed || c.invulnerable) continue;
    if (distance2(c, car) < 110) {
      nearby.push(c);
      if (!cutting || c.id !== route.cut.id)
        nearby.push({ x: c.x + .24 * c.vx, z: c.z + .24 * c.vz }, { x: c.x + .5 * c.vx, z: c.z + .5 * c.vz });
    }
    for (const l of c.tail) if (distance2(l, car) < 64) nearby.push(l);
  }
  if (parking && !nearby.some(l => distance2(l, car) < 6)) return route.command = {};
  let clearance = 0;
  for (const offset of [0, .4, -.4, .85, -.85, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]) {
    const nx = Math.cos(angle + offset), nz = Math.sin(angle + offset);
    let clear = 6;
    for (const l of nearby) {
      const dx = l.x - car.x, dz = l.z - car.z;
      const along = dx * nx + dz * nz;
      if (along > -.15 && Math.abs(dx * nz - dz * nx) < 1.4) clear = Math.min(clear, Math.max(0, along));
    }
    if (!street(car.x + 3 * nx, car.z + 3 * nz, .65)) clear = Math.min(1, clear);
    const score = clear - .7 * Math.abs(offset) - .25 * (1 - Math.cos(angle + offset - car.heading));
    if (score > best) { best = score; safest = angle + offset; clearance = clear; }
  }
  const turn = Math.acos(Math.min(1, Math.cos(safest - car.heading)));
  return route.command = {
    steer: { x: Math.cos(safest), z: Math.sin(safest) },
    boost: (cutting || car.boost > .1) && turn < .55 && clearance > 3, drift: turn > .3
  };
}

export function createAutopilot() {
  const route = {};
  const drive = state => driveRoute(state, route);
  drive.event = (event, tick) => {
    if (event.type === 'crash' && event.by === 0 && route.cut?.id === event.victim) {
      route.victim = event.victim;
      route.crashTick = tick;
      route.lootUntil = tick + 120;
    }
  };
  return drive;
}
