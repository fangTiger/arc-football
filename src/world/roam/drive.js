import { along, intersections, projectPoint } from '../road-topology.js';
import { SITE_ROAD_WIDTH, sitePoint, siteUV } from '../site-footprint.js';
import { RING, ROAD_SURFACE_Y } from '../world.js';

const CELL = 48;
const BODY_MARGIN = 1;
const MAX_BOOST = 91;
const STRAIGHT = 25 * Math.PI / 180;
const CORNER_SPEED = 11;
const TURN_SCAN = 27;
const BRAKE = 55;
const EPS = 1e-5;
const angleDiff = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const pointDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const travelHeading = (segment, sign) => segment.heading + (sign < 0 ? Math.PI : 0);
const roadY = (segment, t) => segment.road.y
  ? segment.road.y[segment.i - 1] + t * (segment.road.y[segment.i] - segment.road.y[segment.i - 1]) : 0;

export function roadSurfaceHeight(drive) {
  const { road, y } = drive;
  if (road?.name === 'breakwater' || road?.name === 'dock-apron') return y + .38;
  return road?.y ? y + .55 + road.cls * .04 : ROAD_SURFACE_Y;
}

export function indexRoads(roads) {
  const segments = [], cells = new Map(), junctions = new Map();
  const key = (x, z) => x * 4096 + z;
  for (const road of roads) for (let i = 1; i < road.pts.length; i++) {
    const a = road.pts[i - 1], b = road.pts[i];
    const length = pointDistance(a, b);
    if (length < .01) continue;
    const segment = { a, b, length, heading: bearing(a, b), road, i };
    segments.push(segment);
    const pad = road.w / 2 + 16;
    const x1 = Math.floor((Math.min(a[0], b[0]) - pad) / CELL), x2 = Math.floor((Math.max(a[0], b[0]) + pad) / CELL);
    const z1 = Math.floor((Math.min(a[1], b[1]) - pad) / CELL), z2 = Math.floor((Math.max(a[1], b[1]) + pad) / CELL);
    for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) {
      const cell = key(x, z);
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(segment);
    }
  }
  const nearby = ([x, z]) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  function crossings(segment) {
    if (junctions.has(segment)) return junctions.get(segment);
    const { a, b } = segment, touches = new Map(), candidates = new Set();
    for (let x = Math.floor(Math.min(a[0], b[0]) / CELL); x <= Math.floor(Math.max(a[0], b[0]) / CELL); x++) {
      for (let z = Math.floor(Math.min(a[1], b[1]) / CELL); z <= Math.floor(Math.max(a[1], b[1]) / CELL); z++) {
        for (const other of cells.get(key(x, z)) ?? []) candidates.add(other);
      }
    }
    function junction(t) {
      const id = Math.round(t / EPS);
      if (!touches.has(id)) touches.set(id, { t, point: along(a, b, t), ways: [] });
      return touches.get(id);
    }
    function add(event, edge, t) {
      if (t > EPS) event.ways.push({ edge, t, sign: -1 });
      if (t < 1 - EPS) event.ways.push({ edge, t, sign: 1 });
    }
    add(junction(0), segment, 0);
    add(junction(1), segment, 1);
    for (const other of candidates) {
      if (other === segment) continue;
      for (const [t, u] of intersections(a, b, other.a, other.b)) {
        const bridge = segment.road.name === 'bridge' || other.road.name === 'bridge';
        if (Math.abs(roadY(segment, t) - roadY(other, u)) > (bridge ? 3.01 : .7)) continue;
        const event = junction(t);
        if (!event.ways.some(way => way.edge === segment)) add(event, segment, t);
        add(event, other, u);
      }
    }
    const result = [...touches.values()].sort((l, r) => l.t - r.t);
    junctions.set(segment, result);
    return result;
  }
  return { segments, nearby, crossings };
}

