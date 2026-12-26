// 程序化关节人形球员：骨盆/躯干/头/上臂/前臂/大腿/小腿，动作有待机、跑动、踢球、门将扑救、庆祝
import * as THREE from 'three';
import { computePose } from './pose.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEAM } from '../config.js';
import { canvas, rng } from './textures.js';

// 4-3-3（青队向 +x 进攻；橙队镜像）
export const FORM = [[-48, 0], [-35, -22], [-37, -8], [-37, 8], [-35, 22], [-18, -15], [-20, 0], [-18, 15], [-5, -21], [-2, 0], [-5, 21]];
const NUMBERS = [1, 2, 5, 4, 3, 8, 6, 10, 7, 9, 11];
const SKIN = ['#f1c7a5', '#d9a77f', '#b07a52', '#8a5a3b', '#5e3b26', '#e6b590'];
const HAIR = ['#1b1410', '#3a2618', '#6b4a2b', '#c9a46a', '#0e0e0e'];
const SCALE = 1.32;

// 部件：每种部件一个 InstancedMesh（22 人或 44 只手脚共用一次绘制），关节层级只用来算矩阵
// 辅色区域的种类（1 躯干、2 袖子、3 球袜）：整块几何体同一个值，片元里按局部坐标画出窄边，避免顶点插值把辅色抹满整块
function trim(geo, kind) {
  const id = { torso: 1, sleeve: 2, sock: 3 }[kind];
  geo.setAttribute('aTrim', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(id), 1)); return geo;
}
const torso = new THREE.LatheGeometry([[.17, 0], [.16, .12], [.21, .4], [.25, .54], [.22, .59], [.085, .64]].map(p => new THREE.Vector2(...p)), 12).rotateY(Math.PI / 2).scale(.64, 1, 1);
const boot = new THREE.BoxGeometry(.235, .082, .108, 2, 1, 1);
for (let i = 0; i < boot.attributes.position.count; i++) { const p = boot.attributes.position; if (p.getX(i) > .04) p.setZ(i, p.getZ(i) * .72); if (p.getX(i) < 0 && p.getY(i) > 0) p.setY(i, .055); }
boot.computeVertexNormals(); boot.translate(.05, -.012, 0);
const shell = (h, radius = .132) => new THREE.SphereGeometry(radius, 12, 6, 0, Math.PI * 2, 0, Math.PI * .53).scale(1, h, 1);
const PARTS = {
  torso: { geo: trim(torso, 'torso'), per: 1, mat: 'kit' },
  neck: { geo: new THREE.CylinderGeometry(.065, .07, .12, 8), per: 1, mat: 'skin' },
  head: { geo: new THREE.SphereGeometry(.125, 12, 8).scale(1, 1.12, 1), per: 1, mat: 'skin' },
  hair0: { geo: shell(1), per: 1, mat: 'hair' },
  hair1: { geo: shell(1.3), per: 1, mat: 'hair' },
  hair2: { geo: shell(1.45, .145), per: 1, mat: 'hair' },
  hair3: { geo: mergeGeometries([shell(1.1), new THREE.SphereGeometry(.065, 8, 6).translate(-.14, .03, 0)]), per: 1, mat: 'hair' },
  sleeve: { geo: trim(new THREE.CylinderGeometry(.088, .078, .21, 10).translate(0, -.08, 0), 'sleeve'), per: 2, mat: 'kit' },
  upper: { geo: new THREE.CapsuleGeometry(.057, .22, 2, 8).translate(0, -.15, 0), per: 2, mat: 'skin' },
  fore: { geo: new THREE.CapsuleGeometry(.046, .20, 2, 8).translate(0, -.13, 0), per: 2, mat: 'skin' },
  hand: { geo: new THREE.SphereGeometry(.06, 8, 6).scale(.65, 1.2, 1), per: 2, mat: 'skin' },
  shortsWaist: { geo: new THREE.CylinderGeometry(.175, .195, .16, 12).scale(.7, 1, 1), per: 1, mat: 'dark' },
  shortsLeg: { geo: new THREE.CylinderGeometry(.12, .105, .24, 10).translate(0, -.10, 0), per: 2, mat: 'dark' },
  thigh: { geo: new THREE.CapsuleGeometry(.079, .28, 2, 8).translate(0, -.21, 0), per: 2, mat: 'skin' },
  sock: { geo: trim(new THREE.CylinderGeometry(.071, .048, .33, 10).translate(0, -.215, 0), 'sock'), per: 2, mat: 'sock' },
  boot: { geo: boot, per: 2, mat: 'boot' },
};
const SHORTS = '#141821';

