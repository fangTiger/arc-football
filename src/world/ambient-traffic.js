import * as THREE from 'three';
import { rng } from './kit.js';
import { LAMP_GLSL, LAMP_U } from './facade.js';
import { isMarketTrafficRoad, marketCrossing, marketSpeed } from './market-crossing.js';

const textureWidth = 512;
const fleetSize = 660;
const paints = ['#647b91', '#cbcabd', '#769089', '#976559', '#454e60', '#a38b67', '#596986'];

function lanePoints(road, direction) {
  const vertices = road.pts;
  const points = [], distances = [0];
  const loop = vertices.length > 2 && Math.hypot(vertices[0][0] - vertices.at(-1)[0], vertices[0][1] - vertices.at(-1)[1]) < .01;
  let length = 0;
  for (let i = 0; i < vertices.length; i++) {
    const [x, z] = vertices[i];
    const a = vertices[i === 0 && loop ? vertices.length - 2 : Math.max(0, i - 1)];
    const b = vertices[i === vertices.length - 1 && loop ? 1 : Math.min(vertices.length - 1, i + 1)];
    const lane = direction * road.w * .235 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    const point = [x - (b[1] - a[1]) * lane, (road.y?.[i] ?? 0) + .56 + road.cls * .04, z + (b[0] - a[0]) * lane];
    if (i) {
      length += Math.hypot(point[0] - points[i - 1][0], point[2] - points[i - 1][2]);
      distances.push(length);
    }
    points.push(point);
  }
  return { road, direction, points, distances, length, loop };
}

export function packTraffic(roads, waterfront) {
  // 桥面继续使用交易车辆，氛围车流集中在滨海与放射主路。
  const selected = roads.filter(road => road.name !== 'bridge' && road.name !== 'ramp'
    && road.name !== 'island' && (road.cls < 2 || (road.cls === 2 && road.zone !== 'sub') || road.name === 'site-edge' || isMarketTrafficRoad(road)));
  const pairs = [...selected, ...waterfront].map(road => {
    const lanes = [lanePoints(road, 1), lanePoints(road, -1)];
    const length = (lanes[0].length + lanes[1].length) * .5;
    const shore = waterfront.includes(road);
    const approach = road.name === 'bridge-approach';
    const market = isMarketTrafficRoad(road);
    const spacing = approach ? 46 : shore ? 500 : road.name === 'ring' ? 55
      : road.name === 'shore' ? 105 : road.name === 'radial' ? 100
      : road.name === 'site-edge' ? 820 : road.cls === 0 ? 290 : road.cls === 1 ? 165 : road.zone === 'city' ? 1300 : 420;
    return { lanes, length, spacing, market, shore, approach };
  }).filter(pair => pair.length >= 34);
  const weight = pairs.reduce((sum, pair) => sum + (pair.market ? 0 : pair.length / pair.spacing), 0);
  const routes = [], vehicles = [];
  const random = rng(1847);
  let remainder = .5;
  for (const { lanes, length, spacing, market, shore, approach } of pairs) {
    const crossing = market && marketCrossing(lanes[0].road);
    const quota = crossing ? crossing.carsPerLane : length / spacing * fleetSize / (2 * weight);
    const count = Math.min(Math.max(approach ? 3 : shore ? 1 : 0, Math.floor(quota + remainder)),
      Math.floor(length / (market ? 46 : 22)));
    remainder = (quota + remainder) % 1;
    if (!count) continue;
    const timed = crossing && crossing.fraction > 0 && crossing.fraction < 1;
    for (const route of lanes) {
      routes.push(route);
      const offset = timed ? (route.direction > 0 ? crossing.fraction : 1 - crossing.fraction) * count : random();
      const speed = timed ? marketSpeed : (shore ? 12 : market ? marketSpeed : route.road.cls === 0 ? 22
        : route.road.cls === 1 ? 14 : 10) * (.89 + random() * .22);
      const stagger = Math.floor(random() * 4);
      for (let i = 0; i < count; i++) {
        const variant = random(), jitter = timed ? 0 : (random() - .5) * .48;
        const phase = ((i + offset + jitter) / count + 1) % 1;
        const kind = (market && i === 0 && route.direction === -1) || variant > .987 ? 2
          : (market && i === 0) || variant < .075 ? 1 : 0;
        vehicles.push({ route, speed, phase, kind, tier: (i + stagger) % 4, paint: paints[Math.floor(random() * paints.length)] });
      }
    }
  }
  // 交替保留每条车道上的车辆，降档后依旧双向通行。
  vehicles.sort((a, b) => (a.tier % 2) - (b.tier % 2) || a.tier - b.tier);
  return { routes, vehicles };
}

