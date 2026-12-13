import { Box3, PerspectiveCamera, Vector3 } from 'three';

const DEG = Math.PI / 180;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

function eachArchitectureBox(group, visit) {
  const scratch = new Box3();
  group.traverse(object => {
    if (!object.isMesh || object.userData.groundGlow || ![].concat(object.material).some(m => m.depthWrite && !m.transparent)) return;
    const { geometry } = object;
    if (object.isInstancedMesh && !object.boundingBox) object.computeBoundingBox();
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    scratch.copy(object.boundingBox ?? geometry.boundingBox).applyMatrix4(object.matrixWorld);
    if (scratch.max.y - scratch.min.y > .25 && scratch.min.y < 500) visit(scratch, object);
  });
}

function architectureBounds(group) {
  const bounds = new Box3();
  eachArchitectureBox(group, box => bounds.union(box));
  bounds.min.y = Math.max(0, bounds.min.y);
  return bounds;
}

export function flightArchitecture(models, towers, bridgeTops) {
  const lots = [];
  const collect = group => eachArchitectureBox(group, ({ min, max }, object) => {
    const w = max.x - min.x, d = max.z - min.z, h = max.y - min.y;
    if (object.userData.exteriorDetail || h < 3.2 || Math.min(w, d) < 2.5) return;
    lots.push({ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, y: Math.max(0, min.y), w, d, h });
  });
  collect(towers);
  // 尖顶比车宽更窄，单独计入碰撞和飞行上限。
  eachArchitectureBox(towers, ({ min, max }) => {
    if (max.y - min.y < 28 || Math.min(max.x - min.x, max.z - min.z) >= 2.5) return;
    lots.push({ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, y: min.y, w: 2.8, d: 2.8, h: max.y - min.y });
  });
  for (const { group } of Object.values(models)) collect(group.getObjectByName('near') ?? group);
  for (const top of bridgeTops) for (const offset of [-14, 14]) {
    lots.push({ x: top.x + offset, z: top.z, y: top.y - 72, w: 3, d: 3, h: 72 });
  }
  return lots;
}

function boxPoints({ min, max }) {
  const points = [];
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push(new Vector3(x, y, z));
  return points;
}

function carPoints(stop, heading) {
  const [x, z] = stop.point, s = Math.sin(heading), c = Math.cos(heading);
  const points = [];
  for (const w of [-1.27, 1.27]) for (const l of [-2.45, 2.45]) for (const y of [.4, 2.05]) {
    points.push(new Vector3(x + w * c + l * s, stop.y + y, z - w * s + l * c));
  }
  return points;
}

function project(points, camera) {
  const point = new Vector3();
  const rect = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) {
    point.copy(p).applyMatrix4(camera.matrixWorldInverse);
    if (point.z >= -.35) return [-Infinity, -Infinity, Infinity, Infinity];
    point.applyMatrix4(camera.projectionMatrix);
    rect[0] = Math.min(rect[0], point.x);
    rect[1] = Math.min(rect[1], point.y);
    rect[2] = Math.max(rect[2], point.x);
    rect[3] = Math.max(rect[3], point.y);
  }
  return rect;
}

// 平视车辆和建筑立面，俯仰角由车底与地标屋顶共同确定。
function fit(camera, eye, door, points) {
  const yaw = Math.atan2(door.x - eye.x, door.z - eye.z);
  const forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  let lo = Infinity, hi = -Infinity;
  for (const point of points) {
    const dx = point.x - eye.x, dz = point.z - eye.z;
    const pitch = Math.atan2(point.y - eye.y, dx * forward.x + dz * forward.z);
    lo = Math.min(lo, pitch);
    hi = Math.max(hi, pitch);
  }
  const target = eye.clone().addScaledVector(forward, 55);
  target.y += 55 * Math.tan((lo + hi) / 2);
  camera.position.copy(eye);
  camera.fov = 90;
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const [left, bottom, right, top] = project(points, camera);
  const required = 2 * Math.atan(Math.max(-left / .88, right / .88, -bottom / .85, top / .88)) / DEG;
  camera.fov = clamp(required, 43, 108);
  camera.updateProjectionMatrix();
  return { eye, target, fov: camera.fov, required };
}

function obstruction(eye, end, blocked) {
  const steps = Math.ceil(eye.distanceTo(end) / 3.5);
  const sample = new Vector3();
  for (let i = 0; i < steps; i++) if (blocked(sample.lerpVectors(eye, end, i / steps))) return true;
  return false;
}

