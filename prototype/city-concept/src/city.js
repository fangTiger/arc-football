// 城市总装（v2）：buildCity() 负责天空、账本网格地面、水面、街区填充、场所、数据流和 Web3 图层
// 场所布局与状态集中在 LAYOUT，正式实现可以直接迁到 src/city/layout.js
import * as THREE from 'three';
import { C, rng, neon, glowTex, facade, bake, rippleNormal, canvas, tex, DISTRICT_INDEX } from './kit.js';
import { buildStadium } from './stadium.js';
import { BUILDERS, setPlaceQuality } from './places.js';
import { buildFlows } from './flows.js';
import { ledgerGround, blockBand, hashRing } from './web3.js';

// 场所布局：status = live（首批）/ next（第二批，同样亮灯）/ soon（第三批，暗色剪影）
export const LAYOUT = [
  { id: 'stadium', district: 'center', pos: [0, 0], status: 'live', name: ['中央体育场', 'ARC NIGHT MATCH'] },
  { id: 'fx', district: 'finance', pos: [-262, -34], status: 'live', name: ['夜间汇兑所', 'NIGHT EXCHANGE'], hot: 'EURC/USDC 1.0821 · 刚刚' },
  { id: 'mint', district: 'finance', pos: [-340, 96], status: 'live', name: ['造币厂', 'THE MINT'], hot: '铸造 2.4/分' },
  { id: 'vault', district: 'finance', pos: [-218, 108], status: 'next', name: ['金库', 'THE VAULT'] },
  { id: 'gold', district: 'finance', pos: [-352, -118], status: 'soon', name: ['金店', 'GOLD COUNTER'] },
  { id: 'port', district: 'harbor', pos: [36, -236], status: 'next', name: ['跨链港', 'CROSSCHAIN HARBOR'], hot: '进港 1.2M USDC' },
  { id: 'lighthouse', district: 'harbor', pos: [262, -318], status: 'live', name: ['灯塔', 'LIGHTHOUSE'], hot: '大额 3.1M → 金库' },
  { id: 'courier', district: 'harbor', pos: [-190, -236], status: 'soon', name: ['跑腿码头', 'COURIER PIER'] },
  { id: 'bazaar', district: 'market', pos: [262, -46], status: 'next', name: ['夜市', 'NIGHT BAZAAR'], hot: '158 笔/分 ▲2.1×' },
  { id: 'vending', district: 'market', pos: [318, 104], status: 'live', name: ['售货机巷', 'VENDING ALLEY'] },
  { id: 'keys', district: 'market', pos: [212, 118], status: 'next', name: ['钥匙铺', 'KEY CUTTER'] },
  { id: 'clock', district: 'civic', pos: [0, 252], status: 'live', name: ['钟楼', 'CLOCK TOWER'] },
  { id: 'post', district: 'civic', pos: [-292, 238], status: 'soon', name: ['邮局', 'POST OFFICE'] },
  { id: 'apartments', district: 'civic', pos: [168, 236], status: 'soon', name: ['公寓楼', 'APARTMENTS'] },
];
export const DISTRICTS = {
  finance: { name: ['金融区', 'FINANCE'], color: C.finance, label: [-330, -160] },
  harbor: { name: ['港口区', 'HARBOR'], color: C.harbor, label: [-110, -300] },
  market: { name: ['市集区', 'MARKET'], color: C.market, label: [300, 34] },
  civic: { name: ['市政区', 'CIVIC'], color: C.civic, label: [-150, 196] },
};
const WATER_Z = -208;

