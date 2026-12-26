// 俯瞰时的屋顶：立体檐口与女儿墙，加上楼梯间、空调机组、水箱、风管、天窗和少量屋顶花园。
// 同类零件共用一份几何体，各一次绘制，只画镜头附近的；原来的方块设备在本层启用时收起。
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Frustum, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Sphere, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fogDensity, HFOG_GLSL } from '../atmos.js';
import { rng } from '../kit.js';
import { snowGLSL, snowUniforms } from '../snow-cover.js';
import { GLOW_GLSL } from './glow.js';
import { PAINT_GLSL } from './walls.js';

/** 给一块几何体写上颜色；glow 大于零的面自己发光。 */
function tinted(geometry, tint, glow = 0) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry, count = flat.attributes.position.count, color = new Color(tint), data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([color.r, color.g, color.b, glow], i * 4);
  flat.deleteAttribute('uv');
  flat.setAttribute('aTint', new BufferAttribute(data, 4));
  if (flat !== geometry) geometry.dispose();
  return flat;
}
const box = (w, h, d, x, y, z, tint, glow) => {
  const cube = new BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  cube.setIndex([...cube.index.array].filter((_, i) => i < 18 || i > 23)); // 底面看不见
  return tinted(cube, tint, glow);
};
const drum = (top, bottom, h, x, y, z, tint, sides = 12, open = false) => tinted(new CylinderGeometry(top, bottom, h, sides, 1, open).translate(x, y + h / 2, z), tint);

/** 屋顶零件，原点在各自底面中心，单位米。 */
export const PARTS = {
  stairs: () => [box(3.6, 2.7, 4.6, 0, 0, 0, '#a89c8c'), box(4.1, .22, 5.1, 0, 2.7, 0, '#6d675f'), box(.95, 2, .06, -.7, 0, 2.3, '#ffb565', .9), box(1.5, .1, .8, -.7, 2.15, 2.6, '#57524c'), box(.9, .7, .05, .95, 1.2, 2.3, '#ffc987', .55)],
  cooler: () => [box(1.9, 1.35, 1.1, 0, .18, 0, '#b3b1a9'), box(1.95, .3, 1.15, 0, .5, 0, '#6f6f6c'), drum(.42, .42, .10, -.46, 1.53, 0, '#3a3b3d', 10), drum(.42, .42, .10, .46, 1.53, 0, '#3a3b3d', 10), box(2.1, .18, .16, 0, 0, .4, '#45423e'), box(2.1, .18, .16, 0, 0, -.4, '#45423e')],
  tank: () => [drum(1.35, 1.35, 2.3, 0, 1.3, 0, '#8d7a64', 14), drum(.12, 1.45, .75, 0, 3.6, 0, '#5e564c', 14), drum(1.38, 1.38, .1, 0, 1.9, 0, '#4a433c', 14, true), drum(1.38, 1.38, .1, 0, 2.9, 0, '#4a433c', 14, true),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => box(.16, 1.3, .16, x * .85, 0, z * .85, '#4a433c')), box(2, .14, .14, 0, .65, .85, '#4a433c'), box(2, .14, .14, 0, .65, -.85, '#4a433c')],
  duct: () => [box(6.2, .62, .62, 0, .35, 0, '#9d9f9f'), box(.7, 1.5, .7, -2.9, 0, 0, '#8c8e8e'), box(.62, .62, 2.6, 2.9, .35, 1.2, '#9d9f9f'), box(1.05, .22, 1.05, -2.9, 1.5, 0, '#6d6f70'), box(.12, .35, .7, -1, 0, 0, '#4a4744'), box(.12, .35, .7, 1.4, 0, 0, '#4a4744')],
  vent: () => [drum(.16, .16, .8, 0, 0, 0, '#8d8d88', 6), drum(.1, .32, .26, 0, .8, 0, '#6b6b67', 6)],
  skylight: () => {
    const pane = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1.9, .5, 1, 1.9, .5, 1, 1.9, 1.15, 0, -1.9, .5, 1, 1.9, 1.15, 0, -1.9, 1.15, 0, 1.9, .5, -1, -1.9, .5, -1, -1.9, 1.15, 0, 1.9, .5, -1, -1.9, 1.15, 0, 1.9, 1.15, 0]), 3));
    pane.computeVertexNormals();
    return [box(4.1, .5, 2.3, 0, 0, 0, '#8a8379'), tinted(pane, '#ffcf92', .75), ...[-1.9, -.63, .63, 1.9].map(x => box(.09, .75, 2.1, x, .45, 0, '#5a564f'))];
  },
  garden: () => [box(7.4, .22, 5.2, 0, 0, 0, '#8b6646'), box(7.4, .75, .7, 0, 0, -2.4, '#6b6157'), box(7, .75, .55, 0, .75, -2.4, '#51703a'), box(.7, .75, 4.2, -3.4, 0, .1, '#6b6157'), box(.55, .6, 3.9, -3.4, .75, .1, '#5d7a40'),
    box(1.5, .4, .7, 1.2, .22, .4, '#c9b99c'), box(1.5, .4, .7, 1.2, .22, 1.8, '#c9b99c'), box(.12, .5, .12, 3.4, .22, 2.3, '#ffca86', 1.6), box(.12, .5, .12, -2.7, .22, 2.3, '#ffca86', 1.6), box(.12, .5, .12, 3.4, .22, -1.8, '#ffca86', 1.6)],
  mast: () => [drum(.05, .09, 6.5, 0, 0, 0, '#84827d', 4), box(1.7, .07, .07, 0, 4.7, 0, '#84827d'), box(1.1, .07, .07, 0, 5.5, 0, '#84827d'), box(.7, .5, .7, 0, 0, 0, '#5c5852')],
};

