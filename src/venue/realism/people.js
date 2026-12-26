// 室内真人：读取背景人物原有的位置、朝向和动作，换成动作捕捉的真人模型。
import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshDepthMaterial,
  MeshStandardMaterial, Quaternion, Vector2, Vector3,
} from 'three';
import { dressPerson, fetchPeople, pause, poseTexture, SKIN_GLSL } from '../../world/people-kit.js';
import { rng } from '../../render/textures.js';
import { isCar } from './cars.js';

const TURN = 7;                       // 转身速度，弧度每秒
const BLEND = .35;                    // 换动作时的过渡时间（秒）
const NEAR = [9, 24];                 // 三档精度的分界距离

// 原有动作名对应的动作捕捉用途
const USE = {
  walk: 'walk', wait: 'stand', push: 'walk', carry: 'work', operate: 'work', stamp: 'work', sort: 'work', wipe: 'table', gavel: 'work', inspect: 'work',
  write: 'work', type: 'desk', deliberate: 'desk', sit: 'sit', read: 'read', lookout: 'stand', sip: 'drink',
};
// 各场所的角色名单：工装角色与其他人
const OFFICE = ['Business_Female_01', 'Business_Male_01', 'Business_Female_02', 'Business_Male_02', 'Business_Female_04', 'Business_Male_05'];
const BUILDERS = ['Construction_Male_02', 'Construction_Male_03', 'Construction_Female_01', 'Construction_Male_05'];
const CASUAL = ['Female_Adult_04', 'Male_Adult_02', 'Female_Adult_06', 'Male_Adult_07', 'Male_Adult_12', 'Female_Adult_09', 'Male_Adult_18', 'Female_Adult_14', 'Male_Adult_04', 'Male_Adult_20'];
const MIXED = OFFICE.flatMap((name, i) => [name, CASUAL[i]]);
const CAST = {
  vault: [['Security_Male_01'], OFFICE], mint: [BUILDERS, OFFICE], workshop: [BUILDERS, CASUAL], dock: [BUILDERS, CASUAL], launchpad: [BUILDERS, OFFICE],
  bridge: [['Security_Male_01', 'Construction_Male_05'], CASUAL], lighthouse: [['Security_Male_01'], ['Security_Male_01']], post: [['Delivery_Male_01', 'Business_Male_02'], CASUAL],
  apartments: [['Security_Male_01'], CASUAL], fx: [OFFICE, MIXED], gold: [OFFICE, MIXED], lending: [OFFICE, MIXED], exchange: [OFFICE, MIXED],
  council: [OFFICE, OFFICE], agents: [OFFICE, MIXED],
};
// 有固定岗位的个别角色：场所 → 序号 → 人物
const TELLERS = { 0: OFFICE[0], 1: OFFICE[1], 2: OFFICE[2], 3: OFFICE[3] };
const ROLES = { bazaar: { 0: 'Chef_Female_01', 2: 'Chef_Female_01' }, fx: TELLERS, agents: TELLERS, vault: { 0: OFFICE[0], 4: OFFICE[3] }, gold: { 0: OFFICE[1] } };

/** 为一个角色选定人物与各动作片段。 */
export function castActor(id, person, index) {
  const [uniform, others] = CAST[id] ?? [CASUAL, CASUAL], list = person.actor.uniform ? uniform : others;
  // 每个场所从名单不同位置开始取，避免处处是同一批人
  const start = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return ROLES[id]?.[index] ?? list[(index + start) % list.length];
}

/** 动作换成片段用途。原地“走”按站立处理。 */
export const useFor = (action, moving) => moving ? 'walk' : action === 'walk' || action === 'push' ? 'stand' : USE[action] ?? 'stand';

const HIDE = 100;                     // 原有肢体的颜色红色分量减去这个数，着色器据此不画