function sky(scene) {
  const r = rng(3);
  const s = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#03060d') }, bottom: { value: new THREE.Color('#121c31') } },
    vertexShader: 'varying vec3 vp; void main(){ vp=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vp; void main(){ float h=clamp(vp.y*1.6+0.04,0.,1.); gl_FragColor=vec4(mix(bottom,top,pow(h,0.55)),1.); }' }));
  scene.add(s);
  // 星点：少而淡，避免"闪粉感"
  const n = 260, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, ph = Math.acos(0.25 + r() * 0.75); pos.set([Math.sin(ph) * Math.cos(th) * 2400, Math.cos(ph) * 2400, Math.sin(ph) * Math.sin(th) * 2400], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // 圆形软星点：方形点精灵在灯塔光束后面会被泛光放大成方块
  s.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#cfd8ff', map: glowTex(), size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: .3, depthWrite: false })));
}
function water(scene) {
  // 水面：低粗糙度金属，反射环境；倒影用加色竖条假造
  const n = rippleNormal(); n.repeat.set(150, 66);
  const w = new THREE.Mesh(new THREE.PlaneGeometry(3200, 1400), new THREE.MeshStandardMaterial({ color: '#0a1628', roughness: .35, metalness: .95, emissive: '#0e1f3a', emissiveIntensity: .75, normalMap: n, normalScale: new THREE.Vector2(.3, .3), envMapIntensity: .05 })); // v3 收尾：环境反射压到 .05，消除近处水面那块不明高光（RoomEnvironment 的亮面经法线反射出来）
  // 不明高光的来源（逐个隐藏物体 + 着色器分项排查确认）：水面的间接镜面项——RoomEnvironment 里的亮灯板经水面法线反射，
  // 低机位掠射时菲涅尔接近 1，即使 envMapIntensity 很低也会在画面底部中间形成一块白斑。夜景水面不该反射“室内灯板”，
  // 所以只保留 15% 的环境反射，并把粗糙度提到 .35；倒影和碎光由加色条负责
  w.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= .15;'); };
  w.rotation.x = -Math.PI / 2; w.position.set(0, .35, WATER_Z - 700); scene.add(w);
  const shore = new THREE.Mesh(new THREE.PlaneGeometry(3200, .5), neon('#8fe3ff', .9)); shore.rotation.x = -Math.PI / 2; shore.position.set(0, .5, WATER_Z); scene.add(shore);
}
function avenues(scene) {
  // 体育场通往四个城区的大道：一根细冷光线（不再用宽光带）
  for (const [x0, z0, x1, z1] of [[-150, 0, -440, 0], [150, 0, 440, 0], [0, -110, 0, WATER_Z], [0, 110, 0, 222]]) {
    const len = Math.hypot(x1 - x0, z1 - z0), core = new THREE.Mesh(new THREE.PlaneGeometry(len, .35), neon('#8fe3ff', .55));
    core.rotation.x = -Math.PI / 2; core.rotation.z = -Math.atan2(z1 - z0, x1 - x0); core.position.set((x0 + x1) / 2, .4, (z0 + z1) / 2); scene.add(core);
  }
}
/** 街区填充：一个 InstancedMesh（一次绘制）；每栋楼的楼型、城区、色温放在实例属性 aInfo */
function fillBlocks(scene, quality) {
  const r = rng(21), max = quality === 'low' ? 520 : 1100;
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), info = new Float32Array(max * 4);
  const mesh = new THREE.InstancedMesh(geo, facade({ base: '#18202e', metal: .45, rough: .55 }), max);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let n = 0;
  const clear = LAYOUT.map((p) => [p.pos[0], p.pos[1], { stadium: 0, port: 120, bazaar: 62, fx: 48, lighthouse: 40, vending: 44, courier: 30, clock: 60, vault: 36, mint: 40 }[p.id] ?? 30]);
  const low = LAYOUT.filter((p) => ['fx', 'vault', 'mint', 'clock'].includes(p.id)).map((p) => [p.pos[0], p.pos[1]]);
  for (let gx = -520; gx <= 520; gx += 24) for (let gz = -196; gz <= 400; gz += 24) {
    if (n >= max) break;
    const x = gx + 12, z = gz + 12;
    if ((x / 178) ** 2 + (z / 128) ** 2 < 1) continue; // 体育场广场
    if (Math.abs(x) < 14 || Math.abs(z) < 12) continue; // 大道
    if (clear.some(([px, pz, rad]) => (rad && Math.hypot(x - px, z - pz) < rad) || (px === 36 && Math.abs(x - px) < 125 && z < -170))) continue;
    if (Math.abs(x) < 66 && z > 240 && z < 340) continue; // 钟楼前广场：退开塔前一排楼，鸟瞰时塔身和钟面完整露出
    if (r() < .1) continue;
    const d = Math.hypot(x, z * 1.3), fin = x < -150, mkt = x > 150, civ = z > 150, hb = z < -120;
    let h = 5 + r() * 10 + Math.max(0, d - 220) * .05;
    // 金融区：高楼只放在地标背后（北侧和西侧），前排保持低矮，让汇兑所、金库露出完整轮廓
    if (fin && r() < .5 && (z < -70 || x < -400)) h = 26 + r() * 64;
    if (mkt) h *= .7; if (hb) h = 4 + r() * 5; if (d > 470 && r() < .3) h += 30 + r() * 50;
    if (low.some(([px, pz]) => Math.hypot(x - px, z - pz) < 96)) h = Math.min(h, 6 + r() * 5);
    const w = 12 + r() * 7, dd = 12 + r() * 7;
    m4.compose(new THREE.Vector3(x + (r() - .5) * 3, 0, z + (r() - .5) * 3), q, new THREE.Vector3(w, h, dd));
    mesh.setMatrixAt(n, m4);
    const di = DISTRICT_INDEX[fin ? 'finance' : mkt ? 'market' : civ ? 'civic' : hb ? 'harbor' : 'center'];
    const style = hb ? 2 : fin ? 1 : mkt ? 3 : 0;
    info.set([style, di, r() < .5 ? 0 : 1, -1], n * 4); n++;
  }
  mesh.count = n;
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
  scene.add(mesh);
  // 航空障碍灯：h>44 的高楼楼顶四角各一盏小红灯（一次绘制）
  const red = [], tmp = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  for (let i = 0; i < n; i++) { mesh.getMatrixAt(i, tmp); tmp.decompose(P, Q, S); if (S.y <= 44) continue;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) red.push(P.x + sx * (S.x / 2 - .6), S.y + .6, P.z + sz * (S.z / 2 - .6)); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(red, 3));
  scene.add(new THREE.Points(rg, new THREE.PointsMaterial({ map: glowTex(), color: new THREE.Color('#ff3b30').multiplyScalar(1.6), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  return n;
}

export function buildCity(scene, { quality = 'high' } = {}) {
  scene.background = new THREE.Color('#070c18');
  scene.fog = new THREE.FogExp2('#0d1627', 0.00098);
  scene.add(new THREE.HemisphereLight('#8ea2d8', '#0b0f14', .75));
  const moon = new THREE.DirectionalLight('#c9d4ff', .55); moon.position.set(-300, 500, 200); scene.add(moon);
  const stadiumLight = new THREE.PointLight('#dfe8ff', 5, 380, 1.3); stadiumLight.position.set(0, 90, 0); scene.add(stadiumLight);
  sky(scene); water(scene); avenues(scene);
  const ledger = ledgerGround(); scene.add(ledger.mesh);
  scene.add(hashRing());
  const blocks = fillBlocks(scene, quality);
  setPlaceQuality(quality);

  const places = {};
  for (const p of LAYOUT) {
    const built = p.id === 'stadium' ? buildStadium() : BUILDERS[p.id]();
    built.group.position.set(p.pos[0], 0, p.pos[1]);
    bake(built.group); // 静态部件按材质合批
    scene.add(built.group);
    places[p.id] = { ...p, ...built, world: (v) => v && built.group.localToWorld(v.clone()) };
  }
  scene.updateMatrixWorld(true);
  // 灯塔光束指向大额转账的目的地（金库）
  places.lighthouse.aim(places.vault.world(places.vault.hub));
  // 数据光带：日常流量细而暗；粗亮光带只留给大额事件
  const hub = places.stadium.world(places.stadium.hub), links = [];
  for (const p of LAYOUT) if (p.id !== 'stadium' && places[p.id].hub && p.status !== 'soon' && p.id !== 'clock')
    links.push({ from: places[p.id].world(places[p.id].hub), to: hub, a: '#8fe3ff', b: '#8fe3ff', speed: .3, width: .28, intensity: .42 });
  const W = (id) => places[id].world(places[id].hub);
  links.push({ from: W('fx'), to: hub, a: C.euro, b: C.gold, speed: .55, width: .95, intensity: 1.05, lift: 70 }); // 大额事件：国际交换
  links.push({ from: W('port'), to: W('mint'), a: '#8fe3ff', b: '#8fe3ff', speed: .45, width: .4, intensity: .55, lift: 60 }); // 进港 → 铸造
  links.push({ from: W('vault'), to: W('mint'), a: '#8fe3ff', b: '#8fe3ff', speed: .4, width: .32, intensity: .45, lift: 24 }); // 金库调拨
  const flows = buildFlows(links, { radial: quality === 'low' ? 4 : 6, step: quality === 'low' ? 6 : 3 }); scene.add(flows.mesh);
  const aimReflections = reflections(scene, [[262, -318, '#fff1c2', 8, 70, .4], [10, -270, '#ffcf6b', 4, 40, .3], [42, -270, '#ffcf6b', 4, 40, .3], [74, -270, '#ffcf6b', 4, 40, .3], [36, -270, '#8fe3ff', 60, 34, .16], [0, -214, '#8fe3ff', 110, 46, .1], [-130, -214, '#ffd3a1', 36, 40, .07], [150, -214, '#ffd3a1', 40, 40, .07], [-60, -214, '#f08a24', 30, 30, .06]]);
  // 城市倒影条（v3 恢复，k≈0.5）：沿岸每隔一段取一个暖白/冷白光源，倒影条从岸线指向镜头
  const rr = rng(31), city = [];
  for (let x = -620; x <= 620; x += 26 + rr() * 18) { if (Math.abs(x - 36) < 110) continue; const warm = rr() < .65; city.push([x, -212, warm ? '#ffd9a8' : '#cfe0ff', 5 + rr() * 8, 220 + rr() * 160, .5 * (.45 + rr() * .55)]); }
  const aimCity = reflections(scene, city);
  const band = blockBand(); scene.add(band.group);
  const moveCars = traffic(scene, quality === 'low' ? 90 : 180);
  return { places, blocks, band,
    update(t, opts = {}) { flows.update(t); ledger.update(t); moveCars(t); if (opts.camera) { aimReflections(opts.camera); aimCity(opts.camera); } for (const p of Object.values(places)) p.update?.(t, opts); } };
}

/** 水面倒影：在发光物体下方铺加色竖条（便宜的假反射） */
// 倒影条贴图：横向高斯、纵向被波纹打碎成一段段短横线，越远离光源越淡（水面倒影的典型样子）
let streakT;
function streakTex() {
  if (streakT) return streakT;
  const [c, g] = canvas(64, 1024), r = rng(5); g.clearRect(0, 0, 64, 1024);
  for (let y = 0; y < 1024; y += 3 + r() * 5) {
    const v = y / 1024, w = (.25 + r() * .75) * 64 * (1 - v * .45), a = Math.pow(1 - v, 1.6) * (.35 + r() * .65);
    const gr = g.createLinearGradient(32 - w / 2, 0, 32 + w / 2, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(32 - w / 2 + (r() - .5) * 10, y, w, 1.5 + r() * 2.5);
  }
  return (streakT = tex(c, false));
}
export function reflections(scene, pts) {
  const geo = new THREE.PlaneGeometry(1, 1), list = [];
  for (const [x, z, col, w, len, k] of pts) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: streakTex(), color: new THREE.Color(col).multiplyScalar(k * 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.scale.set(w, len, 1); scene.add(m); list.push([m, x, z, len]);
  }
  // 倒影永远从光源指向镜头（水平方向）
  // 镜头在岸上（陆地一侧）时倒影条会铺到街区上，直接隐藏
  return (cam) => { for (const [m, x, z, len] of list) { const a = Math.atan2(cam.position.x - x, cam.position.z - z); m.rotation.y = a; m.position.set(x + Math.sin(a) * len * .42, .6, z + Math.cos(a) * len * .42); m.visible = cam.position.z < WATER_Z; } };
}

/** 车流：沿街道移动的暖白/暗红短光条（一次绘制），亮度低于泛光阈值 */
export function traffic(scene, n = 180) {
  const r = rng(77), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .4, .5), new THREE.MeshBasicMaterial({ color: '#ffffff' }), n);
  const cars = [], cc = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const alongX = r() < .5, lane = (Math.floor(r() * 44) - 22) * 24, sp = (8 + r() * 14) * (r() < .5 ? 1 : -1);
    const z = alongX ? lane : 0, x = alongX ? 0 : lane;
    if (alongX && (z < -200 || z > 400)) { cars.push(null); continue; }
    cars.push({ alongX, x, z, sp, o: r() * 1000, len: 2.5 + r() * 2.5 });
    mesh.setColorAt(i, cc.set(sp > 0 ? '#ffe2b8' : '#ff6a5a').multiplyScalar(sp > 0 ? .7 : .55));
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  scene.add(mesh);
  return (t) => {
    cars.forEach((c, i) => {
      if (!c) { mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
      const u = ((c.o + t * c.sp) % 1000 + 1000) % 1000 - 500;
      if (c.alongX) { p.set(u, .8, c.z + (c.sp > 0 ? 1.6 : -1.6)); s.set(c.len, 1, 1); } else { p.set(c.x + (c.sp > 0 ? 1.6 : -1.6), .8, u * .62 + 100); s.set(1, 1, c.len); }
      const hide = (p.x / 178) ** 2 + (p.z / 128) ** 2 < 1 || p.z < -205;
      mesh.setMatrixAt(i, hide ? m4.makeScale(0, 0, 0) : m4.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
