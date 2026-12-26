// 真人球员：骨骼姿势存成贴图，由显卡按实例混合两段动作；队服颜色、背号、肤色和脸都按实例取。
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4,
  MeshDepthMaterial, MeshStandardMaterial, Quaternion, RGBADepthPacking, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { TEAM } from '../../config.js';
import { SKIN_GLSL } from '../../world/people-kit.js';
import { canvas, rng } from '../textures.js';

export const SIZE = 1.22;                // 比真人略高，转播机位下仍看得清
const NUMBERS = [1, 2, 5, 4, 3, 8, 6, 10, 7, 9, 11];
const LONG_HAIR = [3, 9];                // 每队留长发的两个位置
const FADE = .2;                         // 换动作的过渡秒数
const SHORTS = ['#f2f5f4', '#171c26'];
// 移动速度（米每秒）与动作的对应
const GAITS = [['stand', 0], ['walk', .35], ['jog', 1.7], ['run', 3.1], ['sprint', 4.6]];

/** 按速度选步态。current 是当前步态，用来留出余量，避免在分界处来回切换。 */
export function gaitOf(speed, current) {
  let at = 0;
  for (let i = 1; i < GAITS.length; i++) {
    const edge = GAITS[i][1] * (GAITS.findIndex(([name]) => name === current) >= i ? .82 : 1.06);
    if (speed >= edge) at = i;
  }
  return GAITS[at][0];
}

/** 扑向世界坐标 z 的正负方向时，对门将自己来说是左还是右。 */
export const diveClip = (yaw, side) => -Math.cos(yaw) * side >= 0 ? 'diveL' : 'diveR';

/** 决定一名球员此刻的动作。返回动作名，以及动作自身的时间（循环动作为空）。 */
export function actionOf(P, speed, gait) {
  if (P.act === 'dive' && P.actT > 0) return { use: diveClip(P.root.rotation.y, P.actSide), at: P.actT };
  if (P.kickAt < .8 && (P.kickAt < .34 || speed < 1.5)) return { use: 'kick', at: P.kickAt };
  if (P.celebrate > 0) {
    if (P.celebrateKind === 0) return { use: 'joy' };
    if (P.celebrateKind === 2) return { use: 'raise' };
    if (speed < 1) return { use: 'cheer' };
  }
  if (P.guard && speed < 1.2) return { use: 'ready' };
  return { use: gait };
}

function numberSheet() {
  const [c, g] = canvas(128 * 11, 128);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 116px "Helvetica Neue",Arial,sans-serif';
  for (let n = 1; n <= 11; n++) { g.save(); g.translate((n - .5) * 128, 70); g.scale(n > 9 ? .8 : .96, 1); g.fillText(String(n), 0, 0); g.restore(); }
  const texture = new CanvasTexture(c);
  texture.flipY = false; texture.anisotropy = 4;
  return texture;
}

const POSE = `${SKIN_GLSL}
  attribute vec4 aNext, aWear;
  mat4 skinNow() {
    mat4 now = skinAt(aPose.x) * (1. - aPose.z) + skinAt(aPose.y) * aPose.z;
    if (aPose.w > .999) return now;
    return now * aPose.w + (skinAt(aNext.x) * (1. - aNext.z) + skinAt(aNext.y) * aNext.z) * (1. - aPose.w);
  }
`;

