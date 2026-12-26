import * as THREE from 'three';
import { rng } from '../render/textures.js';
import { createWorker } from './scene-kit.js';

const outfits = ['#7e4e43', '#456f76', '#6a7150', '#8a7459', '#5e5978', '#526276', '#83646c', '#54604e'];
const bodyColors = ['#805039', '#416d88', '#687649', '#773c51', '#475d83', '#8e7543'];
const { clamp } = THREE.MathUtils;
const noPick = () => {};
const hsl = {};
function muted(color) {
  color.getHSL(hsl);
  return color.setHSL(hsl.h, hsl.s * .55, hsl.l * .8);
}
const point = values => new THREE.Vector3(...values);
const frontYaw = (a, b) => Math.atan2(a.z - b.z, b.x - a.x);

export function ambientIntensity(rows, baseline, now) {
  let count = 0;
  for (const { at } of rows) if (at > now - 300_000 && at <= now) count++;
  return clamp(count / baseline, .6, 1.4);
}

function polyline(points) {
  const vertices = points.map(point);
  const segments = vertices.slice(1).map((b, i) => {
    const a = vertices[i];
    return { a, b, length: a.distanceTo(b), yaw: frontYaw(a, b) };
  }).filter(({ length }) => length > 0);
  const length = segments.reduce((sum, segment) => sum + segment.length, 0);
  return { length, sample(distance, result) {
    for (const segment of segments) {
      if (distance <= segment.length || segment === segments.at(-1)) {
        result.lerpVectors(segment.a, segment.b, Math.min(1, distance / segment.length));
        return segment.yaw;
      }
      distance -= segment.length;
    }
    result.copy(vertices[0]);
    return 0;
  } };
}

export const walk = (...points) => ({ path: points, action: 'walk' });
export const work = (action, at, yaw, duration = [2.2, 4.2]) => ({ action, at, yaw, duration });
export const patrol = (...points) => [walk(...points), walk(...points.toReversed())];

function addProp(root, shape, x, y, z, w, h, d, color, roll = false) {
  const node = new THREE.Object3D();
  node.position.set(x, y, z);
  const mesh = new THREE.Object3D();
  mesh.scale.set(w, h, d);
  if (roll) mesh.rotation.x = Math.PI / 2;
  node.add(mesh);
  root.add(node);
  return { node, mesh, shape, color: shape === 'lamp' ? new THREE.Color(color) : muted(new THREE.Color(color)), roll };
}

const vehicle = prop => ['car', 'truck', 'straddle'].includes(prop);

