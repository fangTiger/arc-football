import { along, projectPoint } from '../road-topology.js';
import { hasLandingRunout, projectRoad, roadSurfaceBelow, roadSurfaceHeight } from './drive.js';
import { ROLL_CLEARANCE } from './roll.js';

const CELL = 72;
const BODY_RADIUS = 2.05;
const BODY_HEIGHT = 1.9;
const LANDING_LIFT_HEIGHT = 7;
const LOW_FLY_HEIGHT = 2.8;
const TOUCHDOWN_GAP = .06;
const GROUND_HEIGHT = roadSurfaceHeight({});
const CITY_BOUNDS = { minX: -1800, maxX: 1720, minZ: -1300, maxZ: 1700 };
const MAX_STEP = .05;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const angleDiff = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const damp = (from, target, rate, dt) => from + (target - from) * (1 - Math.exp(-rate * dt));
const bearing = (dx, dz) => Math.atan2(dx, dz);
const key = (x, z) => x * 4096 + z;

function obstaclesFor(lots) {
  const cells = new Map();
  const visit = (minX, minZ, maxX, maxZ, f) => {
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) {
      for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) f(key(cx, cz));
    }
  };
  for (const lot of lots) {
    const { x, z, w, d, h, rot = 0, y = 0 } = lot;
    if (!(w > 0 && d > 0 && h > 0)) continue;
    const b = { x, z, w: w / 2, d: d / 2, low: y, high: y + h, c: Math.cos(rot), s: Math.sin(rot), lot };
    const rx = Math.abs(b.c) * b.w + Math.abs(b.s) * b.d + BODY_RADIUS;
    const rz = Math.abs(b.s) * b.w + Math.abs(b.c) * b.d + BODY_RADIUS;
    visit(x - rx, z - rz, x + rx, z + rz, k => {
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(b);
    });
  }
  return (a, b) => {
    const matches = new Set();
    visit(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), k => {
      for (const box of cells.get(k) ?? []) if (!box.lot.gone) matches.add(box); // 街景收起后补建楼不再挡路
    });
    return matches;
  };
}

function toLocal(b, [px, y, pz]) {
  const x = px - b.x, z = pz - b.z;
  return [x * b.c - z * b.s, y, x * b.s + z * b.c];
}

function toWorldDir(b, x, y, z) {
  return [x * b.c + z * b.s, y, -x * b.s + z * b.c];
}

function boxHit(b, start, end, radius, height) {
  if (Math.min(start[1], end[1]) > b.high || Math.max(start[1], end[1]) + height < b.low) return null;
  const from = toLocal(b, start), to = toLocal(b, end);
  const min = [-b.w - radius, b.low - height, -b.d - radius];
  const max = [b.w + radius, b.high, b.d + radius];
  let enter = -Infinity, exit = 1, axis, side;
  for (let i = 0; i < 3; i++) {
    const direction = to[i] - from[i];
    if (Math.abs(direction) < 1e-6) {
      if (from[i] <= min[i] || from[i] >= max[i]) return null;
      continue;
    }
    const t0 = (min[i] - from[i]) / direction, t1 = (max[i] - from[i]) / direction;
    if (Math.min(t0, t1) > enter) {
      enter = Math.min(t0, t1);
      axis = i;
      side = -Math.sign(direction);
    }
    exit = Math.min(exit, Math.max(t0, t1));
    if (enter > exit) return null;
  }
  // 极少数站点的简化包围盒可能包住起飞点，放行已有重叠直到驶离。
  if (enter < -1e-6 || enter > 1) return null;
  return { t: Math.max(0, enter), box: b, normal: toWorldDir(b, axis === 0 ? side : 0, axis === 1 ? side : 0, axis === 2 ? side : 0) };
}

function roofExit(box, position, target) {
  const [x, , z] = toLocal(box, position);
  const width = box.w + BODY_RADIUS + .65, depth = box.d + BODY_RADIUS + .65;
  const dx = width - Math.abs(x), dz = depth - Math.abs(z);
  if (dx < 0 || dz < 0) return null;
  if (target) {
    const [tx, , tz] = toLocal(box, [target[0], 0, target[1]]);
    const length = Math.hypot(tx - x, tz - z);
    if (length > .1 && (Math.abs(tx) > width || Math.abs(tz) > depth)) {
      return toWorldDir(box, (tx - x) / length, 0, (tz - z) / length);
    }
  }
  return dx < dz ? toWorldDir(box, Math.sign(x) || 1, 0, 0) : toWorldDir(box, 0, 0, Math.sign(z) || 1);
}

