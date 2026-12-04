// 中央体育场（城市地标，v3）：椭圆阶梯看台、LED 环屏、灯塔、比分屏、看台闪光（含"外援看台"）、全息事件环
// v3：去掉胶囊小人，草皮上换成真实比赛的关节球员（与进场终帧同一套模块）；草皮降亮降饱和，白线不自发光；
//     顶棚提亮为"发光的碗"；出块时只让外环闪一下（全城扩散交给账本地面，每 10 块一次）
import * as THREE from 'three';
import { C, rng, canvas, tex, neon, glowTex, signTex, lightPool } from './kit.js';
import { cityPlayers } from './match-scene.js';
import { BLOCK_TIME } from './web3.js';

const SX = 1.45; // 椭圆：圆形车削后沿 x 拉伸

/** 草皮：返回 [颜色贴图（含白线）, 自发光贴图（不含白线）]；颜色比 v2 降饱和约 20% */
function pitchTex() {
  const W = 1400, H = 950, [c0, g] = canvas(W, H), s = W / 112, X = (x) => (x + 56) * s, Z = (z) => (z + 38) * s;
  g.fillStyle = '#123a18'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#1d5a22' : '#18501d'; g.fillRect(X(-52.5) + i * 105 * s / 20, Z(-34), 105 * s / 20 + 1, 68 * s); }
  const desat = () => { const [c, x] = canvas(W, H); x.filter = 'saturate(0.8)'; x.drawImage(c0, 0, 0); return [c, x]; };
  const [ce] = desat(); // 自发光：只有草色，白线不发光
  const [c, gg] = desat(); return [tex(c, true), tex(ce, true), gg, s, X, Z];
}
function pitchLines(gg, s, X, Z) {
  const g = gg;
  g.strokeStyle = 'rgba(240,248,240,.9)'; g.lineWidth = .22 * s;
  g.strokeRect(X(-52.5), Z(-34), 105 * s, 68 * s);
  g.beginPath(); g.moveTo(X(0), Z(-34)); g.lineTo(X(0), Z(34)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 9.15 * s, 0, 7); g.stroke();
  for (const k of [-1, 1]) { g.strokeRect(Math.min(X(k * 52.5), X(k * 36)), Z(-20.16), 16.5 * s, 40.32 * s); g.strokeRect(Math.min(X(k * 52.5), X(k * 47)), Z(-9.16), 5.5 * s, 18.32 * s); }
}
function ledTex() {
  const [c, g] = canvas(4096, 96);
  g.fillStyle = '#02060c'; g.fillRect(0, 0, 4096, 96);
  const items = [['ARC NIGHT MATCH', '#7fe3ff'], ['LIVE USDC', '#f2f5fb'], ['国际交换  EURC ⇄ USDC  1.0821', '#ffd166'], ['青 2 : 1 橙', '#2fb7a8'], ['外援登场  +48,200 EURC', '#5b8cff'], ['城市快讯  跨链港 进港 1.2M', '#3fa9f5']];
  let x = 20; g.textBaseline = 'middle'; g.font = '800 54px -apple-system,"PingFang SC",sans-serif';
  for (let k = 0; x < 4096; k++) { const [t, col] = items[k % items.length]; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.fillText(t, x, 50); x += g.measureText(t).width + 70; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText('•', x - 45, 50); }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
}
function facadeStripeTex() {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = '#070b14'; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 32; i++) { const col = i % 2 ? C.orange : C.teal; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.fillRect(i * 32 + 13, 14, 6, 100); }
  g.shadowBlur = 0; g.fillStyle = 'rgba(223,232,255,.9)'; g.fillRect(0, 4, 1024, 3); g.fillRect(0, 121, 1024, 3);
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(6, 1); return t;
}

