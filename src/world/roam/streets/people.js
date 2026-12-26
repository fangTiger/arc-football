// 写实行人：骨骼姿势存成贴图，由显卡按实例取姿势，一次绘制画出同一人物的多个实例。
import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Sphere, Vector2, Vector3,
} from 'three';
import { rng } from '../../kit.js';
import { SKIN_GLSL } from '../../people-kit.js';
import { nearestLamps } from './beams.js';
import { BEAM_GLSL, STREET_GLSL } from './materials.js';

export { bakePoses, loadPeople, readPeople, SKIN_GLSL } from '../../people-kit.js';

const RANGES = [13, 36, 130];            // 三档精度各自的最远距离
const CAPACITY = [6, 16, 40];            // 每个人物每档最多同时出现的人数
const BLOCK = 60;
const DODGE = 2.3;                       // 车辆靠近时行人让开的半径
const TURN = 5;                          // 转身速度，弧度每秒

function personMaterial({ map, normalMap, pose }, uniforms, far) {
  const material = new MeshStandardMaterial({ map, normalMap: far ? null : normalMap, normalScale: new Vector2(.9, .9), roughness: .78, metalness: 0 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { uPose: { value: pose } });
    shader.vertexShader = `${far ? '#define SKIN_FAR\n' : ''}${SKIN_GLSL} attribute vec4 aLook;
      varying vec3 vKey, vKeyDir; varying vec2 vFade; varying float vHigh; varying vec3 vManPos; ${STREET_GLSL}
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        mat4 skin = ${far ? 'skinAt(aPose.x)' : 'skinAt(aPose.x) * (1. - aPose.z) + skinAt(aPose.y) * aPose.z'};
        vec3 objectNormal = mat3(skin) * normal;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = (skin * vec4(position * SPAN, 1.)).xyz;
        // 主光方向取地面亮度变化最快的一侧：橱窗和路灯把那一侧照得更亮
        vec2 foot = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz;
        float known = streetIn(foot);
        vec3 here = streetAt(foot), ex = streetAt(foot + vec2(1.6, 0.)) - streetAt(foot - vec2(1.6, 0.)), ez = streetAt(foot + vec2(0., 1.6)) - streetAt(foot - vec2(0., 1.6));
        float mean = dot(here, vec3(.333)) + .02;
        vKey = mix(vec3(.46, .35, .27), here, known);
        // 夜市场地不在街景烘焙范围内，摊位灯光单独补上（中心和朝向与场地一致）
        vec2 stall = foot - vec2(900., 60.); stall = abs(vec2(stall.x * .9902 - stall.y * .1395, stall.x * .1395 + stall.y * .9902) - vec2(-4., 6.));
        vKey += vec3(.62, .45, .29) * (1. - smoothstep(44., 56., stall.x)) * (1. - smoothstep(34., 54., stall.y));
        vKeyDir = normalize(vec3(known * dot(ex, vec3(.333)) / mean * 1.4 + aLook.x * .5, .75, known * dot(ez, vec3(.333)) / mean * 1.4 + aLook.y * .5));
        vFade = vec2(aLook.z, aPose.w); vHigh = transformed.y;
        vManPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = `varying vec3 vKey, vKeyDir; varying vec2 vFade; varying float vHigh; varying vec3 vManPos; ${BEAM_GLSL}
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (diffuseColor.a < .42) discard;
        if (vFade.x < 1. && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00584)))) > vFade.x) discard;
        bool cloth = vMapUv.x < .6667;
        if (cloth) diffuseColor.rgb *= vFade.y;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cloth ? .82 : .56;')
      .replace('#include <emissivemap_fragment>', `
        vec3 facing = normalize((vec4(normal, 0.) * viewMatrix).xyz);
        float wrap = clamp(dot(facing, vKeyDir) * .62 + .38, 0., 1.), under = clamp(.5 - .5 * facing.y, 0., 1.);
        // 地面反光照亮下半身，头顶补一点天光
        vec3 light = vKey * (1.75 * wrap * wrap + .30 + .46 * under * exp(-vHigh * .9)) + vec3(.050, .052, .066) * (.6 + .4 * facing.y);
        // 皮肤透光：明暗交界处偏暖
        if (!cloth) light += vKey * vec3(.20, .07, .035) * smoothstep(0., .35, wrap) * (1. - smoothstep(.35, .8, wrap));
        totalEmissiveRadiance += diffuseColor.rgb * (light + beamAt(vManPos, facing));`);
  };
  material.customProgramCacheKey = () => 'street-people-4' + (far ? '-far' : '');
  return material;
}