export function projectRoad(p, segment) {
  const { a, b, heading, road } = segment;
  const t = projectPoint(p, a, b);
  const point = along(a, b, t);
  return { point, y: roadY(segment, t), heading, road, segment, t, distance: pointDistance(p, point) };
}

export function roadSurfaceBelow(index, point, height) {
  let surface = -Infinity;
  for (const segment of index.nearby(point)) {
    const hit = projectRoad(point, segment);
    if (hit.distance > hit.road.w / 2) continue;
    const floor = roadSurfaceHeight(hit);
    if (floor <= height + .06 && floor > surface) surface = floor;
  }
  return Number.isFinite(surface) ? surface : ROAD_SURFACE_Y;
}

function nearest(point, segments, score) {
  let best, bestScore = Infinity;
  for (const segment of segments) {
    const hit = projectRoad(point, segment);
    const nextScore = score(hit);
    if (nextScore < bestScore) {
      best = hit;
      bestScore = nextScore;
    }
  }
  return best;
}

const facing = (heading, reference) => Math.abs(angleDiff(reference, heading)) < Math.PI / 2 ? heading : heading + Math.PI;

function ahead(roads, closest, heading, scan, steer) {
  if (!closest) return null;
  let { segment, t } = closest;
  let sign = Math.abs(angleDiff(heading, segment.heading)) < Math.PI / 2 ? 1 : -1;
  let total = 0;
  const visited = new Set();
  for (;;) {
    const events = roads.crossings(segment);
    const incoming = travelHeading(segment, sign);
    let next;
    for (let i = sign > 0 ? 0 : events.length - 1; i >= 0 && i < events.length; i += sign) {
      const event = events[i];
      const leg = (event.t - t) * sign * segment.length;
      if (leg < -EPS || visited.has(event)) continue;
      const distance = total + leg;
      if (distance > scan) return null;
      let straight, left, right, straightRank = Infinity, leftRank = Infinity, rightRank = Infinity;
      for (const way of event.ways) {
        const delta = angleDiff(incoming, travelHeading(way.edge, way.sign));
        const angle = Math.abs(delta);
        if (angle > Math.PI * .82) continue;
        if (angle <= STRAIGHT) {
          const rank = angle + Number(way.edge.road !== segment.road);
          if (rank < straightRank) { straight = way; straightRank = rank; }
        } else if (delta > 0 && angle < leftRank) {
          left = way; leftRank = angle;
        } else if (delta < 0 && angle < rightRank) {
          right = way; rightRank = angle;
        }
      }
      const selected = steer < 0 ? left : steer > 0 ? right : null;
      if (!straight || selected) {
        return { point: event.point, distance, left, right, straight, selected, incoming, segment, sign };
      }
      if (straight.edge === segment) continue;
      visited.add(event);
      next = straight;
      total = distance;
      break;
    }
    if (!next || visited.size > 48) return null;
    ({ edge: segment, t, sign } = next);
  }
}

function junctionWidth(plan) {
  return Math.max(plan?.left?.edge.road.w ?? 0, plan?.right?.edge.road.w ?? 0);
}

export function hasLandingRunout(roads, pose, heading, speed, steer) {
  const braking = speed ** 2 / (2 * BRAKE);
  const plan = ahead(roads, pose, heading, braking + TURN_SCAN, steer);
  if (!plan) return true;
  const setback = Math.max(2, junctionWidth(plan) / 2 + 1);
  const required = plan.selected ? braking - CORNER_SPEED ** 2 / (2 * BRAKE) : braking;
  return required <= 0 || plan.distance - setback >= required;
}

function turnCurve(point, junction) {
  const { edge, t, sign } = junction.selected;
  const available = (sign > 0 ? 1 - t : t) * edge.length;
  const radius = Math.min(available, Math.max(4, Math.min(edge.road.w, junction.segment.road.w) * .66));
  const finish = along(edge.a, edge.b, t + sign * radius / edge.length);
  const turn = { start: point, corner: junction.point, finish, distance: 0, edge, length: 0 };
  let last = point;
  for (let i = 1; i <= 8; i++) {
    const next = curvePoint(turn, i / 8);
    turn.length += pointDistance(last, next);
    last = next;
  }
  return turn;
}