// 辅色覆盖实例主色，发光仍只作用于主色。
function accentMaterial(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 aAccent; attribute float aTrim; varying vec3 vAccent; varying float vTrim; varying vec3 vLocal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAccent=aAccent; vTrim=aTrim; vLocal=position;');
    // 躯干：领口一圈 + 两侧细竖条；袖子：袖口；球袜：袜口
    sh.fragmentShader = 'varying vec3 vAccent; varying float vTrim; varying vec3 vLocal;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float trimMask = vTrim < 1.5 ? max(step(.627, vLocal.y), step(abs(vLocal.x), .016) * step(.12, abs(vLocal.z)) * step(.06, vLocal.y) * step(vLocal.y, .56))
        : vTrim < 2.5 ? step(vLocal.y, -.158) : step(-.085, vLocal.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vAccent, trimMask);`);
  }; return mat;
}

/** 背号图集：一张贴图里横排 1–11 号，按实例偏移 UV */
function numberAtlas() {
  const [c, g] = canvas(128 * 11, 128);
  g.fillStyle = 'rgba(255,255,255,.95)'; g.font = '800 70px "SF Pro Display",-apple-system,"Helvetica Neue",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 1; n <= 11; n++) g.fillText(String(n), (n - 1) * 128 + 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
/** 在关节上挂一个"部件槽位"：空的 Object3D，记录它属于哪个部件 */
function slot(parent, part, x = 0, y = 0, z = 0) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.userData.part = part; parent.add(o); return o; }

function buildRig(r) {
  const root = new THREE.Group(), body = pivot(root, 0, 0, 0);
  const hips = pivot(body, 0, .95, 0), chest = pivot(hips, 0, 0, 0);
  slot(chest, 'torso'); slot(hips, 'shortsWaist', 0, .02, 0);
  const num = slot(chest, 'num', -.145, .40, 0); num.rotation.y = -Math.PI / 2;
  slot(chest, 'neck', 0, .67, 0);
  const neck = pivot(chest, 0, .72, 0), head = slot(neck, 'head', 0, .11, 0);
  const hairKind = (r() * 4) | 0;
  for (let i = 0; i < 4; i++) { const h = slot(head, 'hair' + i, 0, .025, 0); if (i !== hairKind) h.scale.setScalar(0); }
  const limbs = {};
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const sh = pivot(chest, 0, .54, s * .25); slot(sh, 'sleeve'); slot(sh, 'upper');
    const el = pivot(sh, 0, -.3, 0); slot(el, 'fore');
    const hand = slot(el, 'hand', 0, -.29, 0);
    const hp = pivot(hips, 0, -.02, s * .11); slot(hp, 'shortsLeg'); slot(hp, 'thigh');
    const kn = pivot(hp, 0, -.42, 0); slot(kn, 'sock');
    const ank = pivot(kn, 0, -.40, 0); slot(ank, 'boot');
    Object.assign(limbs, { ['sh' + side]: sh, ['el' + side]: el, ['hp' + side]: hp, ['kn' + side]: kn, ['ank' + side]: ank, ['hand' + side]: hand });
  }
  body.scale.setScalar(SCALE);
  const slots = []; root.traverse((o) => { if (o.userData.part) slots.push(o); });
  return { root, body, hips, chest, neck, slots, skin: SKIN[(r() * SKIN.length) | 0], hair: HAIR[(r() * HAIR.length) | 0], ...limbs };
}

function poseHuman(P, dt, time, speed, ctx) {
  const q = computePose(P, dt, time, speed, ctx), k = Math.min(1, dt * 14), L = THREE.MathUtils.lerp;
  for (const name of ['hpL', 'hpR', 'knL', 'knR', 'ankL', 'ankR', 'shL', 'shR', 'elL', 'elR']) P[name].rotation.z = L(P[name].rotation.z, q[name], k);
  P.shL.rotation.x = L(P.shL.rotation.x, q.shXL, k); P.shR.rotation.x = L(P.shR.rotation.x, q.shXR, k);
  P.hips.rotation.y = L(P.hips.rotation.y, q.hipYaw, k); P.chest.rotation.y = L(P.chest.rotation.y, q.chestYaw, k);
  P.hips.rotation.z = L(P.hips.rotation.z, q.lean, k); P.body.rotation.x = L(P.body.rotation.x, q.roll, k);
  P.body.position.y = L(P.body.position.y, q.bodyY, k); P.body.position.z = L(P.body.position.z, q.bodyZ, k);
  P.neck.rotation.y = L(P.neck.rotation.y, q.neckYaw, k); P.neck.rotation.z = -q.lean * .6 + q.neckPitch;
}

export { buildRig as createHumanRig, PARTS as HUMAN_PARTS, poseHuman };

export function createPlayers(scene, ownGeometry = false) {
  const r = rng(2025), players = [[], []], all = [];
  for (let t = 0; t < 2; t++) for (let i = 0; i < 11; i++) {
    const rig = buildRig(r);
    const base = new THREE.Vector2(t ? -FORM[i][0] : FORM[i][0], t ? -FORM[i][1] : FORM[i][1]);
    rig.root.position.set(base.x, 0, base.y); rig.root.rotation.y = t ? Math.PI : 0;
    if (i === 0) { rig.handL.scale.setScalar(1.45); rig.handR.scale.setScalar(1.45); }
    const kitColor = i === 0 ? TEAM[t].keeper : TEAM[t].color;
    const P = { ...rig, team: t, idx: i, n: all.length, kitColor: new THREE.Color(kitColor), base, target: base.clone(), vel: new THREE.Vector2(), phase: r() * 6, glow: 0, selected: false,
      act: null, actT: 0, actDur: 0, actSide: 1, override: null, overrideT: 0, celebrate: 0, celebrateKind: 0, idleSeed: r() * 6, lastSpeed: 0, bootColor: ['#10141b', '#e7edf3', '#c5f439'][Math.floor(r() * 3)] };
    players[t].push(P); all.push(P);
  }
  const N = all.length;
  // ---- 实例化部件 ----
  const mats = {
    kit: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.55, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color('#888888') }),
    sock: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
    skin: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }),
    hair: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: SHORTS, roughness: 0.75 }),
    boot: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.3 }),
  };
  accentMaterial(mats.kit); accentMaterial(mats.sock);
  const inst = {};
  const col = new THREE.Color();
  for (const [name, def] of Object.entries(PARTS)) {
    const geometry = ownGeometry ? def.geo.clone() : def.geo;
    if (!geometry.hasAttribute('aAccent') && (def.mat === 'kit' || def.mat === 'sock')) {
      const colors = all.flatMap(P => Array.from({ length: def.per }, () => new THREE.Color(P.idx === 0 ? TEAM[P.team].keeperAccent : TEAM[P.team].accent).toArray()).flat());
      geometry.setAttribute('aAccent', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
    }
    const m = new THREE.InstancedMesh(geometry, mats[def.mat], N * def.per);
    m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let k = 0; k < N * def.per; k++) {
      const P = all[Math.floor(k / def.per)];
      col.set(def.mat === 'kit' || def.mat === 'sock' ? P.kitColor : def.mat === 'skin' ? (name === 'hand' && P.idx === 0 ? TEAM[P.team].keeperGlove : P.skin) : def.mat === 'boot' ? P.bootColor : def.mat === 'hair' ? P.hair : '#ffffff');
      m.setColorAt(k, col);
    }
    scene.add(m); inst[name] = { mesh: m, per: def.per, mat: def.mat };
  }
  // 背号：图集 + 每实例 UV 偏移（一次绘制）
  const numMat = new THREE.MeshBasicMaterial({ map: numberAtlas(), transparent: true, depthWrite: false });
  numMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aNum;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x = (vMapUv.x + aNum) / 11.0;');
  };
  const numGeo = new THREE.PlaneGeometry(0.26, 0.26);
  numGeo.setAttribute('aNum', new THREE.InstancedBufferAttribute(new Float32Array(all.map((P) => NUMBERS[P.idx] - 1)), 1));
  const nums = new THREE.InstancedMesh(numGeo, numMat, N); nums.frustumCulled = false; scene.add(nums);
  inst.num = { mesh: nums, per: 1, mat: 'num' };
  // 脚下光环：加法混合，用实例颜色的亮度表示强弱
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.62, 0.8, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), N);
  rings.frustumCulled = false; scene.add(rings);
  // 四角灯塔的软影固定在世界方向，离地时缩小并淡出。
  const [shadowCanvas, sg] = canvas(256, 256);
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    sg.save(); sg.translate(128, 128); sg.rotate(angle); sg.scale(1, .22);
    const grad = sg.createRadialGradient(0, 0, 0, 0, 0, 122); grad.addColorStop(0, 'rgba(0,0,0,.9)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = grad; sg.fillRect(-128, -128, 256, 256); sg.restore();
  }
  const shadowGeo = new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1), 1); shadowGeo.setAttribute('aFade', fade);
  const shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), color: '#000000', transparent: true, opacity: .32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  shadowMat.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aFade; varying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade=aFade;'); sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a*=vFade;'); };
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, N); shadows.frustumCulled = false; scene.add(shadows);
  // 预先给每个槽位分配实例序号，避免每帧计数
  for (const P of all) { const c = {}; for (const o of P.slots) { const part = o.userData.part; c[part] = (c[part] ?? -1) + 1; o.userData.k = P.n * inst[part].per + c[part]; } }
  const m4 = new THREE.Matrix4(), ringPos = new THREE.Vector3(), ringQ = new THREE.Quaternion(), ringS = new THREE.Vector3();

  /** 把每个球员关节层级的世界矩阵写进各部件的实例矩阵 */
  function sync(time) {
    for (const P of all) {
      P.root.updateMatrixWorld(true);
      for (const o of P.slots) inst[o.userData.part].mesh.setMatrixAt(o.userData.k, o.matrixWorld);
      // 发光：球衣颜色提亮（配合泛光）
      const g = 1 + P.glow * 1.4 + (P.celebrate > 0 ? 0.5 : 0);
      for (const name of ['torso', 'sleeve', 'sock']) { const I = inst[name]; for (let j = 0; j < I.per; j++) I.mesh.setColorAt(P.n * I.per + j, col.copy(P.kitColor).multiplyScalar(g)); }
      const height = Math.max(0, P.body.position.y), size = Math.max(.35, 1 - height * .8);
      ringPos.set(P.root.position.x, .015, P.root.position.z); ringS.setScalar(size);
      shadows.setMatrixAt(P.n, m4.compose(ringPos, ringQ, ringS)); fade.setX(P.n, Math.max(.1, 1 - height * 1.6));
      // 光环
      const a = 0.18 + P.glow * 0.6 + (P.selected ? 0.6 + Math.sin(time * 6) * 0.2 : 0), sc = 1 + P.glow * 0.4 + (P.selected ? 0.3 : 0);
      ringPos.set(P.root.position.x, 0.03, P.root.position.z); ringS.setScalar(sc);
      rings.setMatrixAt(P.n, m4.compose(ringPos, ringQ, ringS));
      rings.setColorAt(P.n, col.set(TEAM[P.team].color).multiplyScalar(a));
    }
    for (const I of Object.values(inst)) I.mesh.instanceMatrix.needsUpdate = true;
    inst.torso.mesh.instanceColor.needsUpdate = true; inst.sleeve.mesh.instanceColor.needsUpdate = true; inst.sock.mesh.instanceColor.needsUpdate = true;
    shadows.instanceMatrix.needsUpdate = true; fade.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true;
  }

  const pos = (t, i) => players[t][i].root.position;

  // 动作触发
  function kick(t, i) { const p = players[t][i]; p.act = 'kick'; p.actT = 0; p.actDur = 0.42; p.glow = 1; }
  function dive(t, z, delay) { const p = players[t][0]; p.act = 'dive'; p.actT = -delay; p.actDur = 1.1; p.actSide = Math.sign(z - p.root.position.z) || 1; p.diveZ = THREE.MathUtils.clamp(z, -3.4, 3.4); }
  function runTo(t, i, x, z, secs) { const p = players[t][i]; p.override = new THREE.Vector2(x, z); p.overrideT = secs; }
  function celebrate(t) { for (const p of players[t]) { p.celebrate = 3 + Math.random() * 0.4; p.celebrateKind = Math.floor(Math.random() * 3); } }
  function select(t, i) { for (const team of players) for (const p of team) p.selected = p.team === t && p.idx === i; }

  const tmp = new THREE.Vector2();
  /**
   * @param {{possession:number, phase:string}} S 比赛状态
   * @param {{x,y,z}} ball 球位置
   */
  function update(dt, time, S, ball) {
    for (let t = 0; t < 2; t++) for (let i = 0; i < 11; i++) {
      const P = players[t][i], dir = t ? -1 : 1, keeper = i === 0;
      // ---- 目标位置：阵型随控球方前压，向球的方向收缩 ----
      const attack = S.possession === t ? 10 : -4;
      let tx = P.base.x + (keeper ? 0 : attack * dir) + (ball.x - P.base.x) * (keeper ? 0.04 : 0.14);
      let tz = P.base.y + (ball.z - P.base.y) * (keeper ? 0.1 : 0.2);
      if (keeper) tz = THREE.MathUtils.clamp(tz, -3, 3);
      if (P.override && P.overrideT > 0) { P.overrideT -= dt; tx = P.override.x; tz = P.override.y; if (P.overrideT <= 0) P.override = null; }
      if (S.phase === 'celebrate' && P.celebrate > 0 && P.celebrateKind !== 1) { tx = P.root.position.x; tz = P.root.position.z; }
      if (S.phase === 'kickoff-line') { tx = P.base.x * 0.9; tz = P.base.y; }
      P.target.set(THREE.MathUtils.clamp(tx, -51.5, 51.5), THREE.MathUtils.clamp(tz, -33, 33));
      // ---- 移动：限速 + 平滑加速 ----
      tmp.set(P.target.x - P.root.position.x, P.target.y - P.root.position.z);
      const d = tmp.length(), maxV = P.override ? 8 : 5.5;
      const want = d > 0.3 ? tmp.multiplyScalar(Math.min(maxV, d * 1.2) / d) : tmp.set(0, 0);
      P.vel.lerp(want, Math.min(1, dt * 4));
      if (P.act !== 'dive') { P.root.position.x += P.vel.x * dt; P.root.position.z += P.vel.y * dt; }
      else if (P.actT > 0 && P.actT < P.actDur) P.root.position.z += (P.diveZ - P.root.position.z) * Math.min(1, dt * 5); // 扑向球的方向
      const speed = P.vel.length();
      // ---- 朝向：跑动时面向移动方向，否则面向球 ----
      const face = speed > 1.2 ? Math.atan2(-P.vel.y, P.vel.x) : Math.atan2(-(ball.z - P.root.position.z), ball.x - P.root.position.x);
      let dy = face - P.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      P.root.rotation.y += dy * Math.min(1, dt * 6);
      // ---- 姿态 ----
      poseHuman(P, dt, time, speed, { acceleration: (speed - P.lastSpeed) / Math.max(dt, .001) / 7, turnRate: dy * 6,
        ballYaw: Math.atan2(Math.sin(Math.atan2(-(ball.z - P.root.position.z), ball.x - P.root.position.x) - P.root.rotation.y), Math.cos(Math.atan2(-(ball.z - P.root.position.z), ball.x - P.root.position.x) - P.root.rotation.y)),
        keeper, ballNear: Math.hypot(ball.x + dir * 52.5, ball.z) < 30, diveSide: P.actSide * (Math.sign(Math.cos(P.root.rotation.y)) || 1) });
      P.lastSpeed = speed;
      P.glow = Math.max(0, P.glow - dt * 1.1);
    }
    sync(time);
  }

  // 预热前写入初始姿态和实例颜色，首帧沿用同一套着色器。
  sync(0);
  return {
    setQuality(level) { shadows.visible = level !== 'low'; },
    get stats() { return { playerParts: Object.keys(inst).length + 2, floodShadows: shadows.visible, playerTriangles: Object.values(inst).reduce((n, I) => n + (I.mesh.geometry.index?.count ?? I.mesh.geometry.attributes.position.count) / 3 * I.mesh.count, 0) + N * 82 }; },
    /** 人偶部件与脚下光环，写实层接管时隐藏或调暗。 */
    bodies: Object.values(inst).map(({ mesh }) => mesh), rings, shadows,
    players, pos, update, kick, dive, runTo, celebrate, select,
    flash(t, i) { players[t][i].glow = 1; },
    resetPositions() { for (const team of players) for (const p of team) { p.root.position.set(p.base.x, 0, p.base.y); p.vel.set(0, 0); p.override = null; p.celebrate = 0; p.act = null; } },
  };
}