/** 沿楼顶一圈的断面：[外挑, 相对屋面的高度]，由墙面往上、翻过女儿墙到屋面。单位米，不随楼的大小缩放。 */
const PROFILES = {
  cornice: [[.02, -1.35], [.12, -1.25], [.12, -1], [.4, -.7], [.46, -.45], [.46, -.3], [.08, -.2], [.08, .62], [.17, .66], [.17, .8], [-.24, .8], [-.24, .02]],
  parapet: [[.02, -.5], [.14, -.44], [.14, 1.02], [-.26, 1.02], [-.26, .02]],
  course: [[.01, -.16], [.22, -.04], [.22, .22], [.01, .34]],
};
function ring(profile) {
  const position = [], normal = [], inset = [], corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4], nx = (ax + bx) / 2, nz = (az + bz) / 2;
    for (let i = 1; i < profile.length; i++) {
      const [o0, y0] = profile[i - 1], [o1, y1] = profile[i], length = Math.hypot(o1 - o0, y1 - y0) || 1, out = (y1 - y0) / length, up = -(o1 - o0) / length;
      const quad = [[ax, az, o0, y0], [bx, bz, o0, y0], [bx, bz, o1, y1], [ax, az, o1, y1]];
      for (const j of [0, 1, 2, 0, 2, 3]) {
        const [x, z, o, y] = quad[j];
        position.push(x / 2, y, z / 2); inset.push(x * o, z * o); normal.push(nx * out, up, nz * out);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('aInset', new BufferAttribute(new Float32Array(inset), 2));
  return geometry;
}

/** 一栋楼的屋顶布置。返回 [零件名, 沿宽, 沿深, 朝向, 缩放]，都落在女儿墙以内。 */
export function planRoof({ x, z, w, d, h, style }) {
  const roll = rng(Math.abs(Math.round(x * 131 + z * 977)) + 5), out = [], tight = Math.min(w, d), flip = roll() < .5 ? 1 : -1;
  if (tight < 6 || style === 5 || style === 7) return out;
  const reach = (half, u, limit) => Math.max(-limit / 2 + half + .7, Math.min(limit / 2 - half - .7, u));
  const put = (name, u, v, yaw, sizeU, sizeV, scale = 1) => {
    if (sizeU + 1.6 > w || sizeV + 1.6 > d) return;
    const at = [reach(sizeU / 2, u, w), reach(sizeV / 2, v, d)];
    if (out.some(([, a, b, , , su, sv]) => Math.abs(a - at[0]) < (su + sizeU) / 2 + .35 && Math.abs(b - at[1]) < (sv + sizeV) / 2 + .35)) return;
    out.push([name, ...at, yaw, scale, sizeU, sizeV]);
  };
  if (h > 9) {
    const quarter = Math.floor(roll() * 4), side = quarter % 2, back = roll() < .5 ? 1 : -1;
    put('stairs', -flip * w * (.12 + roll() * .22), back * d * (.12 + roll() * .22), quarter * Math.PI / 2, side ? 5.1 : 4.1, side ? 4.1 : 5.1);
  }
  const kind = roll();
  if (kind < .42 && h < 70) put('tank', flip * w * .3, (roll() < .6 ? -1 : 1) * d * .3, 0, 2.9, 2.9, .85 + roll() * .4);
  if (kind > .80 && tight > 15) put('garden', flip * w * .16, d * .22, 0, 7.4, 5.2);
  else if (kind > .50 && tight > 13) put('skylight', flip * w * .1, d * .26, 0, 4.1, 2.3);
  // 空调机组排成一列，数量随屋面大小
  const count = Math.min(6, 1 + Math.floor(w * d / 170 + roll() * 2)), along = roll() < .5;
  for (let i = 0; i < count; i++) put('cooler', flip * w * .27 + (along ? 0 : (i - count / 2) * 2.5), d * .06 + (along ? (i - count / 2) * 2.1 : 0), 0, 2.1, 1.2);
  if (tight > 16 && roll() < .6) put('duct', -flip * w * .08, -d * .02, roll() < .5 ? 0 : Math.PI, 7, 3.4);
  // 大屋面再添一组机组、一道风管和天窗
  if (w * d > 620) {
    for (let i = 0; i < 4; i++) put('cooler', -flip * w * .3 + (i % 2) * 2.6, d * .3 + (i > 1 ? 2 : 0), 0, 2.1, 1.2);
    put('duct', flip * w * .06, -d * .32, 0, 7, 3.4);
    for (const side of [-1, 1]) if (roll() < .6) put('skylight', side * w * .14, d * .02, 0, 4.1, 2.3);
  }
  for (let i = 0, n = 1 + Math.floor(roll() * 3.5); i < n; i++) put('vent', (roll() - .5) * w * .8, (roll() - .5) * d * .8, 0, .7, .7, .9 + roll() * .5);
  if (h > 24 && roll() < .4) put('mast', -flip * w * .4, d * .38, roll() * 3, .8, .8);
  return out;
}

const LIGHTING = `
  vec3 roofLight(vec3 p, vec3 n) {
    vec3 street = glowAt(p.xz + n.xz * 24., .6), wide = glowAt(p.xz, 3.);
    float low = exp(-p.y / 20.), mid = exp(-p.y / 130.), sky = .55 + .45 * max(0., dot(n, normalize(vec3(-.45, .75, -.5))));
    return street * (.10 * low + .026) + wide * (.032 * mid + .008) + vec3(.024, .034, .060) * sky * (1. + .6 * max(n.y, 0.));
  }`;
const HEAD = `varying vec3 vAt, vN; varying float vSee; ${HFOG_GLSL}`;
const END = `
    if (uSnow > 0.) c = mix(c, snowTint(vec3(.04)), uSnow * smoothstep(.44, .96, n.y));
    gl_FragColor = vec4(mix(uFogTint, c, vSee), 1.);`;

function partMaterial(uniforms, haze) {
  return new ShaderMaterial({ fog: false, uniforms: { ...uniforms, uCityFog: fogDensity, uFogTint: { value: haze }, ...snowUniforms() },
    vertexShader: `attribute vec4 aTint; varying vec4 vTint; ${HEAD}
      void main() { vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vAt = p.xyz; vN = mat3(instanceMatrix) * normal; vTint = aTint; if (vTint.a > 0. && vTint.a < 1.) vTint.a *= .12 + .88 * step(.62, fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 4375.85)); vSee = hFogT(p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec4 vTint; uniform vec3 uFogTint; varying vec3 vAt, vN; varying float vSee; ${snowGLSL} ${GLOW_GLSL} ${LIGHTING}
      void main() { vec3 n = normalize(vN), c = vTint.rgb * roofLight(vAt, n) * (n.y > .5 ? 1.25 : .55 + .55 * max(0., dot(n, normalize(vec3(.35, .1, .93))))) + vTint.rgb * vTint.a * .62; ${END} }` });
}
function edgeMaterial(uniforms, haze) {
  return new ShaderMaterial({ fog: false, uniforms: { ...uniforms, uCityFog: fogDensity, uFogTint: { value: haze }, ...snowUniforms() },
    vertexShader: `attribute vec2 aInset; varying float vSeed; ${HEAD}
      float hsv(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        vec4 p = modelMatrix * instanceMatrix * vec4(position.x + aInset.x / size.x, position.y, position.z + aInset.y / size.y, 1.);
        vAt = p.xyz; vN = normalize(mat3(instanceMatrix) * (normal / vec3(size.x, 1., size.y))); vSeed = hsv(instanceMatrix[3].xz * .0137 + 3.1); vSee = hFogT(p.xyz);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `varying float vSeed; uniform vec3 uFogTint; varying vec3 vAt, vN; varying float vSee; ${snowGLSL} ${GLOW_GLSL} ${LIGHTING} ${PAINT_GLSL}
      float skyHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        float trim = skyHash(vec2(vSeed * 67., 9.3)); vec3 n = normalize(vN), stone = wallPaint(skyHash(vec2(vSeed * 917., 3.1)), false);
        stone = trim < .34 ? stone * .86 : trim < .62 ? mix(stone, vec3(.40, .385, .35), .6) : trim < .84 ? vec3(.135, .15, .155) : vec3(.15, .20, .175);
        vec3 c = stone * roofLight(vAt, n) * (n.y > .5 ? 1.45 : n.y < -.2 ? .45 : .72 + .5 * max(0., dot(n.xz, vec2(.36, .93)))); ${END} }` });
}

// 各零件画到多远（米）：再远已不足两个像素。楼梯间、水箱在远处换成一个方块，屋顶轮廓不变
const REACH = { stairs: 950, tank: 950, duct: 800, skylight: 800, garden: 950, mast: 700, cooler: 620, vent: 380, cornice: 1300, parapet: 1300, course: 800 };
const FAR = { stairs: [3.6, 2.9, 4.6], tank: [2.3, 4, 2.3] };
const CELL = 150;

/**
 * 把全城的屋顶零件按 150 米见方分块，镜头移动后只取画面内、够近的几块。
 * haze 为场景雾色，与楼体用同一个颜色对象。
 * @returns {{ meshes: InstancedMesh[], update: (camera) => void, dispose: () => void }}
 */
export function buildRoofs(lots, uniforms, haze = new Color(0)) {
  const cells = new Map(), names = [...Object.keys(PARTS), 'cornice', 'parapet', 'course', 'block'], total = Object.fromEntries(names.map(name => [name, 0]));
  const matrix = new Matrix4(), at = new Vector3(), turn = new Quaternion(), size = new Vector3(), upright = new Vector3(0, 1, 0);
  for (const lot of lots) {
    const { x, z, w, d, h, y = 0, rot = 0, style } = lot, c = Math.cos(rot), s = Math.sin(rot), key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { x: (Math.floor(x / CELL) + .5) * CELL, z: (Math.floor(z / CELL) + .5) * CELL, top: 0, lists: {} });
    cell.top = Math.max(cell.top, y + h);
    const lay = (name, px, py, pz, yaw, sx, sy, sz) => {
      (cell.lists[name] ??= []).push(...matrix.compose(at.set(px, py, pz), turn.setFromAxisAngle(upright, yaw), size.set(sx, sy, sz)).elements);
      total[name]++;
    };
    for (const [name, u, v, yaw, scale] of planRoof(lot)) {
      const px = x + u * c + v * s, pz = z - u * s + v * c, far = FAR[name];
      lay(name, px, y + h, pz, rot + yaw, scale, scale, scale);
      if (far) lay('block', px, y + h, pz, rot + yaw, ...far.map(side => side * scale));
    }
    // 三成多的老楼没有挑檐，只有矮女儿墙，免得家家一样
    const modern = style === 1 || h > 60, plainTop = modern || rng(Math.abs(Math.round(x * 53 + z * 311)) + 9)() < .38;
    lay(plainTop ? 'parapet' : 'cornice', x, y + h, z, rot, w, 1, d);
    if (!modern && h > 9 && y < 1) lay('course', x, 4.75, z, rot, w, 1, d);
  }
  const plain = partMaterial(uniforms, haze), stone = edgeMaterial(uniforms, haze), meshes = [], used = {};
  for (const name of names) {
    if (!total[name]) continue;
    let geometry;
    if (PROFILES[name]) geometry = ring(PROFILES[name]);
    else {
      const pieces = name === 'block' ? [box(1, 1, 1, 0, 0, 0, '#8a7f71')] : PARTS[name]();
      geometry = mergeGeometries(pieces);
      for (const piece of pieces) piece.dispose();
    }
    const mesh = new InstancedMesh(geometry, PROFILES[name] ? stone : plain, total[name]);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.name = 'skyline-roof-' + name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.raycast = () => {};
    meshes.push(mesh);
    used[name] = mesh;
  }
  const blocks = [...cells.values()].map(cell => {
    for (const name in cell.lists) cell.lists[name] = new Float32Array(cell.lists[name]);
    return { ...cell, ball: new Sphere(new Vector3(cell.x, cell.top / 2, cell.z), Math.hypot(CELL * .85, cell.top / 2)) };
  });
  const seen = { at: new Vector3(NaN), view: new Quaternion(), lens: 0 }, frustum = new Frustum(), wide = new Matrix4(), margin = new Matrix4().makeScale(.88, .88, 1);
  function update(camera) {
    const eye = at.setFromMatrixPosition(camera.matrixWorld), view = turn.setFromRotationMatrix(camera.matrixWorld), lens = camera.projectionMatrix.elements[0];
    // 取舍时四周多留一成，镜头小幅移动不必重算
    if (seen.at.distanceToSquared(eye) < 100 && Math.abs(seen.view.dot(view)) > .9998 && seen.lens === lens) return;
    seen.at.copy(eye); seen.view.copy(view); seen.lens = lens;
    frustum.setFromProjectionMatrix(wide.multiplyMatrices(margin, camera.projectionMatrix).multiply(camera.matrixWorldInverse));
    for (const mesh of meshes) mesh.count = 0;
    for (const { ball, lists } of blocks) {
      if (!frustum.intersectsSphere(ball)) continue;
      const near = Math.max(0, ball.center.distanceTo(eye) - ball.radius * .5);
      for (const name in lists) {
        if (name === 'block' ? near < REACH.stairs : near >= REACH[name]) continue;
        const mesh = used[name];
        mesh.instanceMatrix.array.set(lists[name], mesh.count * 16);
        mesh.count += lists[name].length / 16;
      }
    }
    for (const { count, instanceMatrix } of meshes) {
      if (!count) continue;
      instanceMatrix.clearUpdateRanges();
      instanceMatrix.addUpdateRange(0, count * 16);
      instanceMatrix.needsUpdate = true;
    }
  }
  return { meshes, update, dispose() { for (const mesh of meshes) { mesh.geometry.dispose(); mesh.dispose(); } plain.dispose(); stone.dispose(); } };
}