function curvePoint({ start, corner, finish }, t) {
  return along(along(start, corner, t), along(corner, finish, t), t);
}

export function makeStops(roadIndex, places, models, clearance) {
  const bridge = roadIndex.segments.find(({ road }) => road.name === 'bridge').road;
  const breakwater = roadIndex.segments.find(({ road }) => road.name === 'breakwater').road;
  const [pier, towerEnd] = breakwater.pts.slice(-2);
  const setback = 3 / pointDistance(pier, towerEnd);
  const [dockX, dockZ] = places.dock.pos;
  // 没有地块规划的地标，使用体育场南广场、港区门楼、防波堤末端和靠城桥头。
  const fronts = {
    stadium: { door: [0, 86], curb: [0, RING.rz], roadName: 'ring' },
    bridge: { door: bridge.pts[6], curb: bridge.pts[2], roadName: 'bridge' },
    dock: { door: [dockX, dockZ + 14.6], curb: [dockX, dockZ + 24] },
    lighthouse: { door: places.lighthouse.pos, curb: along(towerEnd, pier, setback) },
  };
  const stops = Object.values(places).map(place => {
    const { id } = place, site = models[id]?.site, front = fronts[id];
    const door = site?.entry[0] ?? front?.door ?? place.pos;
    const curb = site ? sitePoint(site, siteUV(site, ...site.entry[2])[0], site.front + SITE_ROAD_WIDTH / 2) : front?.curb ?? door;
    const dedicated = roadIndex.segments.filter(({ road }) => road.site === id || front?.roadName && road.name === front.roadName);
    const hit = nearest(curb, dedicated.length ? dedicated : roadIndex.segments, h =>
      clearance(...h.point, h.y + .4) >= BODY_MARGIN ? h.distance : Infinity)
      ?? nearest(curb, roadIndex.segments, h => h.distance);
    const [x, z] = hit.point, nx = Math.cos(hit.heading), nz = -Math.sin(hit.heading);
    const side = Math.sign((door[0] - x) * nx + (door[1] - z) * nz) || 1;
    const inset = Math.min(hit.road.w / 2 - 1.6, front && !front.roadName ? 2 : 7);
    const edge = [x + nx * side * inset, z + nz * side * inset];
    const point = clearance(...edge, hit.y + .4) >= BODY_MARGIN ? edge : hit.point;
    return { ...hit, point, id, place, door };
  });
  return orderStops(stops);
}