function propsFor(root, type, color) {
  const add = (...args) => addProp(root, ...args);
  const wheels = (x, z, r, w) => [-1, 1].map(side =>
    add('round', x, r / 2, z * side, r, w, r, '#292a2b', true));
  if (type === 'car') return [
    add('box', 0, .58, 0, 3.3, .63, 1.54, color),
    add('box', -.29, 1.04, 0, 1.63, .52, 1.34, '#3b4850'),
    ...[-1, 1].flatMap(side => [
      add('lamp', 1.65, .59, side * .53, .10, .22, .32, '#fff1b8'),
      add('lamp', -1.65, .63, side * .57, .10, .20, .26, '#db4c3c'),
    ]),
    ...wheels(-1.04, .73, .58, .24), ...wheels(1.04, .73, .58, .24),
  ];
  if (type === 'truck') return [
    add('box', 0, .52, 0, 4.5, .37, 1.5, '#3e4753'),
    add('box', 1.53, 1.1, 0, 1.42, 1.15, 1.48, '#b58b4c'),
    add('box', 1.69, 1.38, 0, 1.16, .43, 1.5, '#374958'),
    add('box', -.75, .84, 0, 2.56, .28, 1.53, '#697f89'),
    ...[-1, 1].flatMap(side => [
      add('lamp', 2.25, .73, side * .51, .08, .17, .26, '#ffe8b7'),
      add('lamp', -2.24, .53, side * .58, .08, .16, .21, '#c44b34'),
    ]),
    ...wheels(1.41, .74, .66, .23), ...wheels(-1.34, .74, .66, .23), ...wheels(-1.96, .74, .66, .23),
  ];
  if (type === 'straddle') return [
    add('box', 0, 3.02, 0, 3.48, .22, 2.32, '#a88751'),
    add('box', -.72, 3.22, 0, 1.31, .24, 1.73, '#655a4a'),
    add('lamp', -.93, 3.4, .56, .13, .12, .13, '#c58e49'),
    add('box', 1.12, 2.48, -.67, .99, .81, .83, '#97784c'),
    add('box', 1.63, 2.59, -.67, .042, .38, .72, '#415b65'),
    add('box', -.17, 2.76, 0, 2.16, .13, 1.18, '#666257'),
    ...[-1, 1].flatMap(side => [
      add('box', 0, .69, side * .97, 3.68, .39, .37, '#564f41'),
      add('box', -1.36, 1.87, side * .97, .24, 2.14, .25, '#af8b57'),
      add('box', 1.36, 1.87, side * .97, .24, 2.14, .25, '#af8b57'),
      add('lamp', 1.58, 2.92, side * .93, .12, .14, .15, '#f0c98e'),
      add('lamp', -1.85, .72, side * .97, .10, .14, .16, '#c06545'),
    ]),
    ...wheels(-1.36, .99, .82, .33), ...wheels(1.36, .99, .82, .33),
  ];
  if (type === 'cart') return [
    add('box', 1.04, .39, 0, .83, .09, .62, '#5e625f'),
    add('box', 1.04, .57, 0, .72, .29, .53, '#8d8067'),
    add('box', .67, .72, 0, .07, .69, .08, '#606761'),
    add('box', .67, 1.06, 0, .065, .065, .65, '#606761'),
    ...wheels(.73, .29, .29, .09), ...wheels(1.34, .29, .29, .09),
  ];
  if (type === 'satchel') return [
    add('box', -.20, 1.17, 0, .23, .37, .37, '#907653'),
    add('box', -.24, 1.29, 0, .25, .13, .39, '#6c583e'),
    add('box', .16, 1.24, .135, .035, .48, .064, '#816b4c'),
  ];
  if (type === 'box') return [add('box', .47, 1.22, 0, .37, .32, .45, '#9f8358')];
  return [];
}

const primitive = {
  box: () => new THREE.BoxGeometry(),
  lamp: () => new THREE.BoxGeometry(),
  round: () => new THREE.CylinderGeometry(.5, .46, 1, 6),
  ball: () => new THREE.SphereGeometry(.5, 8, 5),
};