export function createFlight({ graph, lots = [], ceiling = 492, bounds = CITY_BOUNDS, clearance = () => Infinity }) {
  const nearby = obstaclesFor(lots);
  let state = null, origin, yawRate, recovery, impulseX, impulseZ, roof, roofTarget, landing, findCooldown, wasRolling;
  const inBounds = ([x, z]) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;

  function collide(start, end, radius, height) {
    let first = null;
    for (const box of nearby(start, end)) {
      const hit = boxHit(box, start, end, radius, height);
      if (hit && (!first || hit.t < first.t)) first = hit;
    }
    return first;
  }

  function cameraPosition(aim, eye) {
    const hit = collide(aim, eye, .4, .05);
    if (!hit) return eye;
    const distance = Math.hypot(eye[0] - aim[0], eye[1] - aim[1], eye[2] - aim[2]);
    const t = Math.max(.03, hit.t - .52 / distance);
    return aim.map((a, i) => a + (eye[i] - a) * t);
  }

  function launch(drive) {
    if (!inBounds(drive.point)) return null;
    const y = roadSurfaceHeight(drive);
    origin = y;
    recovery = yawRate = impulseX = impulseZ = findCooldown = 0;
    wasRolling = false;
    landing = roof = roofTarget = null;
    state = {
      point: [...drive.point], y, heading: drive.heading, pitch: 0, roll: 0,
      speed: Math.max(0, drive.speed), verticalSpeed: 2.8, alt: 0,
      airborne: false, boosting: false, thrust: .7, landingLift: 0, rollLift: 0, hit: null, hits: 0, landed: null,
    };
    return state;
  }

  function findLanding() {
    const point = state.point;
    const [x, z] = point;
    const start = [x, state.y, z];
    let best, bestScore = Infinity;
    const search = (segments, allowOccluded = false) => {
      for (const segment of segments) {
        const { a, b, road, i, heading } = segment;
        const t = projectPoint(point, a, b);
        const next = along(a, b, t);
        if (!inBounds(next)) continue;
        const distance = Math.hypot(x - next[0], z - next[1]);
        if (distance >= bestScore) continue;
        const y = road.y ? road.y[i - 1] + t * (road.y[i] - road.y[i - 1]) : 0;
        const floor = roadSurfaceHeight({ y, road });
        if (floor > state.y + .5 || clearance(...next, floor) < 1.65) continue;
        const altitude = Math.max(floor + LOW_FLY_HEIGHT, state.y);
        const travel = [next[0], altitude, next[1]];
        const obstacle = collide(start, travel, BODY_RADIUS, BODY_HEIGHT);
        if (obstacle && !allowOccluded) continue;
        if (collide(travel, [next[0], floor, next[1]], BODY_RADIUS, BODY_HEIGHT)) continue;
        const score = distance + Math.abs(state.y - floor) * .1;
        if (score >= bestScore) continue;
        bestScore = score;
        best = { point: next, y, floor, road, heading, segment, t };
      }
    };
    search(graph.nearby(point));
    if (!best || bestScore > 25) search(graph.segments);
    if (!best) search(graph.segments, true);
    return best;
  }

  function roadUnder(point, from, height, heading) {
    let best, bestScore = Infinity;
    for (const segment of graph.nearby(point)) {
      const hit = projectRoad(point, segment);
      if (hit.distance > hit.road.w / 2) continue;
      const floor = roadSurfaceHeight(hit);
      if (floor < (best?.floor ?? -Infinity)) continue;
      if (floor > height + TOUCHDOWN_GAP) {
        // 同一坡面在一帧内抬过车底时仍应托住车；原本在车上方的高架不参与。
        const previous = projectRoad(from, segment);
        if (previous.distance > hit.road.w / 2 || roadSurfaceHeight(previous) > height + TOUCHDOWN_GAP) continue;
      }
      const lane = hit.distance <= hit.road.w / 2 - 1;
      const score = hit.distance + 12 * Math.abs(Math.sin(heading - hit.heading)) + (lane ? 0 : 100);
      if (floor === best?.floor && score >= bestScore) continue;
      bestScore = score;
      best = { ...hit, point, floor };
    }
    return best;
  }

  function finishLanding(road, heading, powered = false) {
    const { floor, point } = road;
    const impact = Math.max(0, -state.verticalSpeed);
    Object.assign(state, { point, y: floor, heading, alt: Math.max(0, floor - GROUND_HEIGHT),
      verticalSpeed: 0, pitch: 0, roll: 0, thrust: 0, landingLift: 0, boosting: false,
      landed: { ...road, heading, impact, powered } });
    return state;
  }

  function step(dt, { lift = false, throttle = false, steer = 0, boost = false, dive = false, rolling = false } = {}) {
    if (!state || state.landed) return state;
    dt = clamp(dt, 0, MAX_STEP);
    const firing = lift && !dive, boosting = boost && !dive;
    const powered = throttle || boosting;
    const { y, point } = state;
    const [x, z] = point;
    state.hit = null;
    state.thrust = damp(state.thrust, firing ? boosting ? 1 : .79 : boosting ? .5 : 0, 9, dt);
    state.boosting = boosting;
    recovery = Math.max(0, recovery - dt);
    const turnRate = 1.26 - clamp(state.speed / 115, 0, 1) * .37;
    yawRate = damp(yawRate, -steer * turnRate, 8, dt);
    state.heading += yawRate * dt;
    state.roll = damp(state.roll, clamp(yawRate * .25, -.31, .31), 5, dt);
    const spd = powered ? boosting ? 122 : 62 : 0;
    state.speed = damp(state.speed, recovery > 0 ? 0 : spd, powered && !recovery ? 1.85 : 2.25, dt);

    if (firing || powered || y > 95) {
      landing = null;
      findCooldown = 0;
    } else if (!roof) {
      findCooldown -= dt;
      if (findCooldown <= 0) {
        landing = findLanding();
        findCooldown = .26;
      }
    }
    let vx = Math.sin(state.heading) * state.speed + impulseX;
    let vz = Math.cos(state.heading) * state.speed + impulseZ;
    impulseX = damp(impulseX, 0, 6, dt);
    impulseZ = damp(impulseZ, 0, 6, dt);
    // 有油门时只检查下一步投影下方的路面，水平轨迹仍由油门、转向和碰撞决定。
    const direct = powered && !firing && !roof && y <= 95 && state.verticalSpeed <= 0;
    const ahead = direct ? [x + vx * dt, z + vz * dt] : null;
    const under = ahead && roadUnder(ahead, point, y, state.heading);
    const safeRoad = under && under.distance <= under.road.w / 2 - 1 && inBounds(ahead);
    const road = under ?? landing;
    // 原版再入末段把升力从 .35 提至 1。城市把同一增益曲线压到候选路面上方 7 米。
    const above = road ? Math.max(0, y - road.floor) : Infinity;
    const nearLandingRoad = safeRoad || (!firing && !roof && landing && state.verticalSpeed <= 0 &&
      Math.hypot(x - landing.point[0], z - landing.point[1]) <= 9);
    const flare = nearLandingRoad ? clamp(1 - above / LANDING_LIFT_HEIGHT, 0, 1) : 0;
    state.landingLift = flare > 0 ? .35 + .65 * flare : 0;
    const verticalTarget = firing ? boosting ? 50 : 40 : dive ? -Math.min(48, 9 + y * .58) : -Math.min(21, 4 + y * .15);
    const brakeMix = flare * flare * (3 - 2 * flare);
    const flareTarget = Math.max(verticalTarget, -(1.6 + above * 1.65));
    const target = verticalTarget + (flareTarget - verticalTarget) * brakeMix;
    const verticalRate = firing ? 2.8 : dive ? 4.7 : 3.4;
    const rollClearance = rolling ? y - roadSurfaceBelow(graph, point, y) : 0;
    const rollRest = ROLL_CLEARANCE + .25;
    // 原版低空起转时先给 2.5 m/s 的托举，再用系数 3 抑制下坠；贴地时留出车身横过来的余量。
    if (rolling && !wasRolling && rollClearance + Math.min(0, state.verticalSpeed) / 3 < rollRest) {
      state.verticalSpeed = Math.max(2.5, state.verticalSpeed);
    }
    wasRolling = rolling;
    const rollTarget = clamp((rollRest - rollClearance) * 3, 0, 3.5);
    const rollAssist = rolling && rollTarget > target;
    state.rollLift = rollAssist ? clamp((9.81 + 3 * (rollTarget - state.verticalSpeed)) / 21, 0, 1) : 0;
    state.verticalSpeed = damp(state.verticalSpeed, rollAssist ? rollTarget : target, rollAssist ? 3 : verticalRate + flare * 8, dt);
    if (y >= ceiling - .02) state.verticalSpeed = Math.min(0, state.verticalSpeed);

    let nextY = clamp(y + state.verticalSpeed * dt, Math.min(.62, road?.floor ?? origin), ceiling);
    let landingYaw = state.heading;
    let touchdown = false, hovering = false;

    if (roof) {
      const escape = roofExit(roof, [x, y, z], roofTarget);
      if (!escape || firing) roof = null;
      else {
        vx = escape[0] * 14;
        vz = escape[2] * 14;
        nextY = Math.max(nextY, roof.high + .09);
      }
    } else if (direct && !rolling) {
      const floor = under?.floor ?? GROUND_HEIGHT;
      // 提前留出贴地高度，跳过被阻挡或制动距离不足的触地点。
      const clear = safeRoad && (nextY > floor + LOW_FLY_HEIGHT || (
        clearance(...ahead, floor) >= 1.65 && hasLandingRunout(graph, under, state.heading, state.speed, steer)));
      const minimum = Math.min(ceiling, clear ? floor : floor + LOW_FLY_HEIGHT);
      touchdown = Boolean(clear && nextY <= floor + TOUCHDOWN_GAP);
      hovering = !clear && nextY <= minimum;
      nextY = touchdown ? floor : Math.max(nextY, minimum);
    } else if (landing) {
      const dx = landing.point[0] - x, dz = landing.point[1] - z;
      const distance = Math.hypot(dx, dz);
      const aim = Math.abs(angleDiff(state.heading, landing.heading)) < Math.PI / 2 ? landing.heading : landing.heading + Math.PI;
      if (above < 25) {
        const mix = clamp((25 - above) / 18, 0, 1);
        const guided = Math.min(18, distance * 3.5) / Math.max(.01, distance);
        vx = damp(vx, dx * guided, 16 * mix, dt * 6);
        vz = damp(vz, dz * guided, 16 * mix, dt * 6);
        landingYaw += damp(0, angleDiff(state.heading, aim), 3.4 * mix, dt);
      }
      if (above < 6 && !rolling) {
        if (distance > 1.35) nextY = Math.max(nextY, landing.floor + LOW_FLY_HEIGHT);
        else nextY = Math.max(nextY, y - (1.6 + above * 1.65) * dt, landing.floor);
        if (distance <= 1.35 && nextY <= landing.floor + TOUCHDOWN_GAP) {
          return finishLanding(landing, aim);
        }
      }
    }

    const start = [x, y, z];
    const end = [x + vx * dt, nextY, z + vz * dt];
    const hit = collide(start, end, BODY_RADIUS, BODY_HEIGHT);
    if (hit) {
      const distance = Math.hypot(end[0] - x, end[1] - y, end[2] - z);
      const t = Math.max(0, hit.t - .075 / Math.max(.075, distance));
      for (let i = 0; i < 3; i++) end[i] = start[i] + t * (end[i] - start[i]);
      const [nx, ny, nz] = hit.normal;
      if (ny > 0 && !firing) {
        roof = hit.box;
        roofTarget = (landing ?? findLanding())?.point;
        landing = null;
        state.verticalSpeed = 0;
      } else if (ny < 0) {
        state.verticalSpeed = -Math.min(8, Math.abs(state.verticalSpeed) * .55);
      } else {
        const rebound = clamp(-(vx * nx + vz * nz) * .36, 4, 24);
        impulseX = nx * rebound;
        impulseZ = nz * rebound;
        state.speed *= .27;
        recovery = .32;
      }
      state.hit = 'building';
    } else if (touchdown) {
      const heading = Math.abs(angleDiff(state.heading, under.heading)) < Math.PI / 2 ? under.heading : under.heading + Math.PI;
      return finishLanding(under, heading, true);
    } else if (hovering) {
      state.verticalSpeed = 0;
    }

    const safeX = clamp(end[0], bounds.minX, bounds.maxX);
    const safeZ = clamp(end[2], bounds.minZ, bounds.maxZ);
    if (safeX !== end[0] || safeZ !== end[2]) {
      const inward = bearing(safeX - end[0], safeZ - end[2]);
      impulseX = Math.sin(inward) * 13;
      impulseZ = Math.cos(inward) * 13;
      state.speed *= .24;
      recovery = .31;
      state.hit = 'boundary';
    }
    if (state.hit) state.hits++;
    state.point = [safeX, safeZ];
    state.y = end[1];
    if (!state.airborne && state.y - roadSurfaceBelow(graph, state.point, state.y) > ROLL_CLEARANCE) state.airborne = true;
    state.alt = Math.max(0, state.y - Math.min(origin, .59));
    state.heading = landingYaw;
    const level = road ? clamp((state.y - road.floor - 2.5) / 12, 0, 1) : 1;
    const pitch = firing ? .13 + Math.max(0, state.verticalSpeed) * .0048 : dive ? -.32 : -.074;
    state.pitch = damp(state.pitch, pitch * level, 5.4, dt);
    return state;
  }

  return { launch, step, cameraPosition, reset() { state = null; }, get state() { return state; } };
}