/** 原有的方块肢体仍参与点击遮挡，只是不再画出来。 */
function hideBodies(group, people) {
  const materials = new Set(), slots = [];
  group.traverse(({ isInstancedMesh, material }) => { if (isInstancedMesh) materials.add(material); });
  const restore = [...materials].map(material => {
    const { onBeforeCompile, customProgramCacheKey } = material, key = customProgramCacheKey.call(material);
    material.onBeforeCompile = function (shader, renderer) {
      onBeforeCompile.call(this, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING_COLOR
          if (instanceColor.r < 0.) gl_Position = vec4(2., 2., 2., 1.);
        #endif`);
    };
    material.customProgramCacheKey = () => key + 'hidden-bodies';
    material.needsUpdate = true;
    return () => { Object.assign(material, { onBeforeCompile, customProgramCacheKey }); material.needsUpdate = true; };
  });
  for (const person of people) {
    const held = new Set([person.mail, ...person.held].filter(Boolean).map(({ mesh }) => mesh)), props = new Set(person.props);
    for (const slot of person.slots) if (!props.has(slot) || held.has(slot.mesh) || isCar(person)) slots.push(slot);
  }
  return {
    // 换人时原代码会重设衣服颜色，每帧补一次标记
    mark() { for (const { color } of slots) if (color.r >= 0) color.r -= HIDE; },
    restore() { for (const { color } of slots) if (color.r < 0) color.r += HIDE; for (const undo of restore) undo(); },
  };
}

const POSE_GLSL = `attribute vec4 aNext; attribute vec2 aLook; varying float vFade;
  mat4 skinNow() {
    mat4 skin = skinAt(aPose.x) * (1. - aPose.z) + skinAt(aPose.y) * aPose.z;
    return aNext.w > 0. ? skin * (1. - aNext.w) + skinAt(aNext.x) * aNext.w : skin;
  }`;
const DITHER = 'if (vFade < 1. && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00584)))) > vFade) discard;';

function personMaterial({ map, normalMap, pose }) {
  const material = new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(.9, .9), roughness: .8, metalness: 0 });
  material.userData.real = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.uPose = { value: pose };
    shader.vertexShader = SKIN_GLSL + POSE_GLSL + '\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'mat4 skin = skinNow(); vec3 objectNormal = mat3(skin) * normal; vFade = aLook.y;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (skin * vec4(position * SPAN, 1.)).xyz;');
    shader.fragmentShader = 'varying float vFade;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (diffuseColor.a < .42) discard;
        ${DITHER}
        diffuseColor.a = 1.;`)
      .replace('#include <roughnessmap_fragment>', 'bool cloth = vMapUv.x < .6667; float roughnessFactor = cloth ? .86 : .52;')
      // 皮肤透光：受光边缘略偏暖
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (!cloth) reflectedLight.directDiffuse *= vec3(1.08, 1., .95);`);
  };
  material.customProgramCacheKey = () => 'venue-person-1';
  const depth = new MeshDepthMaterial({ depthPacking: 3201 });
  depth.onBeforeCompile = shader => {
    shader.uniforms.uPose = { value: pose };
    shader.vertexShader = SKIN_GLSL + POSE_GLSL + '\n' + shader.vertexShader
      .replace('#include <begin_vertex>', 'vec3 transformed = (skinNow() * vec4(position * SPAN, 1.)).xyz; vFade = 1.;');
  };
  depth.customProgramCacheKey = () => 'venue-person-depth-1';
  return { material, depth };
}

/** 读取本场所用到的人物。缺任何文件都抛错，由入口决定沿用原画面。 */
export async function loadCast(id, people, base, textures) {
  const names = people.map((person, index) => person.worker ? castActor(id, person, index) : null);
  const wanted = new Set(names.filter(Boolean));
  const street = await fetchPeople(base + 'street/people');
  const heights = Object.fromEntries(['f', 'm'].map(sex => [sex, street.clips.find(clip => clip.sex === sex).height]));
  const staff = await fetchPeople(base + 'venue/staff', heights);
  const set = { ...street, people: [...street.people, ...staff.people].filter(({ name }) => wanted.has(name)) };
  const clips = [...street.clips, ...staff.clips.map(clip => clip.name === 'work_table' ? { ...clip, use: 'table' } : clip)].filter(({ name }) => !/laugh|fast/.test(name));
  // 两组动作合成一张贴图，重新排行号
  for (const sex of ['f', 'm']) {
    let start = 0;
    for (const clip of clips) if (clip.sex === sex) { clip.start = start; start += clip.frames; }
  }
  set.clips = clips;
  await Promise.all(set.people.map(person => dressPerson(person, textures)));
  for (const person of set.people) {
    person.pose = poseTexture(set, person, clips.filter(({ sex }) => sex === person.sex));
    await pause();
  }
  return { ...set, castFor: person => names[people.indexOf(person)], dispose() { for (const { map, normalMap, pose } of set.people) for (const texture of [map, normalMap, pose]) texture.dispose(); } };
}

/**
 * @param {object} options
 * @param {import('three').Group} options.group createAmbient 的人物组，userData.people 是全部角色
 * @param {object} options.set loadCast 的结果
 * @param {() => ({actors: number[], opacities: number[]})} [options.occlusion] 挡住镜头的角色及其透明度
 */