export function createAmbient({ scene, actors, paths = {}, loops = {}, recent = () => [], baseline = 10, seed = 1, minimum = 0, minimumTraffic = 0, blocked, occlusion }) {
  const group = new THREE.Group();
  group.name = 'venue-ambient';
  scene?.add(group);
  const random = rng(seed);
  const compiled = new Map();
  const batches = new Map(), faded = new Map();
  const pickBlockers = new Map();
  const fadedActors = [];
  const material = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .86 });
  const lights = actors.some(actor => vehicle(actor.prop)) ? new THREE.MeshBasicMaterial({ color: '#fff' }) : null;
  const position = new THREE.Vector3(), projected = new THREE.Vector3();
  let mounted = true, suspended = false, clock = 0, checkedAt = -Infinity, intensity = .6, moving = 0, visible = 0;
  const assistance = new Map();

  function compile(source) {
    if (!compiled.has(source)) compiled.set(source, polyline(paths[source] ?? source));
    return compiled.get(source);
  }

  function slotsFor(worker) {
    const slots = [], geometries = new Set(), materials = new Set();
    worker.root.traverse(node => {
      if (!node.isMesh) return;
      slots.push({ mesh: node, shape: node.userData.primitive, color: muted(node.material.color.clone()),
        shirt: ['torso', 'upper', 'fore'].includes(node.name) });
      geometries.add(node.geometry);
      materials.add(node.material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const source of materials) source.dispose();
    return slots;
  }

  function duration(person, step) {
    const [min, max] = step.duration ?? [2, 3];
    return min + person.random() * (max - min);
  }

  const people = actors.map((actor, index) => {
    const actorSeed = Math.floor(random() * 0xffffffff);
    const choice = outfits[Math.floor(random() * outfits.length)];
    const car = vehicle(actor.prop);
    const worker = car || actor.model ? null : createWorker({
      clothing: choice, helmet: '#a8966e', seed: actorSeed, casual: !actor.uniform, lowPoly: true,
      ...actor.appearance,
    });
    const root = worker?.root ?? new THREE.Group();
    root.scale.setScalar(actor.scale ?? (car ? 1 : .92 + random() * .16));
    const props = actor.model?.((...args) => addProp(root, ...args)) ??
      propsFor(root, actor.prop, bodyColors[index % bodyColors.length]);
    const mail = worker && actor.mail && addProp(worker.hand, 'box', .09, -.022, 0, .23, .015, .15, '#d2b68f');
    if (mail) props.push(mail);
    const held = worker ? (actor.held ?? []).map(([action, shape, size, color]) => {
      const item = addProp(worker.hand, shape, .11, -.025, 0, ...size, color);
      item.mesh.visible = false;
      props.push(item);
      return { action, mesh: item.mesh };
    }) : [];
    const slots = [...(worker ? slotsFor(worker) : []), ...props];
    const sequence = typeof actor.loop === 'string' ? loops[actor.loop] : actor.loop;
    const steps = (sequence ?? []).map(step => ({
      ...step, route: step.path ? compile(step.path) : null, anchor: step.at ? point(step.at) : null,
    }));
    const person = { actor, root, props, slots, worker, mail, held, steps, index, car,
      random: rng(actorSeed), clothing: outfits.indexOf(choice), speed: actor.pace ?? (actor.speed ?? 1.54) * (.87 + random() * .26),
      offset: random() * 20, step: 0, elapsed: 0, distance: 0, rolling: 0, visible: false,
    };
    if (steps.length) {
      const step = steps[0];
      person.hold = duration(person, step);
      if (step.route) {
        person.distance = step.route.length * (actor.phase ?? random() * .85);
        root.rotation.y = step.route.sample(person.distance, root.position);
      } else if (step.anchor) {
        root.position.copy(step.anchor);
        root.rotation.y = step.yaw ?? 0;
      }
    }
    return person;
  });
  group.userData.people = people; // 写实层据此换成真人
  const props = people.filter(person => person.car);
  const humans = people.filter(person => !person.car);
  const pedestrians = [], seated = [];
  for (let i = 0; i < humans.length; i++) {
    const person = humans[i];
    person.humanIndex = i;
    (person.actor.seat ? seated : pedestrians).push(person);
  }

  const capacity = new Map();
  for (const { slots } of people) for (const { shape } of slots) capacity.set(shape, (capacity.get(shape) ?? 0) + 1);
  const translucent = occlusion ? material.clone() : null;
  if (translucent) {
    translucent.transparent = true;
    translucent.depthWrite = false;
  }
  function addBatch(collection, geometry, material, shape, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    collection.set(shape, mesh);
    if (pedestrians.length) pickBlockers.set(mesh, 0);
    else mesh.raycast = noPick;
    group.add(mesh);
  }
  for (const [shape, count] of capacity) {
    const geometry = primitive[shape]();
    addBatch(batches, geometry, shape === 'lamp' ? lights : material, shape, count);
    if (occlusion && shape !== 'lamp') addBatch(faded, geometry, translucent, shape, count);
  }

  function nextStep(person) {
    person.step = (person.step + 1) % person.steps.length;
    person.elapsed = person.distance = 0;
    person.hold = duration(person, person.steps[person.step]);
  }

  function move(person, goal, dt, speed) {
    const { root } = person;
    const distance = root.position.distanceTo(goal);
    if (distance < .025) return false;
    root.rotation.y = frontYaw(root.position, goal);
    root.position.lerp(goal, Math.min(1, speed * dt / distance));
    return true;
  }

  function advance(person, dt) {
    const { root, actor, worker, car } = person;
    const speed = person.speed * (car ? 1 : intensity);
    const step = person.steps[person.step];
    let stride = false, walkSpeed, reach, recast, action = step?.action ?? 'wait', paused = false;
    const job = assistance.get(person);
    if (job) {
      const goal = job.returning ? job.original : job.goal;
      stride = move(person, goal, dt, speed);
      action = stride ? 'walk' : 'operate';
      if (!stride) {
        if (job.returning) {
          root.rotation.y = job.yaw;
          assistance.delete(person);
        } else {
          root.rotation.y = job.face;
          job.remaining -= dt;
          job.returning = job.remaining <= 0;
        }
      }
    } else if (actor.pose) {
      const target = actor.pose(clock);
      root.position.set(...target.at);
      root.rotation.y = target.yaw;
      action = target.action;
      reach = target.reach;
      stride = action === 'walk';
      walkSpeed = target.speed;
      recast = target.recast;
    } else if (actor.track) {
      const target = actor.track(root.position, dt, speed);
      recast = target.recast;
      position.set(...target.at);
      if (target.snap) root.position.copy(position);
      else stride = move(person, position, dt, speed);
      action = stride ? 'walk' : target.action ?? 'wait';
      if (!stride) root.rotation.y = target.yaw ?? root.rotation.y;
    } else if (step.route) {
      const next = person.distance + dt * speed;
      const distance = actor.wrap ? next % step.route.length : Math.min(step.route.length, next);
      const yaw = step.route.sample(distance, position);
      paused = blocked?.(position, actor, root.position) ?? false;
      person.yielding = paused === 'yield';
      person.driving = car && !paused;
      if (!paused) {
        root.rotation.y = yaw;
        root.position.copy(position);
        stride = true;
        person.distance = distance;
        if (distance >= step.route.length) nextStep(person);
      }
    } else {
      paused = blocked?.(root.position, actor, root.position) ?? false;
      if (!paused) {
        root.position.copy(step.anchor);
        root.rotation.y = step.yaw ?? root.rotation.y;
        person.elapsed += dt;
        if (person.elapsed >= person.hold) nextStep(person);
      }
    }
    action = actor.chooseAction?.(action, clock) ?? action;
    if (recast) {
      person.clothing = (person.clothing + 1 + Math.floor(person.random() * (outfits.length - 1))) % outfits.length;
      for (const slot of person.slots) if (slot.shirt) muted(slot.color.set(outfits[person.clothing]));
    }
    const poseTime = clock + person.offset;
    if (worker) {
      worker.update(dt, poseTime, stride ? walkSpeed ?? 2.7 + speed : 0,
        { ballYaw: Math.sin(poseTime * .79) * (action === 'wait' ? .52 : .19) });
      const pose = paused ? 'wait' : action === 'walk' && actor.carrying?.() ? 'carry' : action;
      worker.ambientPose(pose, poseTime, dt);
      person.shown = pose;
      for (const item of person.held) item.mesh.visible = item.action === pose;
      if (reach) worker.reach(reach, 1);
      // 分拣员伸到格口时放下封套，收手后再从托盘取一封。
      if (person.mail && actor.mail === 'sort') {
        person.mail.mesh.visible = Math.sin(poseTime * 4.8 - .30) < .66;
      }
    }
    if (stride) person.rolling += dt * speed;
    for (const part of person.props) if (part.roll) {
      part.node.rotation.z = -2 * person.rolling / part.mesh.scale.x;
    }
    // 等候动作也在改变重心和视线。被交易挡住时单列为暂停。
    return !car && !paused;
  }

  function update(dt, now) {
    if (suspended || !mounted) return;
    dt = Math.min(.1, Math.max(0, dt));
    if (now < checkedAt || now - checkedAt >= 1000) {
      intensity = ambientIntensity(recent(), baseline, now);
      checkedAt = now;
    }
    clock += dt;
    const humanLimit = Math.min(humans.length, Math.max(minimum, Math.ceil(humans.length * intensity)));
    const traffic = Math.min(props.length, Math.max(minimumTraffic, Math.ceil(props.length * intensity)));
    if (translucent) translucent.opacity = occlusion.opacity();
    for (const target of batches.values()) target.count = 0;
    for (const target of faded.values()) target.count = 0;
    fadedActors.length = 0;
    moving = visible = 0;
    function render(list, limit) {
      for (let i = 0; i < list.length; i++) {
        const person = list[i];
        person.visible = (person.humanIndex ?? i) < limit && (person.actor.visible?.() ?? true);
        if (!person.visible) continue;
        moving += Number(advance(person, dt));
        if (person.yielding) continue;
        if (!person.car) visible++;
        person.root.updateMatrixWorld(true);
        const obstructing = !person.car && translucent?.opacity < 1 && occlusion.test(person.root.position);
        const collection = obstructing ? faded : batches;
        if (obstructing) fadedActors.push(person.index);
        person.actor.onPose?.(person.worker?.hand, person.root.rotation.y, person.root);
        if (person.car) person.actor.onCarPose?.(person.root.position, person.root.rotation.y, person.root.scale.x);
        for (const { mesh, shape, color } of person.slots) {
          if (!mesh.visible) continue;
          const target = collection.get(shape), offset = target.count++;
          target.setMatrixAt(offset, mesh.matrixWorld);
          target.setColorAt(offset, color);
        }
      }
    }
    render(pedestrians, humanLimit);
    // 席位角色有自己的交互。只将前面写入的可见、未避让路人计为遮挡。
    for (const mesh of pickBlockers.keys()) pickBlockers.set(mesh, mesh.count);
    render(seated, humanLimit);
    render(props, traffic);
    for (const collection of [batches, faded]) for (const mesh of collection.values()) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  return {
    group, update, pickBlockers,
    stats: () => ({ actors: visible, moving: suspended ? 0 : moving }),
    ...(occlusion && { occlusion: () => ({
      actors: [...fadedActors], opacities: fadedActors.map(() => translucent.opacity),
    }) }),
    suspend() { suspended = true; },
    resume() { suspended = false; checkedAt = -Infinity; },
    assist(at, face, seconds, candidates) {
      const goal = point(at);
      let person, closest = Infinity;
      for (const candidate of humans) {
        if (!candidate.visible || !candidates.includes(candidate.index)) continue;
        const distance = candidate.root.position.distanceToSquared(goal);
        if (distance < closest) { closest = distance; person = candidate; }
      }
      if (!person) return;
      const current = assistance.get(person);
      assistance.set(person, { goal, face, remaining: seconds,
        original: current?.original ?? person.root.position.clone(), yaw: current?.yaw ?? person.root.rotation.y });
    },
    finishAssistance() {
      for (const job of assistance.values()) job.returning = true;
    },
    carNear(x, z) {
      return props.some(({ root, visible, yielding }) =>
        visible && !yielding && Math.abs(root.position.x - x) < .3 && Math.abs(root.position.z - z) < 5);
    },
    framing(camera, canvas, height) {
      const rect = canvas.getBoundingClientRect();
      group.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      const inView = point => Math.abs(point.x) < .98 && Math.abs(point.y) < .98 && Math.abs(point.z) < 1;
      const onCanvas = point => document.elementFromPoint(rect.left + (1 + point.x) * rect.width / 2,
        rect.top + (1 - point.y) * rect.height / 2) === canvas;
      let humans = 0, cars = 0;
      for (const { root, car, driving, slots, visible, yielding } of people) {
        if (!visible || yielding) continue;
        projected.copy(root.position);
        if (car) projected.y += .65;
        projected.applyMatrix4(group.matrixWorld).project(camera);
        if (!inView(projected)) continue;
        if (car) {
          if (driving && onCanvas(projected)) cars++;
          continue;
        }
        const feet = projected.y;
        const head = slots.find(({ mesh }) => mesh.name === 'head').mesh;
        projected.set(0, .5, 0).applyMatrix4(head.matrixWorld).applyMatrix4(group.matrixWorld).project(camera);
        if (inView(projected) && onCanvas(projected) && (projected.y - feet) * rect.height / 2 >= height) humans++;
      }
      return { humans, cars };
    },
    screenPoint(camera, canvas, { minX = -Infinity } = {}) {
      const rect = canvas.getBoundingClientRect();
      group.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      let best, score = Infinity;
      for (const person of humans) {
        if (!person.visible || person.yielding || person.actor.seat) continue;
        for (const { mesh } of person.slots) {
          if (mesh.name !== 'torso' && mesh.name !== 'head') continue;
          projected.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(group.matrixWorld).project(camera);
          if (Math.abs(projected.x) >= 1 || Math.abs(projected.y) >= 1 || Math.abs(projected.z) >= 1) continue;
          const x = rect.left + (1 + projected.x) * rect.width / 2;
          const y = rect.top + (1 - projected.y) * rect.height / 2;
          if (x < minX || document.elementFromPoint(x, y) !== canvas) continue;
          const distance = Math.abs(projected.x) + .1 * Math.abs(projected.y);
          if (distance < score) { score = distance; best = [x, y]; }
        }
      }
      return best;
    },
    dispose() {
      mounted = false;
      group.removeFromParent();
      for (const mesh of faded.values()) mesh.dispose();
      for (const mesh of batches.values()) { mesh.dispose(); mesh.geometry.dispose(); }
      translucent?.dispose();
      material.dispose();
      lights?.dispose();
    },
  };
}
