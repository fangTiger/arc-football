// 港湾里的船：几艘亮灯的船只做点缀，不做新主体。
// 真实尺度：集装箱船约 300 m 靠在岸桥下，邮轮约 250 m 靠在 CBD 西侧邮轮码头，三艘渡轮与两艘红帆船在海峡里，1 艘锚泊船只亮锚灯。
// 靠泊船共用网格。航行船单独合批，舷灯、航迹与倒影随船体同步。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, canvas, tex, hullGeometry, prism } from './kit.js';
import { lightPoints } from './atmos.js';
import { coastZ, PORT } from './world.js';

// 船的布置：x/z 为船中心，rot 为船首朝向（0 = 朝 +x）。船体局部坐标：+x 船首，+z 右舷（绿灯），−z 左舷（红灯）
// 邮轮码头：大桥东侧、港区西侧的一段岸线（x −5…245），船身顺着岸线方向
const terminal = (() => { const x0 = -5, x1 = 245, a = Math.atan2(-(coastZ(x1) - coastZ(x0)), x1 - x0);
  return { x: (x0 + x1) / 2, z: (coastZ(x0) + coastZ(x1)) / 2 - 34, rot: a }; })();
const SHIPS = [
  { kind: 'box', len: 300, beam: 42, x: 845, z: PORT.z0 - 25, rot: 0 },                      // 集装箱船：靠在港区三台岸桥下
  { kind: 'cruise', len: 250, beam: 34, ...terminal },                                       // 邮轮：大桥东侧的邮轮码头
  { kind: 'ferry', len: 52, beam: 12.5, x: 240, z: -1430, rot: .08, wake: .90, route: [185, 85, .045, -.28] },
  { kind: 'ferry', len: 46, beam: 11.5, x: 540, z: -1630, rot: -.38, wake: .65, route: [177, 104, .041, -.46] },
  { kind: 'ferry', len: 49, beam: 12, x: -1670, z: -1530, rot: 2.82, wake: .65, route: [285, 106, .028, .30] },
  { kind: 'junk', len: 31, beam: 8, x: -20, z: -1190, rot: .03, wake: .34, route: [112, 54, .042, -.12] },
  { kind: 'junk', len: 34, beam: 9, x: -1080, z: -1770, rot: 2.93, wake: .30, route: [157, 70, .036, .25] },
  { kind: 'anchor', len: 190, beam: 30, x: 600, z: -1650, rot: -.5 },                        // 锚泊散货船：只亮首尾锚灯
];

function sailPose(ship, time) {
  const [along, across, rate, drift] = ship.route;
  // 在椭圆长边横渡，靠近转向区时缓慢掉头。
  const phase = time * rate + drift;
  const u = along * Math.sin(phase), v = across * (1 - Math.cos(phase));
  const ca = Math.cos(ship.rot), sa = Math.sin(ship.rot);
  const du = along * Math.cos(phase), dv = across * Math.sin(phase);
  return { x: ship.x + u * ca + v * sa, z: ship.z - u * sa + v * ca,
    rot: ship.rot - Math.atan2(dv, du) };
}

