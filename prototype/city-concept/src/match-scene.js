// 真实比赛场景：直接挂载项目 src/render/ 里的真实模块（球场、关节球员、球、看台人群灯、拼图），
// 作为"进入体育场"过渡的终点。服务器把 /app/ 映射到项目 src/，这里不复制任何比赛代码。
// 正式实现中城市与球场共用同一个 renderer + composer，过渡结束后直接切到球场 scene/camera。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createStadium } from '/app/render/stadium.js';
import { createPlayers } from '/app/render/players.js';
import { createBall } from '/app/render/ball.js';
import { createCrowdLights } from '/app/render/crowd-lights.js';
import { createCameraRig } from '/app/render/camera.js';
import { createTifo } from '/app/render/tifo.js';

// 确定性的伪随机，保证每次截图一致
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hex = (r, n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(r() * 16)]).join('');

/**
 * 预演一段比赛：按脚本传球，让球员跑动、转身、摆臂；同时点亮一批看台人群灯（对应读到的转账）
 * @returns {(dt:number, t:number)=>void} 每帧推进函数
 */
function rehearse(players, ball, lights, rig, camera, { seconds = 9 } = {}) {
  const r = rng(7), S = { possession: 0, phase: 'play' }, b = { x: 0, y: .35, z: 0 }, vel = { x: 0, y: 0, z: 0 };
  // 传球脚本：[开始时间, 传球方 队/号, 接球方 队/号]
  const plan = [[0, [0, 9], [0, 6]], [1.4, [0, 6], [0, 7]], [2.9, [0, 7], [0, 10]], [4.3, [0, 10], [1, 3]], [5.6, [1, 3], [1, 6]], [7.0, [1, 6], [0, 8]], [8.2, [0, 8], [0, 9]]];
  let k = -1, from = { x: 0, z: 0 }, to = { x: 0, z: 0 }, t0 = 0, dur = 1;
  let t = 0, lit = 0;
  function step(dt) {
    t += dt;
    while (k + 1 < plan.length && t >= plan[k + 1][0]) {
      k++; const [ts, [ft, fi], [tt, ti]] = plan[k];
      const fp = players.pos(ft, fi), tp = players.pos(tt, ti);
      from = { x: b.x, z: b.z }; to = { x: tp.x + (tt ? -.7 : .7), z: tp.z }; t0 = ts; dur = Math.max(.6, Math.hypot(to.x - from.x, to.z - from.z) / 20);
      players.kick(ft, fi); players.runTo(tt, ti, to.x - (tt ? -.7 : .7), to.z, dur + .4); S.possession = tt;
      void fp;
    }
    const u = Math.min(1, (t - t0) / dur), e = u * (2 - u);
    const nx = from.x + (to.x - from.x) * e, nz = from.z + (to.z - from.z) * e;
    vel.x = (nx - b.x) / dt; vel.z = (nz - b.z) / dt; b.x = nx; b.z = nz; b.y = .35 + Math.sin(u * Math.PI) * .25;
    // 看台人群灯：每 0.05 秒读到一笔"转账"，点亮一个座位（与真实站点同一套逻辑）
    while (lit < t * 20 && lit < 260) {
      lights.add({ hash: '0x' + hex(r, 64), idx: lit, from: '0x' + hex(r, 40), amount: 10 ** (1 + r() * 4), onPitch: r() < .1 }, t - (260 - lit) * .02);
      lit++;
    }
    players.update(dt, t, S, b); ball.update(dt, b, vel, camera); rig.update(dt, b); lights.update(t);
  }
  const steps = Math.round(seconds * 60); for (let i = 0; i < steps; i++) step(1 / 60);
  return step;
}

/** 完整的真实比赛场景（用于过渡终点） */
export function buildMatchScene(renderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35; pmrem.dispose();
  const stadium = createStadium(scene);
  const players = createPlayers(scene);
  const ball = createBall(scene);
  const lights = createCrowdLights(scene, stadium.seats);
  const tifo = createTifo(scene);
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 4000);
  const rig = createCameraRig(camera);
  const step = rehearse(players, ball, lights, rig, camera);
  // 预热 5.5 秒：远端看台的 USDC 拼图在 1.5 秒后开始翻卡，约 3 秒拼完；预热不足会停在"半个 US"的过渡帧
  for (let i = 0; i < 330; i++) { stadium.update(1 / 60, 9 + i / 60); tifo.update(1 / 60); }
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), dir = new THREE.Vector3(), saved = new THREE.Quaternion();
  return { scene, camera,
    /**
     * 推进一帧并返回转播机位（createCameraRig 的当前位姿）：{ pos, look, fov }。
     * live=false 时画面冻结在预演结束的那一帧（截图用）。
     * 调用方可以临时改动 camera 的位姿做过渡，渲染后调用 restore() 还原，避免偏移累积进转播机位。
     */
    update(dt, t, { live = false } = {}) {
      if (live) { step(dt); stadium.update(dt, t); tifo.update(dt); }
      pos.copy(camera.position); saved.copy(camera.quaternion);
      camera.getWorldDirection(dir); look.copy(pos).addScaledVector(dir, -pos.y / Math.min(-1e-3, dir.y)); // 视线与地面的交点
      return { pos, look, fov: camera.fov };
    },
    restore() { camera.position.copy(pos); camera.quaternion.copy(saved); stadium.sky.position.copy(pos); },
    /** 过渡时把比赛镜头摆到与城市镜头完全相同的位姿 */
    follow(cam) { camera.position.copy(cam.position); camera.quaternion.copy(cam.quaternion); stadium.sky.position.copy(cam.position); } };
}

/** 城市远景里的体育场：同一套关节球员，按真实球场尺寸摆在城市体育场的草皮上（不放球门、不放看台） */
export function cityPlayers(parent) {
  const players = createPlayers(parent);
  const stub = { update() {} }, fakeCam = new THREE.PerspectiveCamera();
  rehearse(players, stub, { add() {}, update() {} }, stub, fakeCam, { seconds: 6 });
  return players;
}