function orderStops(stops) {
  const route = [stops.find(stop => stop.id === 'stadium')];
  const remaining = stops.filter(stop => stop !== route[0]);
  while (remaining.length) {
    const previous = route.at(-1);
    const local = remaining.filter(stop => stop.place.district === previous.place.district);
    const candidates = local.length ? local : remaining;
    const next = candidates.reduce((closest, stop) => pointDistance(stop.point, previous.point) <
      pointDistance(closest.point, previous.point) ? stop : closest);
    route.push(next);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return route;
}

export function createDrive(roads, stops, clearance) {
  let point, heading, y, speed, road, stoppedNear, recovery, brakeStop, junction, turn, heldTurn;
  const allowed = (p, h, prefer) => nearest(p, roads.nearby(p), hit => {
    if (Math.abs(hit.y - h) > 2 || hit.distance > hit.road.w / 2 - BODY_MARGIN ||
        clearance(...p, hit.y + .45) < BODY_MARGIN) return Infinity;
    return hit.distance + Math.abs(hit.y - h) * 3 + (prefer && hit.road !== prefer ? 12 : 0);
  });

  function escapeHeading(direction) {
    const incoming = heading + (direction < 0 ? Math.PI : 0);
    let best = incoming, score = -Infinity;
    const angles = Array.from({ length: 24 }, (_, i) => incoming + i * Math.PI / 12);
    for (const segment of roads.nearby(point)) {
      const hit = projectRoad(point, segment);
      if (hit.distance <= hit.road.w / 2 + 2 && Math.abs(hit.y - y) <= 2) angles.push(hit.heading, hit.heading + Math.PI);
    }
    for (const angle of angles) {
      const dx = Math.sin(angle), dz = Math.cos(angle);
      let distance = 0, elevation = y;
      for (const step of [1.6, 4, 7, 11, 16, 22, 28]) {
        const p = [point[0] + dx * step, point[1] + dz * step];
        const hit = allowed(p, elevation);
        if (!hit) break;
        distance = step;
        elevation = hit.y;
      }
      const rank = distance - Math.abs(angleDiff(incoming, angle)) * 4.5;
      if (rank > score) { score = rank; best = angle; }
    }
    return best + (direction < 0 ? Math.PI : 0);
  }

  function reset(stop, facingAngle = stop.heading) {
    ({ point, y, road } = stop);
    heading = facingAngle;
    speed = recovery = 0;
    junction = turn = heldTurn = null;
    stoppedNear = brakeStop = stop;
  }

  function land(pose, approachSpeed) {
    reset(pose);
    stoppedNear = brakeStop = null;
    // 带油门触地保留空速，随后由正常驾驶逻辑平滑降到路段限速。
    speed = clamp(approachSpeed, 0, pose.powered ? Infinity : 22);
  }

  function update(dt, throttle, steer, boost) {
    const step = Math.min(dt, .05);
    const direction = speed < -1 || speed <= 0 && throttle < 0 ? -1 : 1;
    if (!steer || steer !== heldTurn) heldTurn = null;
    if (throttle < 0) turn = null;
    const approach = [point[0] + Math.sin(heading) * direction * 16, point[1] + Math.cos(heading) * direction * 16];
    // 同路优先，且助舵只跟随与车头相近的路段。
    const guide = nearest(approach, roads.nearby(approach), h => {
      const angle = Math.abs(angleDiff(heading, facing(h.heading, heading)));
      if (Math.abs(h.y - y) >= 2 || h.distance > h.road.w * .5 + 16 || angle > STRAIGHT) return Infinity;
      return h.distance + angle * 8 + (h.road === road ? 0 : 48);
    });
    const delta = guide ? angleDiff(heading, facing(guide.heading, heading)) : 0;
    const sight = Math.max(TURN_SCAN, speed * speed / (2 * BRAKE) + 20);
    const plan = direction > 0 && !turn ? ahead(roads, allowed(point, y, road), heading, sight, steer) : null;
    const streetWidth = junctionWidth(plan);
    const setback = Math.max(2, streetWidth / 2 + 1);
    const remaining = plan && !plan.straight && !plan.selected ? Math.max(0, plan.distance - setback) : Infinity;
    junction = plan && !plan.straight && !plan.selected && plan.distance < setback + 15 && streetWidth
      ? { left: Boolean(plan.left), right: Boolean(plan.right) } : null;
    if (plan?.selected && throttle > 0 && plan.distance <= setback && speed <= CORNER_SPEED + 2) {
      turn = turnCurve(point, plan);
      heldTurn = steer;
    }
    const manual = steer && !heldTurn && (!plan || !streetWidth) && !turn;
    const open = road.cls < 2 && Math.abs(delta) < .18 && !manual;
    const limit = boost && !manual ? (open ? MAX_BOOST : road.cls < 2 ? 65 : 40)
      : manual ? 15 : open ? 44 : road.cls === 2 ? 28 : 19;

    let nearestStop, doorDistance = Infinity;
    for (const stop of stops) {
      if (Math.abs(stop.y - y) > 2.6) continue;
      const distance = pointDistance(point, stop.point);
      const toward = (stop.point[0] - point[0]) * Math.sin(heading) + (stop.point[1] - point[1]) * Math.cos(heading);
      if (distance < doorDistance && (distance < 20 || toward > distance * .35)) {
        doorDistance = distance;
        nearestStop = stop;
      }
    }
    stoppedNear = doorDistance < 20 ? nearestStop : null;
    // 已经慢到站口后，再给油即可离站。持续踩油门也能低速通过。
    if (doorDistance > 24 || steer) brakeStop = null;
    if (throttle === 0 && stoppedNear && Math.abs(speed) < 2) brakeStop = stoppedNear;
    const brake = nearestStop && nearestStop !== brakeStop
      ? Math.sqrt(36 + 2 * 48 * Math.max(0, doorDistance - 16)) : Infinity;
    const junctionBrake = plan?.selected ? Math.sqrt(CORNER_SPEED ** 2 + 2 * BRAKE * Math.max(0, plan.distance - setback))
      : Math.sqrt(2 * BRAKE * remaining);
    const target = throttle > 0 ? Math.min(limit, brake, junctionBrake, turn ? CORNER_SPEED : Infinity) : throttle < 0 ? -13 : 0;
    const rate = Math.abs(target) < Math.abs(speed) || target * speed < 0 ? BRAKE : boost ? 32 : 18;
    speed += clamp(target - speed, -step * rate, step * rate);
    recovery = Math.max(0, recovery - step);

    if (turn) {
      turn.distance = Math.min(turn.length, turn.distance + Math.max(0, speed * step));
      const progress = turn.length ? turn.distance / turn.length : 1;
      const next = curvePoint(turn, progress);
      const hit = allowed(next, y);
      if (hit) {
        heading = bearing(along(turn.start, turn.corner, progress), along(turn.corner, turn.finish, progress));
        point = next;
        ({ y, road } = hit);
        if (progress === 1) {
          road = turn.edge.road;
          turn = null;
        }
      } else {
        speed = 0;
        turn = null;
      }
      return;
    }

    if (manual && !recovery) heading -= steer * step * (Math.abs(speed) > 22 ? 1.15 : 1.9) * direction;
    else if (!recovery && Math.abs(speed) > 1 && guide) {
      const aimPoint = along(approach, guide.point, .85);
      const aimDistance = pointDistance(point, aimPoint);
      const aim = Math.atan2(aimPoint[0] - point[0], aimPoint[1] - point[1]) + (direction < 0 ? Math.PI : 0);
      const correction = aimDistance > 5 ? clamp(angleDiff(heading, aim), -STRAIGHT, STRAIGHT) : delta;
      heading += clamp(correction * 3.6, -2.3, 2.3) * step;
    }

    let travel = speed * step;
    if (travel > remaining) {
      travel = remaining;
      speed = 0;
    }
    const substeps = Math.max(1, Math.ceil(Math.abs(travel) / 1.2));
    for (let i = 0; i < substeps; i++) {
      const next = [point[0] + Math.sin(heading) * travel / substeps, point[1] + Math.cos(heading) * travel / substeps];
      const hit = allowed(next, y, road);
      if (hit) {
        point = next;
        ({ y, road } = hit);
        continue;
      }
      // 越出路缘或进入楼块时，沿原轨迹轻退，再恢复到路面切向。
      const back = [point[0] - Math.sin(heading) * direction * .75, point[1] - Math.cos(heading) * direction * .75];
      if (allowed(back, y)) point = back;
      speed = 0;
      if (manual) heading = escapeHeading(direction);
      recovery = .55;
      break;
    }
  }
  return { reset, land, update, get point() { return point; }, get speed() { return speed; }, get heading() { return heading; },
    get y() { return y; }, get near() { return stoppedNear; }, get road() { return road; }, get junction() { return junction; } };
}