function kitMaterial({ map, normalMap, pose }, faces, numbers) {
  const material = new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(1.1, 1.1), roughness: .8, metalness: 0 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uPose: { value: pose }, uFaces: { value: faces }, uNumbers: { value: numbers } });
    shader.vertexShader = `${POSE}
      attribute vec3 aMain, aTrim, aShorts, aSkin;
      varying vec3 vMain, vTrim, vShorts, vSkin; varying vec4 vWear; varying float vGlove;
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'mat4 skin = skinNow(); vec3 objectNormal = mat3(skin) * normal;')
      .replace('#include <begin_vertex>', `vec3 transformed = (skin * vec4(position * SPAN, 1.)).xyz;
        vMain = aMain; vTrim = aTrim; vShorts = aShorts; vSkin = aSkin; vWear = aWear;
        vGlove = aWear.y * (step(9.5, aBone.x) * step(aBone.x, 20.5) + step(27.5, aBone.x) * step(aBone.x, 38.5));`);
    shader.fragmentShader = `uniform sampler2D uFaces, uNumbers;
      varying vec3 vMain, vTrim, vShorts, vSkin; varying vec4 vWear; varying float vGlove;
      float box(vec2 p, vec2 a, vec2 b) { return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
      float digit(vec2 at) { return box(at, vec2(.02), vec2(.98)) * texture2D(uNumbers, vec2((vWear.z + clamp(at.x, 0., 1.)) / 11., at.y)).a; }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        bool body = vMapUv.x < .6667;
        float gloss = .5, bare = 1.;
        if (body) {
          vec2 at = vec2(vMapUv.x * 1.5, vMapUv.y);
          vec3 zone = texture2D(map, at).rgb;
          float side = max(step(at.x, .29), step(.71, at.x)), leg = max(step(at.x, .262), step(.738, at.x));
          float shorts = side * step(at.y, .188), socks = leg * step(.32, at.y) * step(at.y, .57);
          float boots = step(.7, at.y) * step(.205, at.x) * step(at.x, .795) * max(step(at.x, .345), step(.655, at.x));
          float torso = (1. - shorts) * (1. - socks);
          // 球衣有很淡的竖向织纹，号码在背后（贴图里倒置）和左胸
          float weave = 1. + .07 * step(.5, fract(at.x * 26.)) * torso;
          vec3 cloth = vMain * weave * (1. - shorts) + vShorts * shorts;
          cloth = mix(cloth, vTrim, max(zone.b, socks * step(at.y, .345)));
          float mark = digit(vec2((.5 - at.x) / .2 + .5, (.268 - at.y) / .2 + .5)) + digit(vec2((at.x - .452) / .062 + .5, (at.y - .575) / .062 + .5));
          cloth = mix(cloth, vec3(.92), min(mark, 1.) * torso * .96);
          cloth *= zone.r * zone.r * 1.2;
          bare = zone.g;
          vec3 look = mix(cloth, vSkin * zone.r * 1.22, bare);
          look = mix(look, zone.rrr * zone.r * mix(vec3(.9), vTrim, .25), boots);
          look = mix(look, vec3(.80, .83, .86) * (.7 + .3 * zone.r), vGlove);
          diffuseColor.rgb *= look;
          gloss = mix(mix(.78, .5, bare), .32, boots);
        } else if (vMapUv.y < .5) {
          vec2 cell = vec2(mod(vWear.x, 4.), floor(vWear.x / 4.));
          diffuseColor.rgb *= texture2D(uFaces, (cell + clamp(vec2((vMapUv.x - .6667) * 3., vMapUv.y * 2.), .003, .997)) / vec2(5., 2.)).rgb;
        } else {
          vec4 lock = texture2D(uFaces, (vec2(4., 0.) + clamp(vec2((vMapUv.x - .6667) * 3., vMapUv.y * 2. - 1.), .003, .997)) / vec2(5., 2.));
          if (lock.a < .4) discard;
          diffuseColor.rgb *= lock.rgb * 1.6;
          gloss = .7;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gloss;')
      .replace('#include <normal_fragment_maps>', `if (body) {
          vec3 bump = texture2D(normalMap, vec2(vMapUv.x * 1.5, vMapUv.y)).xyz * 2. - 1.;
          bump.xy *= normalScale;
          normal = normalize(tbn * bump);
        }`)
      .replace('#include <emissivemap_fragment>', `
        // 灯塔从四面照来，轮廓和皮肤边缘有一圈冷亮
        vec3 eye = normalize(vViewPosition);
        float rim = pow(1. - clamp(dot(eye, normal), 0., 1.), 3.);
        totalEmissiveRadiance += diffuseColor.rgb * (rim * vec3(.9, .98, 1.1) + vWear.w * .55 + (body ? 0. : .05));`);
  };
  material.customProgramCacheKey = () => 'match-player';
  return material;
}

/** 影子贴图里同样按姿势变形。 */
function depthMaterial(pose) {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = shader => {
    shader.uniforms.uPose = { value: pose };
    shader.vertexShader = POSE + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = (skinNow() * vec4(position * SPAN, 1.)).xyz;');
  };
  material.customProgramCacheKey = () => 'match-player-depth';
  return material;
}

