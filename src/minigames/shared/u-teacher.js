import {
  AdditiveBlending, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry,
  Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, SphereGeometry,
  SRGBColorSpace, Vector3,
} from 'three';

const RIM = '#2a64c8';
const BLUE = '#3f8cf0';
const HAND = '#2a6ad6';
const FOOT = '#1b4fa8';
const INK = '#1b2238';
const GOLD = '#ffe08a';
const PINK = '#ff8fb1';
const NEON = ['#3ad6ff', '#ffffff', '#ff4fa3'];
const MOODS = new Set(['idle', 'happy', 'surprised', 'hurt']);
const TAU = Math.PI * 2;
const FLASH_TIME = .14;

function oval(ctx, x, y, rx, ry, color, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
  ctx.fill();
}

function curve(ctx, color, width, x, y, cx, cy, endX, endY) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(cx, cy, endX, endY);
  ctx.stroke();
}

function drawCoin(ctx, mood) {
  oval(ctx, 128, 128, 129, 129, RIM);
  ctx.strokeStyle = '#9cc8ff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'butt';
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(128, 128, 117, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  const face = ctx.createRadialGradient(95, 84, 4, 128, 128, 116);
  face.addColorStop(0, '#8cc2ff');
  face.addColorStop(.8, BLUE);
  face.addColorStop(1, '#337dda');
  oval(ctx, 128, 128, 106, 106, face);
  oval(ctx, 87, 69, 30, 12, 'rgba(255,255,255,.22)', -.48);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  if (mood === 'back') {
    ctx.font = '900 138px sans-serif';
    ctx.fillText('$', 128, 135);
    return;
  }
  ctx.font = '900 51px sans-serif';
  ctx.fillText('$', 128, 73);

  for (const side of [-1, 1]) {
    const x = 128 + side * 33;
    if (mood === 'happy') {
      curve(ctx, INK, 6, x - 13, 137, x, 121, x + 13, 137);
    } else if (mood === 'hurt') {
      curve(ctx, INK, 6, x - side * 10, 126, x + side * 26, 133, x - side * 10, 142);
    } else {
      oval(ctx, x, 133, 13, mood === 'surprised' ? 13 : 17, INK);
      oval(ctx, x - 4, 127, 4.6, 4.6, '#ffffff');
      oval(ctx, x + 4, 139, 2.3, 2.3, '#ffffff');
    }
    oval(ctx, 128 + side * 56, 168, 15, 8, PINK);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, 133, 25, 0, TAU);
    ctx.stroke();
  }
  curve(ctx, GOLD, 4, 120, 132, 128, 123, 136, 132);

  if (mood === 'surprised') {
    oval(ctx, 128, 175, 8, 11, INK);
  } else if (mood === 'happy') {
    ctx.fillStyle = '#7a2b44';
    ctx.beginPath();
    ctx.moveTo(112, 169);
    ctx.quadraticCurveTo(128, 200, 144, 169);
    ctx.fill();
    oval(ctx, 128, 178, 6, 3, PINK);
  } else {
    curve(ctx, INK, 5, 115, 175, 128, mood === 'hurt' ? 160 : 188, 141, 175);
  }
}

function coinTexture(mood) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  drawCoin(canvas.getContext('2d'), mood);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createUTeacherBadge() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (const x of [51, 77]) oval(ctx, x, 120, 10, 5, FOOT);
  for (const x of [17, 111]) oval(ctx, x, 83, 7, 10, HAND);
  ctx.save();
  ctx.translate(20, 31);
  ctx.scale(88 / 256, 88 / 256);
  drawCoin(ctx, 'idle');
  ctx.restore();
  const gradient = ctx.createLinearGradient(15, 0, 113, 0);
  NEON.forEach((color, i) => gradient.addColorStop(i / 2, color));
  ctx.shadowBlur = 9;
  ctx.shadowColor = NEON[0];
  curve(ctx, gradient, 5, 16, 31, 64, -12, 112, 31);
  return canvas;
}

// 霓虹弧的中心线：x 半径 1.08、y 半径 0.49 的上半椭圆，t 从左端 0 到右端 1。
function neonPoint(t, out = new Vector3()) {
  const angle = Math.PI * (1 - t);
  return out.set(1.08 * Math.cos(angle), .78 + .49 * Math.sin(angle), 0);
}

