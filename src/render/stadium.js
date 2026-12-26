// 球场与看台：草皮、球门（贴图网，可鼓起）、灯塔与光晕、分层看台与顶棚、实例化人群（着色器起伏）、LED 环屏、夜空
import { t } from '../i18n.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pitchColor, grassNormal, grassDetail, suiteWindows, netTexture, canvas, rng } from './textures.js';
import { TEAM } from '../config.js';

export function createStadium(scene) {
  const build = buildStadiumInSteps(scene);
  let step;
  do { step = build.next(); } while (!step.done);
  return step.value;
}

// 相同的生成顺序用于直达链接和地图空闲预热。
export function* buildStadiumInSteps(scene) {
  const r = rng(42);
  scene.fog = new THREE.FogExp2('#0b1224', 0.0026);
  scene.background = new THREE.Color('#050913');

  // ---------- 灯光 ----------
  scene.add(new THREE.HemisphereLight('#9fb2ff', '#0e180d', 0.32));
  const key = new THREE.DirectionalLight('#f4f6ff', 2.1);
  key.position.set(-40, 90, 55); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -62, right: 62, top: 42, bottom: -42, near: 10, far: 240 });
  scene.add(key);
  const fill = new THREE.DirectionalLight('#c9d4ff', 0.45); fill.position.set(50, 70, -50); scene.add(fill);

  // ---------- 夜空 + 星星 ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#02040b') }, bottom: { value: new THREE.Color('#1b2546') } },
    vertexShader: 'varying vec3 vp; void main(){ vp=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vp; void main(){ float h=clamp(vp.y*1.6+0.08,0.,1.); gl_FragColor=vec4(mix(bottom,top,pow(h,0.55)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  scene.add(sky);
  {
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, ph = Math.acos(0.15 + r() * 0.85); pos.set([Math.sin(ph) * Math.cos(th) * 1500, Math.cos(ph) * 1500, Math.sin(ph) * Math.sin(th) * 1500], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#cfd8ff', size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })));
  }

  // ---------- 草皮 ----------
  const pitchMap = yield* pitchColor();
  yield;
  const pitchMat = new THREE.MeshStandardMaterial({ map: pitchMap, normalMap: grassNormal(), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.92, metalness: 0 });
  const pitchU = { uDetail: { value: 1 }, uGrass: { value: grassDetail() } };
  pitchMat.userData.detailTexture = pitchU.uGrass.value;
  pitchMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, pitchU);
    sh.vertexShader = 'varying vec3 vPitchWorld;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPitchWorld=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vPitchWorld; uniform float uDetail; uniform sampler2D uGrass;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float stripe=mod(floor((vPitchWorld.x+52.5)/5.25),2.)*2.-1.;
      vec2 viewXZ=cameraPosition.xz-vPitchWorld.xz; float sheen=stripe*dot(viewXZ/max(length(viewXZ),.001),vec2(0.,1.));
      float insidePitch=step(abs(vPitchWorld.x),52.5)*step(abs(vPitchWorld.z),34.);
      diffuseColor.rgb*=1.+insidePitch*(.10*sheen+.05*stripe);
      float detailFade=1.-smoothstep(20.,60.,distance(cameraPosition,vPitchWorld));
      diffuseColor.rgb*=mix(vec3(1.),texture2D(uGrass,vPitchWorld.xz/1.6).rgb*1.22,uDetail*detailFade*.45);`);
  };
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), pitchMat);
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: '#10240f', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.04; apron.receiveShadow = true; scene.add(apron);

  // ---------- 球门 ----------
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.1, emissive: '#ffffff', emissiveIntensity: 0.08 });
  const netTex = netTexture();
  const nets = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.x = s * 52.5; scene.add(g);
    const post = new THREE.CylinderGeometry(0.07, 0.07, 2.44, 12);
    for (const z of [-3.66, 3.66]) { const p = new THREE.Mesh(post, white); p.position.set(0, 1.22, z); p.castShadow = true; g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7.46, 12), white); bar.rotation.x = Math.PI / 2; bar.position.y = 2.44; bar.castShadow = true; g.add(bar);
    const mk = (w, h, rep) => { const t = netTex.clone(); t.needsUpdate = true; t.repeat.set(...rep); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05 }); };
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44, 8, 4), mk(7.32, 2.44, [10, 3.4])); back.rotation.y = Math.PI / 2; back.position.set(s * 2.2, 1.22, 0); g.add(back);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 7.32), mk(2.2, 7.32, [3, 10])); top.rotation.x = Math.PI / 2; top.position.set(s * 1.1, 2.44, 0); g.add(top);
    for (const z of [-3.66, 3.66]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.44), mk(2.2, 2.44, [3, 3.4])); side.position.set(s * 1.1, 1.22, z); g.add(side); }
    nets.push({ side: s, back, base: back.position.x, t: 0 });
  }

  yield;
  // ---------- 看台 + 顶棚 + 人群 ----------
  const seats = []; // 每个观众座位的世界坐标（看台闪光也用它）
  const standMat = new THREE.MeshStandardMaterial({ color: '#1a1f2c', roughness: 0.85, metalness: 0.05 });
  const stepEdgeMat = new THREE.MeshStandardMaterial({ color: '#2b3245', roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#0d111b', roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide });
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#dfe8ff').multiplyScalar(2.2) });
  const ROWS = 10, ROW_D = 1.6, ROW_H = 0.9;
  // 看台几何体全部合并：每种材质一次绘制
  const standGeos = [], edgeGeos = [], roofGeos = [], stripGeos = [], seatGeos = [], windowGeos = [];
  const box = (w, h, d, x, y, z, grp) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().multiplyMatrices(grp.matrixWorld, new THREE.Matrix4().makeTranslation(x, y, z)));
  function stand(len, cx, cz, ry, roofed = true) {
    const grp = new THREE.Object3D(); grp.position.set(cx, 0, cz); grp.rotation.y = ry; grp.updateMatrixWorld(true);
    edgeGeos.push(box(len, 1.4, 0.4, 0, 0.7, 0, grp)); // 前方挡墙
    for (let i = 0; i < ROWS; i++) {
      const h = ROW_H * (i + 1) + 1.2;
      standGeos.push(box(len, h, ROW_D, 0, h / 2, -0.8 - i * ROW_D, grp));
      edgeGeos.push(box(len, 0.06, 0.1, 0, h, -0.05 - i * ROW_D, grp));
      for (let x = -len / 2; x < len / 2; x += 6) {
        const geo = box(Math.min(5.9, len / 2 - x), .42, .14, x + Math.min(6, len / 2 - x) / 2, h + .4, -1.3 - i * ROW_D, grp);
        const color = new THREE.Color(Math.abs(cx) > 60 ? (Math.abs(x) < 3 ? '#e8edf5' : TEAM[x < 0 ? 0 : 1].color) : (Math.floor((x + len / 2) / 6) % 3 === 0 ? '#7f91ab' : '#182944'));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => color.toArray()).flat(), 3)); seatGeos.push(geo);
      }
      for (let x = -len / 2 + 0.6; x < len / 2 - 0.6; x += 0.85) {
        if (r() < 0.12) continue; // 少量空座
        seats.push(grp.localToWorld(new THREE.Vector3(x + (r() - 0.5) * 0.2, h, -0.8 - i * ROW_D)));
      }
    }
    // 后墙 + 顶棚 + 顶棚下灯带
    const backH = ROW_H * ROWS + 9, depth = ROWS * ROW_D + 1;
    standGeos.push(box(len, backH, 0.6, 0, backH / 2, -depth - 0.3, grp));
    if (!roofed) return; // 近侧（转播机位所在）看台不建顶棚和灯带，否则离镜头太近会被泛光放大成白屏
    const roof = new THREE.PlaneGeometry(len + 4, depth + 6);
    roof.applyMatrix4(new THREE.Matrix4().multiplyMatrices(grp.matrixWorld, new THREE.Matrix4().compose(new THREE.Vector3(0, backH + 0.2, -depth / 2 + 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.12, 0, 0)), new THREE.Vector3(1, 1, 1))));
    roofGeos.push(roof);
    for (let x = -len / 2; x <= len / 2; x += 10) roofGeos.push(box(.16, .3, depth + 4, x, backH - .35, -depth / 2 + 2, grp));
    const win = new THREE.PlaneGeometry(len, 1.8); const uv = win.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 40);
    win.applyMatrix4(new THREE.Matrix4().multiplyMatrices(grp.matrixWorld, new THREE.Matrix4().makeTranslation(0, ROW_H * ROWS + 3, -depth + .05))); windowGeos.push(win);
    stripGeos.push(box(len, 0.15, 0.3, 0, backH - 0.6, 4.3, grp));
  }
  for (const [len, x, z, ry, roofed] of [[150, 0, -45, 0, true], [150, 0, 45, Math.PI, false], [96, -66, 0, Math.PI / 2, true], [96, 66, 0, -Math.PI / 2, true]]) { stand(len, x, z, ry, roofed); yield; }
  const [structure, edges] = [[standGeos, standMat, true], [edgeGeos, stepEdgeMat, true], [roofGeos, roofMat, false], [stripGeos, stripMat, false]].map(([geos, mat, recv]) => {
    const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = recv; scene.add(m); return m;
  });
  const chairs = new THREE.Mesh(mergeGeometries(seatGeos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 })); scene.add(chairs);
  const suites = suiteWindows(), windows = new THREE.Mesh(mergeGeometries(windowGeos), new THREE.MeshStandardMaterial({ map: suites, emissiveMap: suites, emissive: '#ffffff', emissiveIntensity: .5, roughness: .6 })); scene.add(windows);
  yield;
  // 身体底部从零起，座位仍保持台阶顶面坐标。
  const bodyGeo = new THREE.CapsuleGeometry(.2, .42, 1, 5).translate(0, .41, 0), headGeo = new THREE.IcosahedronGeometry(.13, 0).translate(0, .94, 0);
  bodyGeo.setAttribute('aHead', new THREE.Float32BufferAttribute(new Float32Array(bodyGeo.attributes.position.count), 1));
  headGeo.setAttribute('aHead', new THREE.Float32BufferAttribute(new Float32Array(headGeo.attributes.position.count).fill(1), 1));
  const crowdGeo = mergeGeometries([bodyGeo.toNonIndexed(), headGeo]);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const crowdU = { uTime: { value: 0 }, uExcite: { value: 0 }, uTeam: { value: -1 } };
  crowdMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, crowdU);
    sh.vertexShader = 'uniform float uTime; uniform float uExcite; attribute float aHead; varying float vHead; varying float vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
       float ph = fract(sin(dot(ip, vec2(12.99, 78.23))) * 43758.5);
       vHead=aHead; vSkin=floor(ph*6.);
       float bob = max(0., sin(uTime * (2. + ph * 2.) + ph * 6.28));
       transformed.y += bob * (0.04 + uExcite * 0.55);`);
    sh.fragmentShader = 'varying float vHead; varying float vSkin;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 skin=vSkin<1.?vec3(.78,.48,.29):vSkin<2.?vec3(.48,.25,.13):vSkin<3.?vec3(.25,.12,.06):vSkin<4.?vec3(.88,.64,.44):vSkin<5.?vec3(.64,.37,.21):vec3(.95,.73,.54);
      diffuseColor.rgb=mix(diffuseColor.rgb,skin,vHead);`);
  };
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, Math.min(seats.length, 6000));
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const palette = [TEAM[0].color, TEAM[1].color, '#e8ebf2', '#3a4256', '#565f78', '#2a3040', '#d7dbe1', '#182645', '#d9bd37', '#ae493d', TEAM[0].color, TEAM[1].color];
  for (let i = 0; i < crowd.count; i++) {
    const p = seats[i]; m4.makeTranslation(p.x, p.y, p.z); crowd.setMatrixAt(i, m4);
    col.set(palette[(r() * palette.length) | 0]).multiplyScalar(0.55 + r() * 0.35); crowd.setColorAt(i, col);
  }
  crowd.instanceMatrix.needsUpdate = true; crowd.instanceColor.needsUpdate = true; crowd.frustumCulled = false;
  scene.add(crowd);

  yield;
  // 场边设施都按材质合并，避免逐个物件增加绘制。
  const poleGeos = [], flagGeos = [], benchGeos = [], coverGeos = [], cameraGeos = [];
  for (const x of [-52.5, 52.5]) for (const z of [-34, 34]) {
    poleGeos.push(new THREE.CylinderGeometry(.035, .035, 1.5, 6).translate(x, .75, z));
    const flag = new THREE.PlaneGeometry(.65, .42, 8, 2).translate(.325, 0, 0);
    flag.setAttribute('aFly', new THREE.Float32BufferAttribute(Array.from({ length: flag.attributes.position.count }, (_, i) => flag.attributes.position.getX(i)), 1));
    flag.translate(x, 1.25, z); flagGeos.push(flag);
  }
  scene.add(new THREE.Mesh(mergeGeometries(poleGeos), new THREE.MeshStandardMaterial({ color: '#eceef0' })));
  const flagU = { uTime: { value: 0 }, uWave: { value: 1 } }, flagMat = new THREE.MeshStandardMaterial({ color: '#f2d74e', side: THREE.DoubleSide, roughness: .75 });
  flagMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, flagU); sh.vertexShader = 'uniform float uTime, uWave; attribute float aFly;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=sin(uTime*4.+position.x*2.+aFly*8.)*aFly*.2*uWave;'); };
  scene.add(new THREE.Mesh(mergeGeometries(flagGeos), flagMat));
  // 替补的髋部下压并向前伸膝，保持头身比例，做出坐姿轮廓。
  const seatedGeo = crowdGeo.clone(), seatedPos = seatedGeo.attributes.position;
  for (let i = 0; i < seatedPos.count; i++) { const y = seatedPos.getY(i); seatedPos.setY(i, y > .42 ? y - .20 : y * .52); if (y < .42) seatedPos.setZ(i, seatedPos.getZ(i) + .24 * (1 - y / .42)); }
  seatedGeo.computeVertexNormals();
  const substitutes = new THREE.InstancedMesh(seatedGeo, crowdMat, 12), extras = new THREE.InstancedMesh(crowdGeo, crowdMat, 16);
  for (let i = 0; i < 12; i++) {
    const team = i < 6 ? 0 : 1, x = (team ? 10 : -10) + (i % 6 - 2.5) * .85;
    m4.makeTranslation(x, .45, -40.5); substitutes.setMatrixAt(i, m4); substitutes.setColorAt(i, col.set(TEAM[team].color));
  }
  for (const x of [-10, 10]) {
    benchGeos.push(new THREE.BoxGeometry(6, .18, .8).translate(x, .45, -40.5));
    coverGeos.push(new THREE.CylinderGeometry(1.4, 1.4, 6.6, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, 1.3, -40.5));
  }
  for (let i = 0; i < 16; i++) {
    const x = i < 8 ? -55 : 55, z = (i % 8 < 4 ? -14 : 5) + (i % 4) * 3;
    m4.makeScale(1, .64, 1); m4.setPosition(x, 0, z); extras.setMatrixAt(i, m4); extras.setColorAt(i, col.set('#202838'));
    cameraGeos.push(new THREE.BoxGeometry(.3, .24, .24).translate(x - Math.sign(x) * .32, .64, z));
  }
  scene.add(extras, substitutes);
  scene.add(new THREE.Mesh(mergeGeometries(benchGeos), new THREE.MeshStandardMaterial({ color: '#152131', roughness: .7 })));
  const cover = new THREE.MeshPhysicalMaterial({ color: '#c4dbea', transparent: true, opacity: .35, transmission: 0, roughness: .25, side: THREE.DoubleSide, depthWrite: false });
  scene.add(new THREE.Mesh(mergeGeometries(coverGeos), cover));
  const cameras = new THREE.Mesh(mergeGeometries(cameraGeos), new THREE.MeshStandardMaterial({ color: '#090c13' })); scene.add(cameras);

  yield;
  // ---------- 灯塔 + 光锥 ----------
  const poleMat = new THREE.MeshStandardMaterial({ color: '#3b4152', roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(6) });
  // 灯头光晕：径向渐变精灵（加法混合）。早先的假体积光锥在半精度渲染目标 + 泛光下会被放大成大片光束，已弃用
  const haloTex = (() => { const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(220,232,255,.55)'); gr.addColorStop(0.5, 'rgba(160,190,255,.12)'); gr.addColorStop(1, 'rgba(160,190,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const haloMat = new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color('#ffffff').multiplyScalar(0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const halos = [];
  for (const [x, z] of [[-70, -52], [70, -52], [-70, 52], [70, 52]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 46, 10), poleMat); pole.position.set(x, 23, z); pole.castShadow = true; scene.add(pole);
    const head = new THREE.Group(); head.position.set(x, 47, z); head.lookAt(0, 0, 0); scene.add(head);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 0.6), poleMat); head.add(frame);
    const lamps = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) lamps.push(new THREE.PlaneGeometry(2, 1.8).translate(-3.6 + i * 2.4, -1.1 + j * 2.2, 0.32));
    head.add(new THREE.Mesh(mergeGeometries(lamps), lampMat));
    const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(26); halo.position.set(x * 0.985, 47, z * 0.985); scene.add(halo); halos.push(halo);
  }

  // ---------- LED 环屏 ----------
  const led = createLed();
  const ledMat = new THREE.MeshBasicMaterial({ map: led.texture, toneMapped: false });
  const ledDefs = [[110, 0, -37, 0], [110, 0, 37, Math.PI], [64, -58, 0, Math.PI / 2], [64, 58, 0, -Math.PI / 2]];
  for (const [len, x, z, ry] of ledDefs) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(len, 1.3, 0.25), new THREE.MeshStandardMaterial({ color: '#0b0e15', roughness: 0.5 })); frame.position.y = 0.65; g.add(frame);
    const geo = new THREE.PlaneGeometry(len, 1.15); const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 30)); // 每 30 米重复一次内容
    const face = new THREE.Mesh(geo, ledMat); face.position.set(0, 0.65, 0.13); g.add(face);
  }

  // ---------- 每帧 ----------
  let excite = 0;
  function update(dt, t) {
    flagU.uTime.value = t; crowdU.uTime.value = t; excite = Math.max(0, excite - dt * 0.35); crowdU.uExcite.value = excite;
    led.update(dt, t);
    ledMat.color.setScalar(led.flashing ? (Math.sin(t * 22) > 0 ? 1.6 : 0.75) : 1.15); // 进球时整圈闪烁
    for (const n of nets) { // 球网鼓起后阻尼回弹
      if (n.t > 0) { n.t = Math.max(0, n.t - dt); n.back.position.x = n.base + n.side * Math.sin((1.6 - n.t) * 14) * n.t * 0.5; n.back.scale.y = 1 + n.t * 0.05; }
    }
  }
  return {
    seats, led, update, sky, halos, crowd,
    // 写实层接管或隐藏的部件
    parts: { surfaces: [pitch, apron, windows], hide: [structure, edges, chairs, extras, substitutes, cameras], key, fill, cover, goalPaint: white, excite: () => excite },
    winterLight(on) {
      key.color.set(on ? '#ffe5bf' : '#f4f6ff');
      fill.color.set(on ? '#e3d7cc' : '#c9d4ff');
    },
    setQuality(level) { pitchU.uDetail.value = level === 'low' ? 0 : 1; flagU.uWave.value = level === 'low' ? 0 : 1; },
    get stats() { return { crowd: crowd.count, extras: extras.count + substitutes.count, grassDetail: pitchU.uDetail.value > 0, flagWaving: flagU.uWave.value > 0 }; },
    cheer(level = 1) { excite = Math.min(1.2, Math.max(excite, level)); },
    bulgeNet(side) { const n = nets.find((k) => k.side === side); if (n) n.t = 1.6; },
  };
}

// LED 内容：一条横向滚动的 canvas 贴图；新动作只重画一次，滚动靠 offset
function createLed() {
  const W = 2048, H = 64, [c, g] = canvas(W, H);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 4;
  let items = [], goal = null, goalT = 0;
  function draw() {
    if (goal) {
      g.fillStyle = goal.color; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.font = '900 44px -apple-system,"PingFang SC",sans-serif'; g.textBaseline = 'middle';
      for (let x = 20; x < W; x += 520) g.fillText(t('ledGoal', { team: goal.name, score: goal.score }), x, H / 2 + 1);
    } else {
      g.fillStyle = '#06080d'; g.fillRect(0, 0, W, H);
      // LED 像素点阵质感
      g.fillStyle = 'rgba(255,255,255,.035)'; for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 1, H);
      g.textBaseline = 'middle'; let x = 16;
      const list = items.length ? items : [{ t: t('ledIdle'), c: '#9fb4ff' }];
      while (x < W) for (const it of list) {
        g.font = '700 36px -apple-system,"PingFang SC",sans-serif'; g.fillStyle = it.c; g.fillText(it.t, x, H / 2 + 1);
        x += g.measureText(it.t).width + 40; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText('◆', x - 28, H / 2); if (x >= W) break;
      }
    }
    texture.needsUpdate = true;
  }
  draw();
  return {
    texture,
    clearWinter() { items = items.filter(item => !item.winter); draw(); },
    push(text, color, winter = false) { items.unshift({ t: text, c: color, winter }); items = items.slice(0, 6); if (!goal) draw(); },
    goal(name, color, score) { goal = { name, color, score }; goalT = 3.2; draw(); },
    update(dt, t) {
      texture.offset.x = (t * 0.045) % 1;
      if (goal) { goalT -= dt; if (goalT <= 0) { goal = null; draw(); } }
    },
    redraw: draw, // 切换语言后重画空闲文字
    get flashing() { return !!goal; },
  };
}