function levelGeometry({ position, normal, uv, bone, weight, index }, count) {
  const geometry = new BufferGeometry();
  for (const [name, array, size, normalized] of [['position', position, 4, true], ['normal', normal, 4, true], ['uv', uv, 2, true], ['aBone', bone, 4, false], ['aWeight', weight, 4, true]]) {
    geometry.setAttribute(name, new BufferAttribute(array, size, normalized));
  }
  geometry.setIndex(new BufferAttribute(index, 1));
  for (const name of ['aPose', 'aNext', 'aWear']) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage));
  for (const name of ['aMain', 'aTrim', 'aShorts', 'aSkin']) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(count * 3), 3));
  return geometry;
}

/** 场边的替补和摄影记者：坐着不动的人，用低精度网格。 */
export function sidelinePlan() {
  const list = [];
  for (let i = 0; i < 12; i++) {
    const team = i < 6 ? 0 : 1;
    list.push({ x: (team ? 10 : -10) + (i % 6 - 2.5) * .95, y: .12, z: -40.35, yaw: 0, team, sub: true });
  }
  for (let i = 0; i < 16; i++) {
    const side = i < 8 ? -1 : 1;
    list.push({ x: side * 55.4, y: -.12, z: (i % 8 < 4 ? -14.5 : 5) + (i % 4) * 3, yaw: -side * Math.PI / 2 });
  }
  return list;
}

