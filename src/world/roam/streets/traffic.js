// 漫游中的车辆：行驶的沿用城市原有车流的路线、速度和车灯，全城的方盒子车身都换成带贴图的车模；城区内另有小街车辆和停放车辆，同批绘制。
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import { rng } from '../../kit.js';
import { nearestLamps } from './beams.js';
import { BEAM_GLSL, STREET_GLSL } from './materials.js';
import { snowGLSL, snowUniforms } from '../../snow-cover.js';

const PAINT = [[.30, .012, .016], [.012, .02, .05], [.55, .54, .5], [.03, .035, .042], [.16, .17, .18], [.008, .009, .011], [.34, .34, .35], [.05, .075, .06]];
const TAXI = [.52, .035, .035], BUS = [.40, .05, .05];
const MODELS = ['hatch', 'suv', 'pickup', 'sedan', 'bus', 'box', 'lorry', 'ambulance', 'fire'];
// 行驶与停放时各车型的出现比例：货车较少，救护车和消防车偶尔遇到
const MIX = [0, 0, 0, 1, 1, 2, 3, 3, 3], MOVING = [...MIX, ...MIX, 5, 5, 6], RARE = 71;
const pick = i => i % RARE === 17 ? 7 : i % RARE === 53 ? 8 : MOVING[i * 5 % MOVING.length];
const COAT = { 5: [.62, .61, .58], 6: [.20, .27, .33], 7: [.75, .75, .74] }; // 货车和救护车用固定底色

const RANGE = 230, CAPACITY = 420; // 车辆的显示距离（米），以及每款车同时显示的上限
const WHOLE = [{ x: 0, z: 300, r: 4200 }]; // 覆盖全部有车的道路和跨海大桥

/** 小街车辆：双向各一条车道，同一车道同速，因此不会追尾。 */
function localCars(lines) {
  const random = rng(6151), cars = [];
  for (const { w, points } of lines) for (const side of [1, -1]) {
    const line = side > 0 ? points : [...points].reverse(), at = [0];
    for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const xs = line.map(point => point[0]), zs = line.map(point => point[1]), bounds = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const length = at.at(-1), count = Math.max(1, Math.round(length / 62)), speed = 8 + random() * 3, start = random();
    for (let i = 0; i < count; i++) cars.push({ line, at, bounds, length, speed, off: w * .23, phase: (start + (i + random() * .5) / count) % 1, paint: PAINT[Math.floor(random() * PAINT.length)], model: MIX[Math.floor(random() * MIX.length)] });
  }
  return cars;
}

/**
 * 车身材质。分区图：红为漆面、绿为玻璃、蓝为大灯；尾灯按贴图中的红色识别。
 * 实例属性 aCarLook 为漆色和车灯开关（公交为 2，车厢亮灯）。
 */
function carMaterial(uniforms, { cars, carsMask }) {
  const material = new MeshStandardMaterial({ map: cars, roughness: 1, metalness: 1, envMapIntensity: 1.5 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, snowUniforms(), { uCarMask: { value: carsMask } });
    shader.vertexShader = 'attribute vec4 aCarLook; varying vec4 vCarLook; varying vec3 vCarPos, vCarN; varying float vCarHigh;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vCarLook = aCarLook; vCarHigh = position.y;
      vCarPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
      vCarN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;`);
    shader.fragmentShader = `uniform sampler2D uCarMask; varying vec4 vCarLook; varying vec3 vCarPos, vCarN; varying float vCarHigh;
      ${STREET_GLSL} ${BEAM_GLSL} ${snowGLSL}
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 skin = texture2D(map, vMapUv).rgb, zone = texture2D(uCarMask, vMapUv).rgb;
        float paint = zone.r, pane = smoothstep(.4, .6, zone.g), lampOn = smoothstep(.4, .6, zone.b);
        float tail = smoothstep(.16, .32, skin.r - max(skin.g, skin.b) * 1.35) * (1. - lampOn);
        float shade = dot(skin, vec3(.333));
        diffuseColor.rgb = mix(skin * .55, vCarLook.rgb * (.14 + .58 * shade), paint);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.006, .008, .010), pane);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.62, .2, paint), .05, pane);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(.12, .42, paint) * (1. - pane);')
      .replace('#include <emissivemap_fragment>', `
        vec3 carN = normalize(vCarN), eyeTo = normalize(cameraPosition - vCarPos);
        vec3 street = streetAt(vCarPos.xz + carN.xz * 2.);
        // 漆面受两侧店面和路灯照亮：侧面取街面光，顶面取头顶路灯
        float under = smoothstep(.05, .6, vCarHigh);
        totalEmissiveRadiance = diffuseColor.rgb * (street * (.62 + .5 * max(carN.y, 0.)) + vec3(.035, .033, .042)) * mix(.25, 1., under);
        totalEmissiveRadiance += diffuseColor.rgb * beamAt(vCarPos, carN);
        // 清漆层的掠射反光
        float rim = pow(1. - clamp(dot(carN, eyeTo), 0., 1.), 4.);
        totalEmissiveRadiance += street * rim * .20 * max(paint, pane) * under;
        float on = step(.5, vCarLook.a);
        totalEmissiveRadiance += on * lampOn * (.08 + .75 * shade * shade) * vec3(2.8, 2.6, 2.25) + tail * vec3(1., .03, .02) * (on * 1.5 + .05);
        if (vCarLook.a > 1.5) totalEmissiveRadiance += pane * vec3(1., .82, .58) * (.18 + .30 * shade);`)
      .replace('#include <opaque_fragment>', `
        if (uSnow > 0. && carN.y > .7) outgoingLight = mix(outgoingLight, snowTint(street), uSnow * .8 * snowPatch(vCarPos.xz) * (1. - on));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'street-cars-2';
  return material;
}

/** 车底的影子：一块边缘柔和的圆角矩形，按车长车宽缩放。 */
function carShadow(count) {
  const material = new MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSpot = position.xz * 2.;');
    shader.fragmentShader = 'varying vec2 vSpot;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 edge = max(abs(vSpot) - vec2(.52, .74), 0.) / vec2(.48, .26);
      diffuseColor.a = .86 * pow(max(0., 1. - length(edge)), 1.8);`);
  };
  material.customProgramCacheKey = () => 'street-car-shadow-1';
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, count);
  mesh.name = 'street-car-shadow';
  return mesh;
}