let winT;
/** 舷窗贴图：上半是密排的客舱窗（约 65% 亮），下半是稀疏的驾驶楼窗（约 30% 亮）；每格亮度随机 */
function windowTex() {
  if (winT) return winT;
  const [c, g] = canvas(512, 16), r = rng(77); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 16);
  for (let half = 0; half < 2; half++) for (let i = 0; i < 64; i++) {
    if (r() > (half ? .3 : .65)) continue;
    const v = Math.round(110 + r() * 145); g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(i * 8 + 1, half * 8 + 1, 5 + (r() < .3 ? 2 : 0), 6);
  }
  winT = tex(c, false); winT.wrapS = THREE.RepeatWrapping; return winT;
}
let wakeT;
/** 航迹贴图：v=0 在船尾，向后变宽、变淡；中间一条翻白的泡沫带 + 两侧极淡的开尔文波臂 */
function wakeTex() {
  if (wakeT) return wakeT;
  const [c, g] = canvas(64, 256), r = rng(9); const img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const v = y / 255, u = (x - 31.5) / 32, fade = Math.pow(1 - v, 2.2);
    const core = Math.exp(-((u / (.12 + .25 * v)) ** 2)) * (.6 + .4 * Math.sin(y * .9 + x * .3) ** 2);
    const arm = Math.exp(-(((Math.abs(u) - (.25 + .7 * v)) / .06) ** 2)) * .05 * (1 - v);
    const a = Math.min(1, (core + arm) * fade * (.7 + .3 * r())) * 255, i = (y * 64 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = a; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return (wakeT = tex(c, false));
}

/**
 * 建船：返回统计和每帧更新函数，灯点追加到 L（每灯 7 个数），倒影追加到 refl（free=true：镜头在陆上也显示）
 */
export function buildShips(scene, L, refl, quality) {
  const r = rng(303), docked = { hulls: [], wins: [], wakes: [] }, movers = [], m4 = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color();
  const tint = (geo, hex, k = 1) => { col.set(hex).multiplyScalar(k); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const strip = (geo) => { geo.deleteAttribute('normal'); return geo; };
  const ships = quality === 'low' ? SHIPS.filter(ship => !ship.route) : SHIPS;
  const cargoMasts = [];
  for (const S of ships) {
    const { len, beam } = S, hw = beam / 2;
    const moving = Boolean(S.route);
    const batch = moving ? { hulls: [], wins: [], wakes: [], lights: [], refs: [] } : docked;
    const { hulls, wins, wakes } = batch;
    if (moving) movers.push({ ...batch, ship: S });
    if (moving) m4.identity();
    else m4.makeRotationY(S.rot).setPosition(S.x, 0, S.z);
    const P = (x, y, z) => v.set(x, y, z).applyMatrix4(m4);
    const light = (x, y, z, hex, k, size) => { P(x, y, z); col.set(hex).multiplyScalar(k); (moving ? batch.lights : L).push(v.x, v.y, v.z, col.r, col.g, col.b, size); };
    const ref = (x, z, hex, k, w, l) => { P(x, 0, z);
      const entry = [v.x, v.z, hex, w, l, k, true];
      refl.push(entry);
      if (moving) batch.refs.push({ entry, x, z }); };
    const add = (geo, hex, k) => hulls.push(tint(geo, hex, k).applyMatrix4(m4));
    const blk = (w, h, d, x, y, z, hex, k = 1) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex, k);
    // 舷窗灯带：两侧各一条朝外的面片；half=0 密排客舱窗，1 稀疏驾驶楼窗
    const band = (x0, x1, y, h, zs, half, hex, k, cell = 1.6, pt = 0, pk = .45, ps = 2.2) => {
      for (const z of zs) {
        const g = new THREE.PlaneGeometry(x1 - x0, h); if (z < 0) g.rotateY(Math.PI); g.translate((x0 + x1) / 2, y, z + Math.sign(z) * .15);
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / (64 * cell) + r(), half ? uv.getY(i) * .5 : .5 + uv.getY(i) * .5);
        wins.push(tint(strip(g), hex, k).applyMatrix4(m4));
        // 远看时窗带会缩成亚像素：沿窗带补一串很暗的窗灯点（每 pt 米一盏、约 60% 亮），亮度压在街灯之下
        if (pt) for (let x = x0 + pt / 2; x < x1; x += pt) if (r() < .6) light(x, y, z + Math.sign(z) * .4, hex, pk * (.6 + .4 * r()), ps);
      }
    };
    // 船体：尖船首 + 方船尾的平面轮廓挤出
    const fb = { box: 12, cruise: 13, ferry: 5, anchor: 9, junk: 3.4 }[S.kind];
    const hull = hullGeometry(len, hw, fb + 2).rotateX(-Math.PI / 2).translate(0, -2, 0);
    add(hull, S.kind === 'cruise' ? '#c9ced6' : '#1a2130', S.kind === 'cruise' ? .09 : .6);
    const red = '#ff3b2e', green = '#3dff7a', white = '#fff4e2';
    if (S.kind === 'junk') {
      // 扇形红帆由折面和帆骨构成。深棕船身与两组帆均并入原有船体批次。
      blk(len * .51, 1.7, beam * .68, -1, fb, 0, '#4a352b', .7);
      for (const [x, h, span] of [[-5, 24, 15], [8, 18, 10]]) {
        blk(.35, h + 2, .36, x, fb, 0, '#5c4138');
        const profile = [[-.9, h], [-span, h * .72]];
        for (let i = 3; i > 0; i--) {
          const t = i / 4, u = 1 - t;
          profile.push([-span * (.76 * u * u + 2 * 1.17 * u * t + t * t),
            h * (.04 * u * u + 2 * .42 * u * t + .72 * t * t)]);
        }
        profile.push([-span * .76, h * .04], [0, 0]);
        const sail = prism(profile, .24).translate(x, fb + 2.5, 0);
        add(sail, '#c0443a', 1.06);
        for (let i = 1; i <= 4; i++) {
          const width = span * (.93 + .09 * Math.sin(i * .8) - .07 * i);
          add(new THREE.BoxGeometry(width, .18, .39).translate(x - width / 2, fb + 3 + h * (.13 + i * .136), .12), '#4d2424');
        }
      }
      light(8, fb + 22.5, 0, white, .76, 2.3);
      light(-12, fb + 2, hw - 1, '#ffd09f', .58, 2.4);
      ref(-8, hw, '#ca7861', .13, 3.5, 40);
    } else if (S.kind === 'box') {
      // 箱垛：每 13 m 一个贝位，横向 14 列，高 4–7 层；颜色压暗（夜里只靠甲板灯照到一点）
      const pal = ['#56606c', '#6b5a4f', '#4c605f', '#6f6b62', '#584d60', '#6a3b33'];
      for (let x = -len / 2 + 20; x < len / 2 - 40; x += 13.4) {
        if (Math.abs(x - (-len / 2 + 80)) < 12) continue; // 驾驶楼位置
        for (let c = 0; c < 14; c++) { const t = 4 + Math.floor(r() * 4); blk(12.6, t * 2.6, 2.5, x, fb, -hw + 3 + c * 2.6 + 1.25, pal[Math.floor(r() * pal.length)], .28 + r() * .1); }
      }
      // 驾驶楼：7 层，顶层是驾驶室；几排窗光
      const hx = -len / 2 + 80; blk(14, 24, 30, hx, fb, 0, '#2a3140', .7); blk(10, 3, 40, hx, fb + 24, 0, '#2a3140', .7);
      for (let k = 0; k < 6; k++) band(hx - 7, hx + 7, fb + 2.5 + k * 3.4, 1.3, [15, -15], 1, '#ffd9a8', .5, 1.6, 5, .4, 2);
      band(hx - 5, hx + 5, fb + 25.6, 1.4, [20, -20], 0, '#cfe0ff', .35, .9, 4, .3, 2);
      blk(4, 10, 4, hx - 9, fb + 24, 0, '#1f2532'); // 烟囱
      // 甲板作业灯：沿舷每 ~28 m 一盏暖白，系固桥上几盏；驾驶楼顶两盏泛光
      for (let x = -len / 2 + 18; x < len / 2 - 30; x += 26 + r() * 6) for (const z of [-hw + 1, hw - 1]) if (r() < .7) light(x, fb + 3 + r() * 14, z, '#ffe0b0', .9 + r() * .4, 3.2);
      light(hx, fb + 30, -16, '#fff0d8', 1.4, 5); light(hx, fb + 30, 16, '#fff0d8', 1.4, 5);
      light(hx, fb + 38, 0, white, 1.2, 2.6); light(len / 2 - 8, fb + 14, 0, white, 1, 2.4); // 桅顶白灯（前后两盏）
      cargoMasts.push([P(hx, fb + 38, 0).clone(), P(len / 2 - 8, fb + 14, 0).clone()]);
      light(hx, fb + 27, -20.5, red, 1.1, 2.2); light(hx, fb + 27, 20.5, green, 1.1, 2.2);
      ref(hx, -hw - 4, '#ffd9a8', .22, 10, 110); ref(len * .1, -hw - 4, '#ffe0b0', .14, 8, 80);
    } else if (S.kind === 'cruise') {
      // 邮轮：白色船体 + 8 层上层建筑，层层连续的客舱窗带（亮度压在岸上楼宇之下）
      const sx0 = -len / 2 + 22, sx1 = len / 2 - 40;
      for (let k = 0; k < 8; k++) { const inset = k * .35; blk(sx1 - sx0 - k * 3, 3, beam - 2 - inset * 2, (sx0 + sx1) / 2 - k * 1.5, fb + k * 3, 0, '#c9ced6', .08); }
      blk(18, 10, 10, -len / 2 + 50, fb + 24, 0, '#2a2f3a'); // 烟囱
      for (let k = 0; k < 3; k++) band(-len / 2 + 6, len / 2 - 22, 2 + k * 3.2, 1.1, [hw, -hw], 0, '#ffd2a0', .45, 1.2, 14, .3, 2);
      for (let k = 0; k < 8; k++) band(sx0 + 2, sx1 - k * 3 - 2, fb + 1.5 + k * 3, 1.8, [hw - 1 - k * .35, -(hw - 1 - k * .35)], 0, k % 3 ? '#ffdcb0' : '#e8ecff', .7, 1.6, 6, .5, 2.4);
      blk(len + 30, 3, 14, 0, -1, hw + 9, '#2a2f38'); // 邮轮码头的岸壁
      for (let x = -len / 2; x <= len / 2; x += 30) light(x, 7, hw + 14, '#ffd9a8', .8, 3.5);
      for (let x = sx0; x < sx1; x += 22) light(x, fb + 25, r() < .5 ? -8 : 8, '#ffe6c4', .7, 3); // 顶层甲板灯
      light(len / 2 - 30, fb + 32, 0, white, 1, 2.4); light(-len / 2 + 50, fb + 36, 0, white, .9, 2.2);
      ref(0, -hw - 4, '#ffd2a0', .2, 16, 120); ref(-len * .25, -hw - 4, '#ffdcb0', .16, 12, 90); ref(len * .2, -hw - 4, '#e8ecff', .12, 12, 90);
    } else if (S.kind === 'anchor') {
      // 锚泊：船体几乎看不见，只有首尾两盏白色锚灯 + 驾驶楼一两扇窗
      blk(12, 18, beam - 4, -len / 2 + 14, fb, 0, '#232a36', .6);
      band(-len / 2 + 8, -len / 2 + 20, fb + 13, 1.2, [hw - 2, -(hw - 2)], 1, '#ffd9a8', .18);
      light(len / 2 - 6, fb + 10, 0, white, 1.1, 2.8); light(-len / 2 + 3, fb + 6, 0, white, .9, 2.6);
      cargoMasts.push([P(-len / 2 + 14, fb + 18, 0).clone(), P(len / 2 - 6, fb + 10, 0).clone()]);
      ref(len / 2 - 6, 0, '#fff4e2', .1, 5, 60);
    } else {
      // 双层渡轮：绿白船身与两层暖光客舱。
      add(hullGeometry(len * .98, hw * 1.022, 1.4).rotateX(-Math.PI / 2).translate(0, fb - 1.6, 0), '#426b62', .79);
      blk(5, 3.5, 4.4, -9, fb + 5.6, 0, '#627269', .87);
      const decks = 2, dl = len * .62, dx = -len * .05;
      for (let k = 0; k < decks; k++) { blk(dl - k * len * .12, 2.8, beam - 2 - k, dx - k * len * .04, fb + k * 2.8, 0, '#c2c5b0', .56);
        band(dx - dl / 2 + 1, dx + dl / 2 - 1 - k * len * .12, fb + 1.4 + k * 2.8, 1.1, [hw - 1 - k * .5, -(hw - 1 - k * .5)], 0, '#ffd6a6', .8, 1.1, 3, .9, 2.8); }
      const mh = fb + decks * 2.8 + 4;
      blk(.6, mh - fb, .6, dx + dl * .2, fb, 0, '#2a3140');
      light(dx + dl * .2, mh, 0, white, 1.4, 3.2);                     // 桅顶白灯
      light(dx + dl * .1, fb + decks * 2.8 + .5, -hw + .5, red, 1.5, 3); // 左舷红
      light(dx + dl * .1, fb + decks * 2.8 + .5, hw - .5, green, 1.5, 3); // 右舷绿
      light(-len / 2 + 1, fb + 1.5, 0, white, .8, 1.8);               // 尾灯
      ref(dx, -hw - 2, '#ffd6a6', .16, 6, 70); ref(dx + dl * .1, -hw - 1, red, .12, 3, 50); ref(dx + dl * .1, hw + 1, green, .12, 3, 50);
    }
    if (moving) {
      const wl = len * 2.6, ww = beam * 1.5, g = new THREE.BufferGeometry();
      const q = [[-len / 2 + 2, -hw * .7], [-len / 2 + 2, hw * .7], [-len / 2 - wl, -ww], [-len / 2 - wl, ww]];
      g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(([x, z]) => [x, .5, z]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
      g.setIndex([0, 2, 1, 1, 2, 3]);
      wakes.push(tint(g, '#d6e8ff', .34 * S.wake));
    }
  }
  const hullMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: .2, envMapIntensity: .05 });
  hullMaterial.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .23;');
  };
  const windowMaterial = new THREE.MeshBasicMaterial({ map: windowTex(), vertexColors: true, side: THREE.DoubleSide,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const wakeMaterial = new THREE.MeshBasicMaterial({ map: movers.length ? wakeTex() : null, vertexColors: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  let calls = 0, tris = 0;
  function addMeshes(parent, { hulls, wins, wakes }) {
    const meshes = [];
    const hullsWithNormals = hulls.map(source => {
      const g = source.index ? source.toNonIndexed() : source;
      if (!g.attributes.normal) g.computeVertexNormals();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
      return g;
    });
    for (const [parts, material] of [[hullsWithNormals, hullMaterial], [wins, windowMaterial], [wakes, wakeMaterial]]) {
      if (!parts.length) continue;
      const g = mergeGeometries(parts);
      const mesh = new THREE.Mesh(g, material);
      if (material === wakeMaterial) mesh.name = 'ship-wake';
      parent.add(mesh);
      meshes.push(mesh);
      calls++;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
    return meshes;
  }
  addMeshes(scene, docked);
  for (const mover of movers) {
    const group = new THREE.Group();
    group.name = 'harbour-' + mover.ship.kind;
    const meshes = addMeshes(group, mover);
    if (mover.lights.length) { group.add(lightPoints(mover.lights, { maxPx: 12 })); calls++; }
    mover.group = group;
    mover.wake = meshes.find(mesh => mesh.name === 'ship-wake');
    scene.add(group);
  }
  function update(time) {
    if (!movers.length) return;
    wakeMaterial.opacity = .83 + .17 * Math.sin(time * 1.4);
    for (const { ship, group, wake, refs } of movers) {
      const { x, z, rot } = sailPose(ship, time);
      const lift = .14 * Math.sin(time * 1.2 + ship.x);
      group.position.set(x, lift, z);
      group.rotation.y = rot;
      wake.position.y = -lift;
      const ca = Math.cos(rot), sa = Math.sin(rot);
      for (const ref of refs) {
        ref.entry[0] = x + ref.x * ca + ref.z * sa;
        ref.entry[1] = z - ref.x * sa + ref.z * ca;
      }
    }
  }
  update(0);
  return { ships: ships.length, calls, tris, cargoMasts, dress: ships.map(ship => ({ ...ship, parent: movers.find(mover => mover.ship === ship)?.group })), update };
}