export function createSquad(scene, set, { map, faces }, players) {
  const all = players.players.flat(), random = rng(911), numbers = numberSheet();
  const clip = Object.fromEntries(['stand', 'walk', 'jog', 'run', 'sprint', 'cheer', 'joy', 'raise', 'ready', 'kick', 'diveL', 'diveR', 'sit'].map(use => [use, set.clips.filter(item => item.use === use)]));
  const color = new Color(), meshes = [], materials = [], groups = [[], [], []];
  const seated = sidelinePlan();
  for (const P of all) {
    const long = LONG_HAIR.includes(P.idx), body = long ? 1 : 0, state = P.live = {
      body, slot: groups[body].length, face: long ? 0 : 1 + (P.idx * 3 + P.team * 4 + (P.idx > 5 ? 1 : 0)) % 7,
      now: null, next: null, mix: 1, phase: random(), size: SIZE * (.97 + random() * .06), gait: 'stand', pick: Math.floor(random() * 97),
    };
    P.kickAt = 9;
    groups[body].push({ P, ...state, number: NUMBERS[P.idx], keeper: P.idx === 0, team: P.team });
  }
  for (const [i, spot] of seated.entries()) groups[2].push({ spot, body: 0, face: 1 + i % 7, team: spot.team, size: SIZE * .98, phase: random() });

  for (const [g, list] of groups.entries()) {
    const person = set.people[g === 1 ? 1 : 0], geometry = levelGeometry(person.levels[g === 2 ? 1 : 0], list.length);
    const material = g === 2 ? meshes[0].material : kitMaterial({ ...map[g], pose: person.pose }, faces, numbers);
    const mesh = new InstancedMesh(geometry, material, list.length), { aMain, aTrim, aShorts, aSkin, aWear } = geometry.attributes;
    if (g < 2) materials.push(material);
    mesh.name = 'match-player';
    mesh.customDepthMaterial = g === 2 ? meshes[0].customDepthMaterial : depthMaterial(person.pose);
    mesh.castShadow = true; mesh.receiveShadow = g < 2; mesh.frustumCulled = false; mesh.raycast = () => {};
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const [i, one] of list.entries()) {
      const team = TEAM[one.team ?? 0], press = one.spot && !one.spot.sub;
      const put = (to, value) => { color.set(value); to.setXYZ(i, color.r, color.g, color.b); };
      put(aMain, press ? '#2b3038' : one.keeper ? team.keeper : team.color);
      put(aTrim, press ? '#d8dbe0' : one.keeper ? team.keeperAccent : team.accent);
      put(aShorts, press ? '#1b1e24' : one.keeper ? '#20242e' : SHORTS[one.team]);
      const tone = set.tones[one.face];
      color.setRGB(...tone, SRGBColorSpace);
      aSkin.setXYZ(i, color.r, color.g, color.b);
      aWear.setXYZW(i, one.face, one.keeper ? 1 : 0, one.spot ? 11 : one.number - 1, 0); // 场边的人不印号码，取字表之外的空白格
    }
    scene.add(mesh); meshes.push(mesh);
  }

  const place = new Matrix4(), spot = new Vector3(), turn = new Quaternion(), grow = new Vector3(), upright = new Vector3(0, 1, 0);
  const frameOf = (track, target, i, mix) => {
    const { clip: { start, frames, fps, use }, at } = track, once = use === 'kick' || use.startsWith('dive');
    const frame = once ? Math.min(at * fps, frames - 1.001) : (at * fps) % frames, low = Math.floor(frame);
    target.setXYZW(i, start + low, start + (once ? Math.min(low + 1, frames - 1) : (low + 1) % frames), frame - low, mix);
  };
  // 场边的人只在开始时摆一次，之后随时间缓慢换姿势
  function seat(time) {
    const mesh = meshes[2], sit = clip.sit[0];
    for (const [i, { spot: s, phase, size }] of groups[2].entries()) {
      mesh.setMatrixAt(i, place.compose(spot.set(s.x, s.y, s.z), turn.setFromAxisAngle(upright, s.yaw), grow.setScalar(size)));
      frameOf({ clip: sit, at: phase * 12 + time }, mesh.geometry.attributes.aPose, i, 1);
    }
    mesh.geometry.attributes.aPose.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt, time, ball) {
    for (const P of all) {
      const { live } = P, mesh = meshes[live.body], i = live.slot, { aPose, aNext, aWear } = mesh.geometry.attributes, speed = P.vel.length();
      if (P.act === 'kick' && P.actT < P.lastKick) P.kickAt = P.actT;
      else if (P.act === 'kick' && P.kickAt > 1) P.kickAt = P.actT;
      else P.kickAt += dt;
      P.lastKick = P.act === 'kick' ? P.actT : Infinity;
      P.guard = P.idx === 0 && Math.hypot(ball.x + (P.team ? -1 : 1) * 52.5, ball.z) < 30;
      live.gait = gaitOf(speed, live.gait);
      const { use, at } = actionOf(P, speed, live.gait), options = clip[use], wanted = options[live.pick % options.length];
      if (live.now?.clip !== wanted) {
        // 走跑之间换步态时脚步相位接着走，其余动作从头开始
        const { now } = live, stride = now && now.clip.speed && wanted.speed;
        const from = stride ? (now.at * now.clip.fps / now.clip.frames % 1) * wanted.frames / wanted.fps : at ?? (live.pick % 13) * .21;
        live.next = now; live.now = { clip: wanted, at: from }; live.mix = now ? 0 : 1;
      }
      const pace = track => track.clip.speed ? Math.min(1.7, Math.max(.55, speed / (track.clip.speed * live.size))) : 1;
      if (at === undefined) live.now.at += dt * pace(live.now); else live.now.at = at;
      if (live.next) live.next.at += dt * pace(live.next);
      live.mix = Math.min(1, live.mix + dt / (use === 'kick' ? .07 : FADE));
      const eased = live.mix * live.mix * (3 - 2 * live.mix);
      frameOf(live.now, aPose, i, eased);
      if (live.next) frameOf(live.next, aNext, i, 1);
      aWear.setW(i, P.glow * .8 + (P.selected ? .35 : 0));
      const { x, z } = P.root.position;
      // 原人偶面朝 +x，真人面朝 +z；转弯时身体向内侧倾
      turn.setFromAxisAngle(upright, P.root.rotation.y + Math.PI / 2);
      mesh.setMatrixAt(i, place.compose(spot.set(x, 0, z), turn, grow.setScalar(live.size)));
    }
    for (const mesh of meshes.slice(0, 2)) {
      mesh.instanceMatrix.needsUpdate = true;
      for (const name of ['aPose', 'aNext', 'aWear']) mesh.geometry.attributes[name].needsUpdate = true;
    }
    seat(time);
  }
  seat(0);
  update(0, 0, { x: 0, z: 0 });
  return {
    meshes, update,
    triangles: meshes.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3 * mesh.count, 0),
    dispose() {
      for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
      for (const mesh of meshes.slice(0, 2)) mesh.customDepthMaterial.dispose();
      for (const material of materials) material.dispose();
      numbers.dispose();
      for (const P of all) { delete P.live; delete P.kickAt; delete P.lastKick; delete P.guard; }
    },
  };
}