/**
 * @param {import('three').InstancedMesh | undefined} source 城市原有的车身批次
 * @param {{lines: {w: number, points: number[][]}[], cars: {x: number, z: number, yaw: number, color: number}[]}} plan
 * @param {import('three').Object3D} models 各款车的网格，按名字取用
 */
export function createTraffic(source, plan, models, uniforms, maps) {
  const areas = WHOLE, inside = (x, z) => areas.some(area => (x - area.x) ** 2 + (z - area.z) ** 2 < area.r ** 2);
  const near = [], local = localCars(plan.lines), size = [];
  const parked = plan.cars.map(({ x, z, yaw, color }, i) => ({ x, z, yaw, paint: PAINT[(color * 3 + i) % PAINT.length], model: MIX[(i * 5 + color) % MIX.length] }));
  const original = source?.material.fragmentShader, lamps = source?.parent?.getObjectByName('ambient-traffic-lights')?.material, lampShader = lamps?.fragmentShader;
  let route, uTime, lane, car;
  if (source) {
    ({ aLane: lane, aCar: car } = source.geometry.attributes);
    ({ uTime } = source.material.uniforms);
    route = source.material.uniforms.uRoute.value.image.data;
    for (let i = 0; i < lane.count; i++) {
      const first = lane.getX(i), steps = Math.abs(lane.getY(i));
      for (let k = 0; k <= steps; k++) if (inside(route[(first + k) * 4], route[(first + k) * 4 + 2])) { near.push(i); break; }
    }
    const within = point => '(' + areas.map(({ x, z, r }) => `distance(${point}, vec2(${x.toFixed(1)}, ${z.toFixed(1)})) < ${r.toFixed(1)}`).join(' || ') + ')';
    source.material.fragmentShader = original.replace('bool bus = vKind > 1.5;', `bool bus = vKind > 1.5;\n    if ${within('vWorld.xz')} discard;`);
    source.material.needsUpdate = true;
    // 原有灯面按方盒子车身摆放，贴近时会悬在车模外，近处隐去；路面光斑与远处光点照旧
    if (lamps) {
      lamps.fragmentShader = lampShader.replace('float r = dot(vUv,vUv);', `if (vReflection < .5 && ${within('vCarAt')} && distance(vCarAt, cameraPosition.xz) < 90.) discard;\n    float r = dot(vUv,vUv);`);
      lamps.needsUpdate = true;
    }
  }
  // 全城车辆上千，每帧只画镜头前方 230 米内的，容量按最密的街区留足
  const capacity = Math.min(CAPACITY, near.length + local.length + parked.length), material = carMaterial(uniforms, maps), shadow = carShadow(capacity);
  const meshes = MODELS.map(name => {
    const mesh = new InstancedMesh(models.getObjectByName(name).geometry.clone(), material, capacity);
    mesh.geometry.setAttribute('aCarLook', new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage));
    mesh.geometry.setAttribute('aLamps', new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage));
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    size.push([max.x - min.x, max.z - min.z]);
    mesh.name = 'street-traffic-' + name;
    return mesh;
  });
  const all = [...meshes, shadow], place = new Matrix4();
  for (const mesh of all) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.computeBoundingSphere();
    mesh.boundingSphere.center.set(0, 0, 0);
    mesh.boundingSphere.radius = 2500; // 车辆每帧重排，不按范围裁剪
  }

  /** 只提交镜头前方的车辆；倒影沿用同一批。 */
  function update(view) {
    for (const mesh of all) mesh.count = 0;
    const at0 = view?.position, e = view?.matrixWorld.elements;
    const seen = (x, z) => {
      if (!view) return true;
      const dx = x - at0.x, dz = z - at0.z, ahead = -(dx * e[8] + dz * e[10]), far = Math.hypot(dx, dz);
      return far < 16 || (far < RANGE && ahead > far * .42);
    };
    const put = (model, x, y, z, yaw, r, g, b, on) => {
      const mesh = meshes[model], [wide, long] = size[model];
      if (mesh.count >= capacity) return;
      const slot = mesh.count++;
      place.makeRotationY(yaw).setPosition(x, y, z);
      mesh.setMatrixAt(slot, place);
      mesh.geometry.attributes.aCarLook.setXYZW(slot, r, g, b, on);
      mesh.geometry.attributes.aLamps.setXYZW(slot, ...nearestLamps(plan.lamps, x, z));
      if ((at0 && Math.hypot(x - at0.x, z - at0.z) > 95) || shadow.count >= capacity) return;
      place.scale({ x: wide * 1.5, y: 1, z: long * 1.2 }).setPosition(x, y + .02, z);
      shadow.setMatrixAt(shadow.count++, place);
    };
    const time = uTime?.value ?? 0;
    for (const i of source?.visible ? near : []) {
      if (i >= source.count) continue;
      const steps = Math.abs(lane.getY(i)), length = lane.getZ(i), speed = lane.getW(i), kind = car.getY(i);
      const raw = (car.getX(i) + time * Math.abs(speed) / length) % 1, at = (speed > 0 ? raw : 1 - raw) * steps;
      const k = Math.min(Math.floor(at), steps - 1), a = (lane.getX(i) + k) * 4, t = at - k;
      const x = route[a] + (route[a + 4] - route[a]) * t, z = route[a + 2] + (route[a + 6] - route[a + 2]) * t;
      const ends = lane.getY(i) < 0 ? 1 : Math.min(raw, 1 - raw) * length / Math.min(19, length * .18);
      if (!inside(x, z) || !seen(x, z) || Math.min(route[a + 3], ends) < .5) continue;
      const turn = Math.sign(speed), yaw = Math.atan2((route[a + 4] - route[a]) * turn, (route[a + 6] - route[a + 2]) * turn);
      const paint = kind > 1.5 ? BUS : kind > .5 ? TAXI : COAT[pick(i)] ?? PAINT[i * 7 % PAINT.length];
      put(kind > 1.5 ? 4 : kind > .5 ? 3 : pick(i), x, route[a + 1] + (route[a + 5] - route[a + 1]) * t, z, yaw, ...paint, kind > 1.5 ? 2 : 1);
    }
    for (const { line, at, bounds, length, speed, off, phase, paint, model } of local) {
      if (at0 && (at0.x < bounds[0] - RANGE || at0.x > bounds[2] + RANGE || at0.z < bounds[1] - RANGE || at0.z > bounds[3] + RANGE)) continue;
      const distance = (phase + time * speed / length) % 1 * length;
      let i = 1;
      while (i < at.length - 1 && at[i] < distance) i++;
      const [ax, az] = line[i - 1], [bx, bz] = line[i], span = at[i] - at[i - 1] || 1, t = (distance - at[i - 1]) / span;
      const dx = (bx - ax) / span, dz = (bz - az) / span, x = ax + (bx - ax) * t - dz * off, z = az + (bz - az) * t + dx * off;
      if (seen(x, z)) put(model, x, .6, z, Math.atan2(dx, dz), ...paint, 1);
    }
    for (const { x, z, yaw, paint, model } of parked) if (seen(x, z)) put(model, x, .6, z, yaw, ...paint, 0);
    // 全区车辆多，只上传本帧用到的部分
    for (const mesh of all) for (const data of [mesh.instanceMatrix, mesh.geometry.attributes.aCarLook, mesh.geometry.attributes.aLamps]) {
      if (!data || !mesh.count) continue;
      data.clearUpdateRanges();
      data.addUpdateRange(0, mesh.count * data.itemSize);
      data.needsUpdate = true;
    }
  }
  update();
  return {
    meshes: all, bodies: meshes, material, update, count: () => meshes.reduce((sum, mesh) => sum + mesh.count, 0),
    dispose() {
      material.dispose();
      shadow.material.dispose();
      if (!source) return;
      source.material.fragmentShader = original;
      source.material.needsUpdate = true;
      if (lamps) { lamps.fragmentShader = lampShader; lamps.needsUpdate = true; }
    },
  };
}