export function buildStadium() {
  const group = new THREE.Group(), dyn = new THREE.Group(); dyn.userData.dynamic = true; group.add(dyn);
  const r = rng(11);
  // 广场
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(100, 96), new THREE.MeshStandardMaterial({ color: '#141a26', roughness: .55, metalness: .4 }));
  plaza.rotation.x = -Math.PI / 2; plaza.scale.set(SX, 1, 1); plaza.position.y = .05; group.add(plaza);
  // 外环：出块时闪一下（每个块一次，0.54 秒）
  const ringMats = [];
  for (const [rad, col] of [[96, C.teal], [99, C.orange]]) {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.1), side: THREE.DoubleSide }); m.userData.base = new THREE.Color(col); ringMats.push(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(rad, rad + .3, 160), m);
    ring.rotation.x = -Math.PI / 2; ring.scale.set(SX, 1, 1); ring.position.y = .12; ring.userData.dynamic = true; group.add(ring);
  }
  // 草皮：自发光降到约 0.6，白线不自发光，靠场灯照亮
  const [pt, pe, gg, s0, X0, Z0] = pitchTex(); pitchLines(gg, s0, X0, Z0); pt.needsUpdate = true;
  const pitchMat = new THREE.MeshStandardMaterial({ map: pt, emissiveMap: pe, emissive: '#ffffff', emissiveIntensity: .6, roughness: .85 });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(112, 76), pitchMat);
  pitch.rotation.x = -Math.PI / 2; pitch.position.y = .3; group.add(pitch);
  const apron = new THREE.Mesh(new THREE.CircleGeometry(51, 96), new THREE.MeshStandardMaterial({ color: '#0f2a14', roughness: .95, emissive: '#0b2a12', emissiveIntensity: .6 }));
  apron.rotation.x = -Math.PI / 2; apron.scale.set(SX, 1, 1); apron.position.y = .2; group.add(apron);
  // 阶梯看台（车削后拉成椭圆）
  const prof = [new THREE.Vector2(50, 0), new THREE.Vector2(50, 1.4)];
  for (let i = 0; i < 9; i++) { const rr = 50 + i * 2.8, y = 1.4 + i * 2.1; prof.push(new THREE.Vector2(rr + 2.8, y), new THREE.Vector2(rr + 2.8, y + 2.1)); }
  prof.push(new THREE.Vector2(77.5, 22), new THREE.Vector2(80, 22), new THREE.Vector2(80, 0));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), new THREE.MeshStandardMaterial({ color: '#1c2333', roughness: .8, metalness: .1, side: THREE.DoubleSide }));
  bowl.scale.set(SX, 1, 1); group.add(bowl);
  // 外立面：青橙灯条
  const fac = new THREE.Mesh(new THREE.CylinderGeometry(80.3, 80.3, 21, 96, 1, true), new THREE.MeshStandardMaterial({ map: facadeStripeTex(), emissiveMap: facadeStripeTex(), emissive: '#ffffff', emissiveIntensity: 1.25, roughness: .5 }));
  fac.scale.set(SX, 1, 1); fac.position.y = 10.5; group.add(fac);
  // 顶棚（中间开口）+ 内沿 LED 环屏
  const roofP = [new THREE.Vector2(60, 27), new THREE.Vector2(83, 30.5), new THREE.Vector2(83, 31.6), new THREE.Vector2(60, 28.2)];
  const roof = new THREE.Mesh(new THREE.LatheGeometry(roofP, 96), new THREE.MeshStandardMaterial({ color: '#1a2233', roughness: .3, metalness: .55, emissive: '#22304a', emissiveIntensity: .35, side: THREE.DoubleSide }));
  roof.scale.set(SX, 1, 1); group.add(roof);
  // 顶棚内沿灯带：一圈低强度暖白，让体育场读起来像"发光的碗"
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(60.2, 60.2, .9, 160, 1, true), new THREE.MeshStandardMaterial({ color: '#2a3550', emissive: '#e6eeff', emissiveIntensity: .2 * 3.2, side: THREE.DoubleSide, roughness: .4 }));
  lip.scale.set(SX, 1, 1); lip.position.y = 27.9; group.add(lip);
  const under = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(60.4, 26.9), new THREE.Vector2(83, 30.3)], 160), new THREE.MeshBasicMaterial({ color: new THREE.Color('#9fb4e0').multiplyScalar(.16), side: THREE.DoubleSide }));
  under.scale.set(SX, 1, 1); group.add(under); // 顶棚底面：被场内灯光照亮的一层淡蓝
  // 顶棚上表面内沿：一圈贴着顶棚坡面的柔光带（鸟瞰时看得到），整只碗从里往外亮
  const rimTop = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(60.3, 28.32), new THREE.Vector2(61.2, 28.45), new THREE.Vector2(66, 29.15)], 160), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vr; void main(){ vr = length(position.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    uniforms: { gain: { value: 1 } },
    fragmentShader: 'uniform float gain; varying float vr; void main(){ float a = smoothstep(66., 61., vr) * smoothstep(60.2, 61., vr); gl_FragColor = vec4(vec3(.62, .72, .9) * (.18 + .55 * smoothstep(62.5, 60.8, vr)) * a * gain, 1.); }' }));
  rimTop.scale.set(SX, 1, 1); rimTop.userData.dynamic = true; group.add(rimTop);
  const led = ledTex();
  const ledRing = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 3.4, 128, 1, true), new THREE.MeshBasicMaterial({ map: led, color: new THREE.Color(1, 1, 1).multiplyScalar(1.35), side: THREE.DoubleSide }));
  ledRing.material.side = THREE.FrontSide;
  ledRing.scale.set(SX, 1, 1); ledRing.position.y = 25.6; ledRing.userData.dynamic = true; dyn.add(ledRing);
  // 内侧面：贴图水平翻转，从看台内部看文字也是正的
  const ledIn = led.clone(); ledIn.repeat.x = -1; ledIn.wrapS = THREE.RepeatWrapping; led.wrapS = THREE.RepeatWrapping;
  const ledInner = new THREE.Mesh(ledRing.geometry, new THREE.MeshBasicMaterial({ map: ledIn, color: ledRing.material.color.clone(), side: THREE.BackSide }));
  ledInner.scale.copy(ledRing.scale); ledInner.position.copy(ledRing.position); ledInner.userData.dynamic = true; dyn.add(ledInner);
  const rimLight = new THREE.Mesh(new THREE.TorusGeometry(83, .22, 6, 200), neon('#dfe8ff', 1.8).clone()); rimLight.rotation.x = Math.PI / 2; rimLight.scale.set(SX, 1, 1); rimLight.position.y = 31; group.add(rimLight);
  // 比分大屏（北端，面向城市中心镜头）
  const sb = signTex([{ text: '青 TEAL   2 : 1   ORANGE 橙', font: '800 92px -apple-system,"PingFang SC",sans-serif', y: 100, color: '#f2f5fb' }, { text: "63'  ·  ARC MAINNET  ·  LIVE USDC", font: '600 46px ui-monospace,Menlo,monospace', y: 196, color: '#7fe3ff' }], { w: 1400, h: 280, border: '#7fe3ff' });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(42, 8.4), new THREE.MeshBasicMaterial({ map: sb, color: new THREE.Color(1, 1, 1).multiplyScalar(1.25) }));
  board.position.set(0, 36.5, -64); board.rotation.x = -0.25; group.add(board);
  const bt = (x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 8.4), neon(x < 0 ? C.teal : C.orange, 2.4)); m.position.set(x, 36.5, -63.95); m.rotation.x = -0.25; return m; };
  group.add(bt(-22.2), bt(22.2));
  // 四座灯塔
  for (const a of [0.62, Math.PI - 0.62, Math.PI + 0.62, -0.62]) {
    const x = Math.cos(a) * 88 * SX, z = Math.sin(a) * 88;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.7, 1.3, 52, 8), new THREE.MeshStandardMaterial({ color: '#2a3142', metalness: .6, roughness: .4 }));
    mast.position.set(x, 26, z); group.add(mast);
    const head = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 1.2), neon('#f4f7ff', 2));
    head.position.set(x, 53, z); head.lookAt(0, 0, 0); group.add(head);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#dfe8ff').multiplyScalar(1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.set(9, 9, 1); halo.material.color.multiplyScalar(.7); halo.position.set(x, 53, z); dyn.add(halo);
  }
  // 看台闪光：每个点代表一笔转账；一角是"外援看台"（EURC，蓝金）
  {
    const N = 3000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const tier = Math.floor(r() * 9), rr = 51.4 + tier * 2.8, y = 1.6 + tier * 2.1 + .5, a = r() * Math.PI * 2;
      pos.set([Math.cos(a) * rr * SX, y, Math.sin(a) * rr], i * 3);
      const euro = a > 0.35 && a < 0.95; // 外援看台
      const p = r();
      if (euro) c.set(p < .55 ? C.euro : C.gold).multiplyScalar(1.25);
      else if (p < .07) c.set(C.teal).multiplyScalar(1.1); else if (p < .14) c.set(C.orange).multiplyScalar(1.1);
      else c.set('#9fb2ff').multiplyScalar(.18 + r() * .25);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    dyn.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.5, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  }
  // 球员：真实比赛的关节球员（项目 src/render/players.js），与进场终帧是同一套模块
  const team = new THREE.Group(); team.position.y = .3; team.userData.dynamic = true; dyn.add(team); cityPlayers(team);
  dyn.add(lightPool('#cfe0ff', 150, .32));
  // 体育场上空的光穹：让它成为全城最亮的地标
  const dome = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#8fd8ff').multiplyScalar(.14), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  dome.scale.set(330, 230, 1); dome.position.set(0, 26, 0); dyn.add(dome);
  // 大额事件：全息事件环（国际交换成交时，蓝金两圈细环自体育场上空扩散），取代粒子烟花
  // 单圈，约 1.8 秒淡出（v3：不再两圈叠加）
  const ringM = [C.gold].map((col) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const rings = ringM.map((m) => { const o = new THREE.Mesh(new THREE.TorusGeometry(1, .004, 4, 256), m); o.rotation.x = Math.PI / 2; o.position.y = 58; dyn.add(o); return o; });
  function update(t, opts = {}) {
    led.offset.x = (t * 0.02) % 1; ledIn.offset.x = -led.offset.x;
    const ph = opts.eventPhase ?? ((t * .25) % 1);
    rings.forEach((o, k) => { const u = Math.min(1, ph + k * .12), R = 95 + u * 120; o.scale.set(R * SX * .8, R, 100); ringM[k].opacity = (1 - u) * .55; });
    pitchMat.emissiveIntensity = opts.pitch ?? .6;
    // 出块：外环亮一下再回落（每个块一次）
    const beat = Math.exp(-((t % BLOCK_TIME) / BLOCK_TIME) * 5);
    for (const m of ringMats) m.color.copy(m.userData.base).multiplyScalar(.9 + beat * 1.1);
    ledRing.material.color.setScalar(1.35 * (opts.led ?? 1)); ledInner.material.color.setScalar(1.35 * (opts.led ?? 1));
  }
  // 碗口开口遮罩：LED 环下沿高度的白色椭圆盘，只在进场过渡时由 DualPass 渲染（不加入城市场景）
  const maskDisk = new THREE.Mesh(new THREE.CircleGeometry(59.8, 160), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  maskDisk.rotation.x = -Math.PI / 2; maskDisk.scale.set(SX, 1, 1); maskDisk.position.y = 23.85;
  // 顶棚白边亮度（进场时压低，避免推近后被泛光放大成一圈白边）
  const lipMat = lip.material, rimMat = rimLight.material, rimBase = rimMat.color.clone();
  function glow(k) { lipMat.emissiveIntensity = .64 * k; rimTop.material.uniforms.gain.value = k; rimMat.color.copy(rimBase).multiplyScalar(k); }
  return { id: 'stadium', group, anchor: new THREE.Vector3(0, 40, -80), hub: new THREE.Vector3(0, 34, 0), update, maskDisk, glow };
}