// 车道采样和行人路径共用贴地建筑的旋转占地范围。
export function footprintClearance(buildings) {
  const cells = new Map(), cellSize = 100;
  const key = (x, z) => x * 4096 + z;
  for (const { x, z, w, d, rot = 0, y = 0, h = Infinity } of buildings) {
    const r = Math.hypot(w, d) * .5 + 4;
    const box = { x, z, w: w * .5, d: d * .5, y, top: y + h, c: Math.cos(rot), s: Math.sin(rot) };
    for (let ix = Math.floor((x - r) / cellSize); ix <= Math.floor((x + r) / cellSize); ix++) {
      for (let iz = Math.floor((z - r) / cellSize); iz <= Math.floor((z + r) / cellSize); iz++) {
        const k = key(ix, iz);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(box);
      }
    }
  }
  return (x, z, y = .4) => {
    const boxes = cells.get(key(Math.floor(x / cellSize), Math.floor(z / cellSize)));
    let nearest = Infinity;
    for (const b of boxes ?? []) {
      if (b.y > y + 4.3 || b.top < y + .10) continue;
      const dx = x - b.x, dz = z - b.z;
      nearest = Math.min(nearest, Math.max(Math.abs(dx * b.c - dz * b.s) - b.w, Math.abs(dx * b.s + dz * b.c) - b.d));
    }
    return nearest;
  };
}