function arcGeometry(radius) {
  // 手工生成管状几何，不引入 Curve/TubeGeometry，避免扩大与城市共用的 three.js 分块。
  const lengthSegments = 24, radialSegments = 6;
  const [cyan, white, pink] = NEON.map(color => new Color(color));
  const color = new Color(), center = new Vector3(), ahead = new Vector3(), behind = new Vector3();
  const positions = [], normals = [], colors = [], indices = [];
  for (let ring = 0; ring <= lengthSegments; ring++) {
    const t = ring / lengthSegments;
    neonPoint(t, center);
    // 中心差分求切线；法线取切线在 xy 平面内的垂线，副法线为 z 轴。
    neonPoint(Math.min(1, t + .001), ahead);
    neonPoint(Math.max(0, t - .001), behind);
    const tx = ahead.x - behind.x, ty = ahead.y - behind.y, length = Math.hypot(tx, ty) || 1;
    const nx = -ty / length, ny = tx / length;
    if (t < .5) color.copy(cyan).lerp(white, t * 2);
    else color.copy(white).lerp(pink, t * 2 - 1);
    for (let side = 0; side <= radialSegments; side++) {
      const angle = side / radialSegments * Math.PI * 2, cos = Math.cos(angle), sin = Math.sin(angle);
      const ox = nx * cos, oy = ny * cos, oz = sin;
      positions.push(center.x + ox * radius, center.y + oy * radius, oz * radius);
      normals.push(ox, oy, oz);
      colors.push(color.r, color.g, color.b);
    }
  }
  const row = radialSegments + 1;
  for (let ring = 0; ring < lengthSegments; ring++) {
    for (let side = 0; side < radialSegments; side++) {
      const a = ring * row + side, b = a + row;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function createCoinSoldierGeometry() {
  const geometry = new CylinderGeometry(.36, .36, .11, 16).rotateX(Math.PI / 2);
  geometry.translate(0, .36, 0);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (const { start, count, materialIndex } of geometry.groups) {
    const color = new Color(materialIndex === 0 ? RIM : BLUE);
    for (let i = start; i < start + count; i++) color.toArray(colors, geometry.index.getX(i) * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.clearGroups();
  return geometry;
}

export function createCoinSoldierMaterial() {
  return new MeshBasicMaterial({ vertexColors: true });
}

// 正面朝本地 +Z，相机俯视时从本地 +Z 上方观察。group 的原点位于脚底。
export function createUTeacher({ facing = 'forward', scale = 1 } = {}) {
  const group = new Group();
  group.name = 'u-teacher';
  group.scale.setScalar(scale);
  const body = new Group();
  body.position.y = 1.1;
  body.rotation.x = facing === 'camera-up' ? -40 * Math.PI / 180 : 0;
  group.add(body);

  const geometries = new Set(), materials = new Set(), solidParts = [];
  const textures = new Map();
  const backTexture = coinTexture('back');
  const material = options => {
    const value = new MeshBasicMaterial(options);
    materials.add(value);
    return value;
  };
  function part(parent, name, geometry, surface, flashes = true) {
    geometries.add(geometry);
    const mesh = new Mesh(geometry, surface);
    mesh.name = name;
    parent.add(mesh);
    if (flashes) solidParts.push({ mesh, surface });
    return mesh;
  }

  const rim = new CylinderGeometry(1, 1, .28, 24, 1, true).rotateX(Math.PI / 2);
  part(body, 'coin-rim', rim, material({ color: RIM }));
  const cap = new CircleGeometry(1, 24);
  // 币面边缘与圆柱侧面使用相同的分段角度。
  const faceSurface = material({});
  const front = part(body, 'face-glasses', cap, faceSurface);
  front.position.z = .14;
  const back = part(body, 'coin-back', cap, material({ map: backTexture }));
  back.position.z = -.14;
  back.rotation.y = Math.PI;

  part(body, 'neon-arc', arcGeometry(.026), material({ vertexColors: true }));
  part(body, 'neon-glow', arcGeometry(.072), material({
    vertexColors: true, transparent: true, opacity: .23, depthWrite: false, blending: AdditiveBlending,
  }), false);

  const limb = new SphereGeometry(1, 10, 6);
  const handSurface = material({ color: HAND }), footSurface = material({ color: FOOT });
  const hands = [];
  for (const [side, suffix] of [[-1, 'left'], [1, 'right']]) {
    const hand = part(group, 'hand-' + suffix, limb, handSurface);
    hand.scale.set(.145, .21, .135);
    hand.position.set(side * 1.01, .64, .02);
    hand.rotation.z = side * .3;
    hands.push(hand);
    const foot = part(group, 'foot-' + suffix, limb, footSurface);
    foot.scale.set(.2, .11, .24);
    foot.position.set(side * .36, .11, .03);
  }
  const white = material({ color: 0xffffff });
  let phase = 0, flashLeft = 0, disposed = false;

  function setMood(mood) {
    if (disposed || !MOODS.has(mood)) return;
    if (!textures.has(mood)) textures.set(mood, coinTexture(mood));
    if (!faceSurface.map) faceSurface.needsUpdate = true;
    faceSurface.map = textures.get(mood);
  }

  function flash() {
    if (disposed) return;
    flashLeft = FLASH_TIME;
    for (const { mesh } of solidParts) mesh.material = white;
  }

  function update(dt, { speed = 0, firing = false } = {}) {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return;
    const pace = Number.isFinite(speed) ? Math.min(1, Math.abs(speed)) : 0;
    phase = (phase + dt * (4 + 8 * pace)) % TAU;
    body.position.y = 1.1 + Math.abs(Math.sin(phase)) * .09 * pace;
    hands.forEach((hand, i) => {
      hand.rotation.x = Math.sin(phase) * (i ? -.5 : .5) * pace - (firing ? .42 : 0);
      hand.position.z = .02 + (firing ? .13 : 0);
    });
    if (flashLeft > 0) {
      flashLeft -= dt;
      if (flashLeft <= 0) {
        for (const { mesh, surface } of solidParts) mesh.material = surface;
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    for (const geometry of geometries) geometry.dispose();
    for (const surface of materials) surface.dispose();
    for (const texture of textures.values()) texture.dispose();
    backTexture.dispose();
  }

  setMood('idle');
  return { group, setMood, update, flash, dispose };
}