export function createArrivalFraming(models, bridgeTops, clearance) {
  const buildings = Object.fromEntries(Object.entries(models).map(([id, model]) => [id, architectureBounds(model.group)]));
  // 大桥没有门楼。把近岸桥头、两座斜拉塔和中间跨纳入低机位构图。
  const bridge = new Box3();
  for (const top of bridgeTops) {
    bridge.expandByPoint(top.clone().add(new Vector3(-17, -72, 0)));
    bridge.expandByPoint(top.clone().add(new Vector3(17, 0, 0)));
  }
  buildings.bridge = bridge;
  const probe = new PerspectiveCamera(60, 1, .35, 5200);

  return (stop, aspect, fixedHeading) => {
    probe.aspect = aspect;
    const bounds = buildings[stop.id];
    let building = boxPoints(bounds);
    if (stop.id === 'clock') {
      // 圆形广场比塔身宽。分别包围塔座与钟面，避免广场的宽度被带到塔顶。
      const plinth = bounds.clone(), tower = bounds.clone();
      plinth.max.y = 4;
      const center = bounds.getCenter(new Vector3());
      tower.min.set(center.x - 16, 2, center.z - 11);
      tower.max.x = center.x + 16;
      tower.max.z = center.z + 11;
      building = [...boxPoints(plinth), ...boxPoints(tower)];
    }
    const [x, z] = stop.point;
    const door = new Vector3(stop.door[0], stop.y + 3.5, stop.door[1]);
    const base = new Vector3(x, stop.y + 1.4, z);
    const facade = Math.atan2(x - door.x, z - door.z);
    const otherBuildings = Object.entries(buildings).filter(([id]) => id !== stop.id).map(([, box]) => box);
    const blocked = p => clearance(p.x, p.z, p.y) < 1 || otherBuildings.some(box => box.containsPoint(p));
    const height = bounds.max.y - bounds.min.y;
    const preferDistance = stop.id === 'lighthouse' ? 19 : clamp(14 + height * .1 - base.distanceTo(door) * .08, 15, 31);
    const preferHeight = stop.id === 'lighthouse' ? 7.4 : clamp(7.6 + height * .033, 8, 12);
    // 钟楼南侧隔街就是报刊亭，绕到对角保留塔底和门前的视线。
    const angles = stop.id === 'clock' ? [-53, 53, -60, 60, -66, 66, -45, 45]
      : stop.id === 'lighthouse' ? [-13, 0, -24, 13, 24]
        : [24, -24, 39, -39, 13, -13, 53, -53, 66, -66, 0];
    let best, bestScore = Infinity;

    for (const angle of angles) {
      const yaw = facade + angle * DEG;
      for (const distance of [13, 17, 21, 26, 32, 40, 50, 64, 80]) {
        const eye = new Vector3(x + Math.sin(yaw) * distance, stop.y + preferHeight, z + Math.cos(yaw) * distance);
        const dot = (eye.x - x) * Math.sin(stop.heading) + (eye.z - z) * Math.cos(stop.heading);
        const heading = fixedHeading ?? (dot < 0 ? stop.heading : stop.heading + Math.PI);
        const behind = (x - eye.x) * Math.sin(heading) + (z - eye.z) * Math.cos(heading);
        const car = carPoints(stop, heading);
        const view = fit(probe, eye, door, [...building, ...car, door]);
        if (view.required >= 179) continue;
        const carRect = project(car, probe), landmarkRect = project(building, probe);
        const carY = (carRect[1] + carRect[3]) / 2;
        const bodyHeight = landmarkRect[3] - landmarkRect[1];
        const goodCar = carY < -.13 && carY > -.85;
        const occlusion = Number(obstruction(eye, base, blocked)) * 1000 + Number(obstruction(eye, door, blocked)) * 320;
        const score = occlusion + Math.max(0, view.required - 103) * 60 + Math.max(0, 2 - behind) * 180
          + Math.abs(distance - preferDistance) * .48 + Math.abs(Math.abs(angle) - 30) * .18
          + Math.max(0, view.fov - 78) * .4 + (goodCar ? 0 : 10 + Math.abs(carY) * 10)
          + Math.max(0, .48 - bodyHeight) * 34;
        if (score < bestScore) {
          bestScore = score;
          best = { ...view, heading, car, building, door, base, blocked: occlusion !== 0 };
        }
      }
    }
    return best;
  };
}

export function arrivalDiagnostics(view, camera) {
  const { car, building, door, base, heading, blocked } = view;
  const behind = (base.x - camera.position.x) * Math.sin(heading) + (base.z - camera.position.z) * Math.cos(heading);
  return { car: project(car, camera), landmark: project(building, camera), door: project([door], camera), behind, blocked };
}