/** 贴脚一小块深色。身体的影子由 beams.js 按真实轮廓投出。 */
function shadowBatch(count) {
  const material = new MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vSpot; attribute float aDark; varying float vDark;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSpot = position.xz; vDark = aDark;');
    shader.fragmentShader = 'varying vec2 vSpot; varying float vDark;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      float feet = exp(-dot(vSpot, vSpot) * 13.);
      diffuseColor.a = feet * .72 * vDark;`);
  };
  material.customProgramCacheKey = () => 'street-people-shadow-2';
  const mesh = new InstancedMesh(new PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2), material, count);
  mesh.geometry.setAttribute('aDark', new InstancedBufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage));
  mesh.name = 'street-shadow';
  return mesh;
}

const byUse = (clips, sex, use) => clips.filter(clip => clip.sex === sex && clip.use === use);
const pick = (list, value) => list[Math.floor(value * list.length) % list.length];

/** 给一个人安排外貌和动作。roll 是 0–1 的随机函数。 */
export function castPerson({ people, clips }, roll, use) {
  const who = Math.floor(roll() * people.length), { sex } = people[who];
  return { who, use, clip: pick(byUse(clips, sex, use), roll()), stand: pick(byUse(clips, sex, 'stand'), roll()), walk: pick(byUse(clips, sex, 'walk'), roll()),
    size: .965 + roll() * .07, tint: .72 + roll() * .4, phase: roll() };
}

/**
 * @param {object} options
 * @param {object} options.set loadPeople 的结果
 * @param {{walks: object[], stands: object[]}} options.crowd 街区行人计划
 * @param {{x: number, z: number, yaw: number}[]} options.lamps 路灯，决定影子方向
 */
export function createCrowd({ scene, set, crowd, lamps, uniforms, ground }) {
  // 全城上万人，按 60 米方格登记，每帧只看镜头周围几格
  const random = rng(7741), cells = new Map(), meshes = [], materials = [];
  const enlist = (x, z, actor) => { const key = Math.floor(x / BLOCK) + ',' + Math.floor(z / BLOCK); if (!cells.has(key)) cells.set(key, { x: (Math.floor(x / BLOCK) + .5) * BLOCK, z: (Math.floor(z / BLOCK) + .5) * BLOCK, reach: 0, actors: [] }); const cell = cells.get(key); cell.actors.push(actor); cell.reach = Math.max(cell.reach, BLOCK * .71 + (actor.length ?? 0) / 2); };
  for (const { points: [a, b], count } of crowd.walks) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    let previous = null;
    for (let i = 0; i < count; i++) {
      const cast = castPerson(set, random, 'walk'), pair = previous && random() < .3;
      // 同一路线上的人同速，前后不会穿过；结伴的人并排
      const speed = previous?.speed ?? cast.clip.speed;
      const start = pair ? previous.start + .7 / length : (i + .15 + random() * .7) / count;
      const side = pair ? previous.side + .62 : (random() - .5) * .35;
      enlist((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, previous = { ...cast, ax: a[0], az: a[1], dx, dz, length, start, speed, side, y: ground });
    }
  }
  for (const { x, z, yaw, use } of crowd.stands) enlist(x, z, { ...castPerson(set, random, use), x, z, yaw, y: ground });

  const capacity = CAPACITY.map(count => count);
  const total = set.people.length * capacity.reduce((a, b) => a + b, 0);
  for (const [who, person] of set.people.entries()) {
    const near = personMaterial(person, uniforms, false), far = personMaterial(person, uniforms, true);
    materials.push(near, far);
    meshes[who] = person.levels.map(({ position, normal, uv, bone, weight, index }, level) => {
      const geometry = new BufferGeometry(), count = capacity[level];
      for (const [name, array, size, normalized] of [['position', position, 4, true], ['normal', normal, 4, true], ['uv', uv, 2, true], ['aBone', bone, 4, false], ['aWeight', weight, 4, true]]) {
        geometry.setAttribute(name, new BufferAttribute(array, size, normalized));
      }
      geometry.setIndex(new BufferAttribute(index, 1));
      for (const name of ['aPose', 'aLook', 'aLamps']) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage));
      const mesh = new InstancedMesh(geometry, level === 2 ? far : near, count);
      mesh.name = 'street-person';
      return mesh;
    });
  }
  const shadow = shadowBatch(total), all = [...meshes.flat(), shadow];
  materials.push(shadow.material);
  for (const mesh of all) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.boundingSphere = new Sphere();
    mesh.raycast = () => {};
    mesh.count = 0;
  }

  const sources = new Map(), adopted = new WeakMap(), place = new Matrix4(), spot = new Vector3(), turn = new Quaternion(), grow = new Vector3(), upright = new Vector3(0, 1, 0);
  let scanned = -Infinity, last = 0, car;
  /** 接管城市里原有的方块行人。场所细节会随距离装卸，因此定期重新登记。 */
  function scan() {
    for (const [owner, { bodies }] of sources) if (!owner.parent) { for (const body of bodies) body.visible = true; sources.delete(owner); }
    scene.traverse(object => {
      const { crowd: source } = object.userData;
      if (!source || sources.has(object)) return;
      source.taken = true;
      for (const body of source.bodies) body.visible = false;
      sources.set(object, source);
    });
    car ??= scene.getObjectByName('roam-car');
  }
  const shown = object => { for (let at = object.parent; at; at = at.parent) if (!at.visible) return false; return true; };
  function castOf(person) {
    let cast = adopted.get(person);
    if (!cast) {
      const [x, z] = [person.x ?? 0, person.z ?? 0], roll = rng(Math.abs(Math.round(x * 131 + z * 977)) + 17);
      const cycle = roll();
      cast = { ...castPerson(set, roll, cycle < .4 ? 'stand' : cycle < .65 ? 'talk' : cycle < .85 ? 'listen' : 'phone'), turned: null };
      adopted.set(person, cast);
    }
    return cast;
  }

  let view = null, delta = 0, time = 0, carX = Infinity, carZ = Infinity, darkness = 0;
  function put(cast, x, y, z, yaw, clip, seconds, fade) {
    // 车开近时向外让开，不会从人身上轧过去
    const ax = x - carX, az = z - carZ, gap = Math.hypot(ax, az);
    if (gap < DODGE && gap > .01) { const push = DODGE * Math.sqrt(gap / DODGE) / gap; x = carX + ax * push; z = carZ + az * push; }
    const dx = x - view.x, dz = z - view.z, far = Math.hypot(dx, y + 1 - view.y, dz);
    if (far > RANGES[2]) return;
    const ahead = -(dx * view.fx + (y + 1 - view.y) * view.fy + dz * view.fz);
    if (far > 6 && ahead < far * .3) return;
    let level = far < RANGES[0] ? 0 : far < RANGES[1] ? 1 : 2;
    while (level < 2 && meshes[cast.who][level].count >= capacity[level]) level++;
    const mesh = meshes[cast.who][level], at = mesh.count;
    if (at >= capacity[level]) return;
    if (cast.lampAt === undefined || (cast.lampX - x) ** 2 + (cast.lampZ - z) ** 2 > 1) {
      cast.lampAt = nearestLamps(lamps, x, z); cast.lampX = x; cast.lampZ = z;
      const lx = cast.lampAt[0] - x, lz = cast.lampAt[1] - z, l = Math.hypot(lx, lz);
      cast.lightX = l > 30 ? 0 : lx / Math.max(l, 4); cast.lightZ = l > 30 ? 0 : lz / Math.max(l, 4);
    }
    const near = Math.min(1, Math.max(0, (far - .9) / .9), Math.max(0, (RANGES[2] - far) / 14));
    fade = Math.min(fade, near);
    mesh.setMatrixAt(at, place.compose(spot.set(x, y, z), turn.setFromAxisAngle(upright, yaw), grow.setScalar(cast.size)));
    const frame = (seconds * clip.fps) % clip.frames, low = Math.floor(frame);
    mesh.geometry.attributes.aPose.setXYZW(at, clip.start + low, clip.start + (low + 1) % clip.frames, frame - low, cast.tint);
    mesh.geometry.attributes.aLook.setXYZW(at, cast.lightX, cast.lightZ, fade, 0);
    mesh.geometry.attributes.aLamps.setXYZW(at, ...cast.lampAt);
    mesh.count++;
    if (far > 70) return;
    shadow.setMatrixAt(shadow.count, place.makeTranslation(x, y + .015, z));
    shadow.geometry.attributes.aDark.setX(shadow.count++, fade * darkness);
  }

  /** 每帧重排：只提交镜头前方的人，按距离分三档。 */
  function update(camera, now) {
    time = now;
    delta = Math.min(.1, Math.max(0, now - last));
    last = now;
    if (Math.abs(now - scanned) > .8) { scan(); scanned = now; }
    const e = camera.matrixWorld.elements;
    view = { x: e[12], y: e[13], z: e[14], fx: e[8], fy: e[9], fz: e[10] };
    carX = carZ = Infinity;
    if (car && car.position.y < 3) { carX = car.position.x; carZ = car.position.z; }
    for (const mesh of all) mesh.count = 0;
    darkness = 1;
    if (view.y < 90) {
      for (const cell of cells.values()) if ((cell.x - view.x) ** 2 + (cell.z - view.z) ** 2 < (RANGES[2] + cell.reach) ** 2) for (const actor of cell.actors) {
        if (actor.length) {
          const at = (actor.start + time * actor.speed / actor.length) % 1, edge = Math.min(at, 1 - at) * actor.length;
          const nx = actor.dz / actor.length, nz = -actor.dx / actor.length;
          put(actor, actor.ax + actor.dx * at + nx * actor.side, actor.y, actor.az + actor.dz * at + nz * actor.side, Math.atan2(actor.dx, actor.dz),
            actor.clip, actor.phase * 9 + time * actor.speed / actor.clip.speed, Math.min(1, edge / 1.2));
        } else put(actor, actor.x, actor.y, actor.z, actor.yaw, actor.clip, actor.phase * 40 + time, 1);
      }
      for (const [owner, source] of sources) {
        if (!shown(owner)) continue;
        const { elements: m } = owner.matrixWorld, spin = Math.atan2(m[8], m[10]);
        for (const person of source.people()) {
          const pose = source.pose?.(person) ?? person, cast = castOf(person);
          const x = m[0] * pose.x + m[4] * pose.y + m[8] * pose.z + m[12], y = m[1] * pose.x + m[5] * pose.y + m[9] * pose.z + m[13], z = m[2] * pose.x + m[6] * pose.y + m[10] * pose.z + m[14];
          if ((x - view.x) ** 2 + (z - view.z) ** 2 > RANGES[2] ** 2) continue;
          // 原有路人走到尽头会瞬间掉头，这里改成转身
          let gap = pose.yaw + spin - (cast.turned ?? pose.yaw + spin);
          gap = Math.atan2(Math.sin(gap), Math.cos(gap));
          cast.turned = (cast.turned ?? pose.yaw + spin) + Math.sign(gap) * Math.min(Math.abs(gap), TURN * delta);
          const clip = pose.moving ? cast.walk : person.length ? cast.stand : cast.clip;
          put(cast, x, y, z, cast.turned, clip, cast.phase * 40 + time * (pose.moving ? person.speed / clip.speed : 1), 1);
        }
      }
    }
    for (const mesh of all) {
      if (!mesh.count) continue;
      mesh.boundingSphere.center.set(view.x, 0, view.z);
      mesh.boundingSphere.radius = RANGES[2];
      mesh.instanceMatrix.needsUpdate = true;
      for (const name of ['aPose', 'aLook', 'aLamps', 'aDark']) if (mesh.geometry.attributes[name]) mesh.geometry.attributes[name].needsUpdate = true;
    }
  }
  return {
    meshes: all, bodies: meshes.flatMap((levels, who) => levels.slice(0, 2).map(mesh => ({ mesh, pose: set.people[who].pose }))), update,
    count: () => meshes.flat().reduce((sum, mesh) => sum + mesh.count, 0),
    dispose() {
      for (const source of sources.values()) { source.taken = false; for (const body of source.bodies) body.visible = true; }
      sources.clear();
      for (const material of materials) material.dispose();
    },
  };
}