function trackTexture(routes, clearance) {
  const samples = [];
  for (const route of routes) {
    const { length, points, distances } = route;
    const steps = Math.max(1, Math.ceil(length / 4));
    const step = length / steps;
    route.texel = samples.length / 4;
    route.steps = steps;
    const blocked = new Float32Array(steps + 1);
    let i = 0;
    for (let j = 0; j <= steps; j++) {
      const distance = j * length / steps;
      while (i + 2 < points.length && distances[i + 1] < distance) i++;
      const t = (distance - distances[i]) / Math.max(.001, distances[i + 1] - distances[i]);
      const [a, b] = [points[i], points[i + 1]];
      const [x, y, z] = a.map((v, axis) => THREE.MathUtils.lerp(v, b[axis], t));
      samples.push(x, y, z, 1);
      blocked[j] = clearance(x, z, y) < 2.2 ? 0 : Infinity;
    }
    // 淡出在车头接触楼之前结束，车尾完全驶离后再淡入。
    for (let j = 1; j <= steps; j++) blocked[j] = Math.min(blocked[j], blocked[j - 1] + step);
    for (let j = steps - 1; j >= 0; j--) blocked[j] = Math.min(blocked[j], blocked[j + 1] + step);
    for (let j = 0; j <= steps; j++) {
      samples[(route.texel + j) * 4 + 3] = THREE.MathUtils.smoothstep(blocked[j], 10, 20);
    }
  }
  const height = Math.max(1, Math.ceil(samples.length / (4 * textureWidth)));
  const buffer = new Float32Array(textureWidth * height * 4);
  buffer.set(samples);
  const texture = new THREE.DataTexture(buffer, textureWidth, height, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

const vehicleVertex = `
  uniform sampler2D uRoute;
  uniform float uTime;
  attribute vec4 aLane;
  attribute vec2 aCar;
  varying float vFade;
  vec4 routePoint(int i) {
    return texelFetch(uRoute, ivec2(i % ${textureWidth}, i / ${textureWidth}), 0);
  }
  void vehicle(out vec3 anchor, out vec2 forward, out vec2 right, out vec2 size) {
    float raw = fract(aCar.x + uTime * abs(aLane.w) / aLane.z);
    float along = aLane.w > 0. ? raw : 1. - raw;
    float steps = abs(aLane.y);
    float at = along * steps;
    int i = int(min(floor(at), steps - 1.));
    vec4 a = routePoint(int(aLane.x) + i), b = routePoint(int(aLane.x) + i + 1);
    vec4 samplePoint = mix(a, b, at - float(i));
    anchor = samplePoint.xyz;
    forward = normalize((b - a).xz) * sign(aLane.w);
    // 局部 +X 随车头 +Z 旋转，车道偏移已在纹理里。
    right = vec2(forward.y, -forward.x);
    size = aCar.y > 1.5 ? vec2(2.54, 10.7) : vec2(1.85, 4.55);
    float fadeLength = min(19., aLane.z * .18);
    vFade = samplePoint.w * (aLane.y < 0. ? 1. : smoothstep(0., fadeLength, min(raw, 1. - raw) * aLane.z));
  }
`;

// 同一网格通过部件编号区分底盘、车身、两排窗和车顶。
function partsGeometry(source, parts) {
  const positions = [], ids = [], indices = [];
  for (let part = 0; part < parts; part++) {
    for (const value of source.attributes.position.array) positions.push(value);
    for (let i = 0; i < source.attributes.position.count; i++) ids.push(part);
    for (const index of source.index.array) indices.push(index + part * source.attributes.position.count);
  }
  source.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(ids, 1));
  geometry.setIndex(indices);
  return geometry;
}

const bodyVertex = `
  ${vehicleVertex}
  attribute float aPart;
  varying vec3 vPaint, vLocal, vWorld;
  varying float vPart, vKind;
  void main() {
    vec3 anchor;
    vec2 forward, right, size;
    vehicle(anchor, forward, right, size);
    bool bus = aCar.y > 1.5;
    bool taxi = aCar.y > .5 && !bus;
    vec3 p = position;
    if (aPart < 2.) {
      p.xy *= vec2(size.x * 1.01, bus ? .81 : .54);
      p.y += bus ? .42 : .28;
      p.z = position.z * (bus ? 1.2 : .77) + size.y * (aPart < 1. ? -.32 : .32);
    } else if (aPart < 3.) {
      p *= vec3(size.x, bus ? .93 : .60, size.y);
      p.y += bus ? .95 : .65;
    } else if (aPart < 4.) {
      p.x *= bus ? size.x * .98 : mix(1.71, 1.38, position.y + .5);
      p.z *= bus ? size.y * .98 : mix(2.81, 1.92, position.y + .5);
      p.y = p.y * (bus ? 2.62 : .62) + (bus ? 2.70 : 1.25);
    } else if (aPart < 5.) {
      p *= vec3(bus ? 2.52 : 1.40, bus ? .22 : .12, bus ? 10.53 : 1.96);
      p.y += bus ? 4.09 : 1.56;
    } else {
      p *= taxi ? vec3(.67,.15,.30) : vec3(0.);
      p.y += 1.68;
    }
    vec2 xz = anchor.xz + p.x * right + p.z * forward;
    vWorld = vec3(xz.x, anchor.y + p.y, xz.y);
    vPart = aPart;
    vLocal = p;
    vKind = aCar.y;
    vPaint = aCar.y > .5 ? (bus ? vec3(.47,.073,.075) : vec3(.59,.052,.065)) : instanceColor;
    vFade *= 1. - smoothstep(300., 660., distance(anchor, cameraPosition));
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  }
`;

const bodyFragment = `
  ${LAMP_GLSL}
  varying float vFade, vPart, vKind;
  varying vec3 vPaint, vLocal, vWorld;
  void main() {
    if (vFade < fract(dot(gl_FragCoord.xy, vec2(.7548777,.5698403)))) discard;
    bool bus = vKind > 1.5;
    vec3 paint = vPaint;
    if (vPart < 2.) paint = vec3(.022,.024,.031);
    else if (vPart < 3.) {
      if (bus && vLocal.y > 1.30) paint = vec3(.48,.40,.28);
    } else if (vPart < 4.) {
      bool belt = bus && (vLocal.y < 1.52 || abs(vLocal.y - 2.59) < .21 || vLocal.y > 3.82);
      float panel = bus ? smoothstep(.02,.07,abs(fract(vLocal.z * .74) - .5)) : 1.;
      paint = belt ? mix(vPaint, vec3(.47,.41,.30), step(2.75,vLocal.y)) :
        mix(vec3(.13,.12,.10), vec3(.047,.072,.094), panel);
    } else if (vPart < 5. && vKind > .5) paint = vec3(.51,.48,.40);
    else if (vPart > 4.5) paint = vec3(.93,.60,.26);
    vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 fill = vec3(.30,.33,.43) + lampAt(vWorld.xz) * 1.8;
    gl_FragColor = vec4(paint * (fill + max(0.,normal.y) * .23 + abs(normal.x) * .10),1.);
  }
`;

const lightVertex = `
  ${vehicleVertex}
  attribute float aPart;
  varying vec2 vUv;
  varying vec3 vEmissive;
  varying float vReflection;
  varying vec2 vCarAt;
  void main() {
    vec3 anchor;
    vec2 forward, right, size;
    vehicle(anchor, forward, right, size);
    vCarAt = aCar.y > 1.5 ? vec2(1e6) : anchor.xz;
    bool reflection = aPart >= 4.;
    bool front = mod(aPart, 2.) < .5;
    float end = front ? 1. : -1.;
    float side = aPart < 2. ? -1. : 1.;
    vec2 xz = anchor.xz + forward * (end * (size.y * .5 + .08)) + right * (size.x * .344 * side);
    vec3 lamp = vec3(xz.x, anchor.y + (aCar.y > 1.5 ? .98 : .78), xz.y);
    vec3 eye = cameraPosition - lamp;
    float facing = clamp(dot(normalize(eye).xz,forward) * end, 0., 1.);
    float distanceToLamp = length(eye);
    float far = smoothstep(120., 900., distanceToLamp);
    float radius = mix(.36, min(26., 2.1 + distanceToLamp * .0019), far);
    vec3 nearColor = front ? vec3(2.42,2.27,1.94) : vec3(2.95,.083,.062);
    vec3 farColor = front ? vec3(1.48,1.39,1.24) : vec3(1.90,.045,.037);
    vEmissive = mix(nearColor * mix(.24,1.,facing), farColor, far)
      * (1. - smoothstep(3400., 12000., distanceToLamp) * .74);
    vUv = position.xy * 2.;
    vReflection = reflection ? 1. : 0.;
    if (reflection) {
      vec2 aim = forward * sign(dot(eye.xz,forward));
      vec2 ground = anchor.xz + forward * end * size.y * .50
        + right * position.x * 1.6 + aim * (position.y + .5) * (front ? 7. : 4.);
      vEmissive *= (1. - smoothstep(42., 145., distanceToLamp)) * (front ? .21 : .17);
      gl_Position = projectionMatrix * viewMatrix * vec4(ground.x, anchor.y + .034, ground.y, 1.);
      return;
    }
    // 远处每端合成一个光点，沿投影车道拉长，保留两端的白红区别。
    lamp.xz += far * (forward * end * min(14., distanceToLamp * .0025) - right * size.x * .344 * side);
    lamp.y += far * 2.1;
    vEmissive *= aPart < 2. ? 1. : 1. - far;
    vec4 view = viewMatrix * vec4(lamp,1.);
    vec2 travel = normalize((mat3(viewMatrix) * vec3(forward.x,0.,forward.y)).xy + vec2(.0001));
    vec2 across = vec2(-travel.y,travel.x);
    vec2 streak = travel * position.x * 2.8 + across * position.y * 1.32;
    view.xy += radius * mix(position.xy * vec2(2.,.88), streak, far);
    gl_Position = projectionMatrix * view;
  }
`;

const lightFragment = `
  varying float vFade;
  varying vec2 vUv;
  varying vec3 vEmissive;
  varying float vReflection;
  varying vec2 vCarAt;
  void main() {
    float r = dot(vUv,vUv);
    float falloff = (1. - smoothstep(.23,1.,r)) * (1. - .43 * r);
    if (vReflection > .5) {
      float ripples = .54 + .24 * sin(vUv.y * 24. + vUv.x * 8.) + .22 * sin(vUv.y * 52.);
      falloff = (1. - smoothstep(.15, 1., abs(vUv.x))) * (1. - smoothstep(-.96, .98, vUv.y)) * ripples;
    }
    gl_FragColor = vec4(vEmissive * falloff * vFade,1.);
  }
`;

export function buildAmbientTraffic(scene, roads, waterfront, quality, clearance = () => Infinity) {
  const { routes, vehicles } = packTraffic(roads, waterfront);
  const counts = { high: vehicles.length, medium: Math.ceil(vehicles.length / 2), low: Math.ceil(vehicles.length / 4) };
  const uniforms = { uRoute: { value: trackTexture(routes, clearance) }, uTime: { value: 0 } };
  const lane = new Float32Array(vehicles.length * 4), car = new Float32Array(vehicles.length * 2);
  vehicles.forEach(({ route, speed, phase, kind }, i) => {
    lane.set([route.texel, route.steps * (route.loop ? -1 : 1), route.length, speed * route.direction], i * 4);
    car.set([phase, kind], i * 2);
  });
  const laneAttribute = new THREE.InstancedBufferAttribute(lane, 4);
  const carAttribute = new THREE.InstancedBufferAttribute(car, 2);
  function batch(name, geometry, material) {
    geometry.setAttribute('aLane', laneAttribute);
    geometry.setAttribute('aCar', carAttribute);
    const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({ ...material, fog: false }), vehicles.length);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    scene.add(mesh);
    return mesh;
  }
  const body = quality !== 'low' && batch('ambient-traffic-bodies', partsGeometry(new THREE.BoxGeometry(), 6),
    { uniforms: { ...uniforms, ...LAMP_U }, vertexShader: bodyVertex, fragmentShader: bodyFragment });
  const lamp = batch('ambient-traffic-lights', partsGeometry(new THREE.PlaneGeometry(), quality === 'low' ? 4 : 6),
    { uniforms, vertexShader: lightVertex, fragmentShader: lightFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  lamp.renderOrder = 5;
  if (body) {
    const color = new THREE.Color();
    vehicles.forEach(({ paint }, i) => body.setColorAt(i, color.set(paint)));
  }
  let cameraHeight = Infinity;
  function update(time, level = quality, nearbyBodies = true, activity) {
    uniforms.uTime.value = time;
    const limit = counts[level] ?? counts.high;
    lamp.count = activity == null ? limit : Math.ceil(limit * Math.min(1, .08 + .16 * Math.log2(1 + activity)));
    const lightIndices = nearbyBodies && level !== 'low' && cameraHeight < 190 ? 36 : cameraHeight < 900 ? 24 : 12;
    if (lamp.geometry.drawRange.count !== lightIndices) lamp.geometry.setDrawRange(0, lightIndices);
    if (body) {
      body.count = lamp.count;
      body.visible = nearbyBodies && level !== 'low' && cameraHeight < 660;
    }
  }
  update(0);
  return { update, updateView(position) {
    cameraHeight = position.y;
  } };
}