export function createCast({ group, set, occlusion, scale = 1.42, lift = 0 }) {
  const { people, bodies: solid = [] } = group.userData, bodies = hideBodies(group, people), random = rng(515), resources = [], meshes = [];
  const actors = people.map((person, index) => {
    const who = set.people.findIndex(({ name }) => name === set.castFor(person));
    if (who < 0) return null;
    const { sex } = set.people[who], roll = random();
    const clips = {};
    for (const clip of set.clips) if (clip.sex === sex) (clips[clip.use] ??= []).push(clip);
    return { person, index, who, phase: roll * 40, pick: use => clips[use][Math.floor(roll * 97) % clips[use].length], clip: null, before: null, blend: 0, clock: 0, yaw: null };
  });
  const counts = set.people.map((_, who) => actors.filter(actor => actor?.who === who).length);
  set.people.forEach((person, who) => {
    const { material, depth } = personMaterial(person);
    resources.push(material, depth);
    meshes[who] = person.levels.map(({ position, normal, uv, bone, weight, index }) => {
      const geometry = new BufferGeometry(), count = counts[who];
      for (const [name, array, size, normalized] of [['position', position, 4, true], ['normal', normal, 4, true], ['uv', uv, 2, true], ['aBone', bone, 4, false], ['aWeight', weight, 4, true]]) {
        geometry.setAttribute(name, new BufferAttribute(array, size, normalized));
      }
      geometry.setIndex(new BufferAttribute(index, 1));
      for (const [name, size] of [['aPose', 4], ['aNext', 4], ['aLook', 2]]) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage));
      const mesh = new InstancedMesh(geometry, material, count);
      Object.assign(mesh, { name: 'venue-person', customDepthMaterial: depth, castShadow: true, receiveShadow: true, frustumCulled: false, count: 0, raycast() {} });
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      group.add(mesh);
      resources.push(geometry, mesh);
      return mesh;
    });
  });

  group.userData.taken = true;
  for (const mesh of solid) mesh.visible = false;
  const place = new Matrix4(), spot = new Vector3(), turn = new Quaternion(), size = new Vector3(), up = new Vector3(0, 1, 0), eye = new Vector3(), world = new Vector3();
  const frameOf = (clip, seconds) => { const at = (seconds * clip.fps) % clip.frames, low = Math.floor(at); return [clip.start + low, clip.start + (low + 1) % clip.frames, at - low]; };

  function update(dt, camera) {
    bodies.mark();
    camera.getWorldPosition(eye);
    group.updateWorldMatrix(true, false);
    for (const mesh of meshes.flat()) mesh.count = 0;
    const faded = occlusion?.();
    for (const actor of actors) {
      if (!actor) continue;
      const { person } = actor, { root } = person;
      if (!person.visible || person.yielding) { actor.yaw = null; continue; }
      const moved = actor.x === undefined ? 0 : Math.hypot(root.position.x - actor.x, root.position.z - actor.z);
      actor.x = root.position.x; actor.z = root.position.z;
      // 位移速度决定步频，脚不打滑；瞬移不算走
      const pace = dt > 0 && moved < 1 ? moved / dt : 0;
      actor.pace = (actor.pace ?? pace) + (pace - (actor.pace ?? pace)) * Math.min(1, dt * 8);
      const clip = actor.pick(useFor(person.shown, actor.pace > .25)), grow = root.scale.x * scale;
      if (clip !== actor.clip) {
        actor.before = actor.clip && frameOf(actor.clip, actor.clock)[0];
        actor.blend = actor.before === null ? 0 : 1;
        actor.clip = clip;
        actor.clock = actor.phase;
      }
      actor.clock += clip.speed ? dt * actor.pace / (clip.speed * grow) : dt;
      actor.blend = Math.max(0, actor.blend - dt / BLEND);
      // 原模型面朝 +x，真人面朝 +z
      const goal = root.rotation.y + Math.PI / 2, gap = Math.atan2(Math.sin(goal - (actor.yaw ?? goal)), Math.cos(goal - (actor.yaw ?? goal)));
      actor.yaw = (actor.yaw ?? goal) + Math.sign(gap) * Math.min(Math.abs(gap), TURN * dt);
      const [low, high, part] = frameOf(clip, actor.clock);
      const far = world.copy(root.position).applyMatrix4(group.matrixWorld).distanceTo(eye) / grow;
      const mesh = meshes[actor.who][far < NEAR[0] ? 0 : far < NEAR[1] ? 1 : 2], at = mesh.count++, { attributes } = mesh.geometry;
      mesh.setMatrixAt(at, place.compose(spot.copy(root.position).setY(root.position.y + lift), turn.setFromAxisAngle(up, actor.yaw), size.setScalar(grow)));
      attributes.aPose.setXYZW(at, low, high, part, 1);
      attributes.aNext.setXYZW(at, actor.before ?? 0, 0, 0, actor.blend * actor.blend * (3 - 2 * actor.blend));
      const hidden = faded ? faded.actors.indexOf(actor.index) : -1;
      attributes.aLook.setXY(at, 1, hidden < 0 ? 1 : faded.opacities[hidden]);
    }
    for (const mesh of meshes.flat()) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      for (const name of ['aPose', 'aNext', 'aLook']) mesh.geometry.attributes[name].needsUpdate = true;
    }
  }
  return {
    update, count: () => meshes.flat().reduce((sum, mesh) => sum + mesh.count, 0),
    dispose() {
      bodies.restore();
      group.userData.taken = false;
      for (const mesh of solid) mesh.visible = true;
      for (const mesh of meshes.flat()) mesh.removeFromParent();
      for (const resource of resources) resource.dispose();
    },
  };
}
