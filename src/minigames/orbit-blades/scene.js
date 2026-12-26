import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry,
  Float32BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera,
  PlaneGeometry, RingGeometry, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { createUTeacher } from '../shared/u-teacher.js';
import { dressNight } from '../shared/night-loader.js';
import { CAMERA_DISTANCE, CAMERA_TILT, cameraZoom, DASH_COOLDOWN, EDGE, MAX_AI, MAX_DROPS, MAX_KNIVES, orbitRadius, renderAngle, seeded } from './core.js';
import { bladeTier, edgeRivalColor, rivalLabelColor } from './feedback.js';

const GOLD = 0xffcb74, CYAN = 0x77efdf, PINK = 0xff81ae;
const AI_COLORS = [0x87e7cb, 0xf581ab, 0x9aaaff, 0xf1a76c, 0xb5db79, 0xaa8ade];
const TAU = Math.PI * 2;
const FX_LIMIT = 512;
const PLAYER_COLORS = { cyan: 0x62fff0, gold: 0xffd173, magenta: 0xff84ed };
const BURST_COLORS = [0xffcf72, 0xff72bc, 0x7df7ee, 0xcdb4ff];
const SIDES = [-1, 1];
const lerp = (a, b, alpha) => a + (b - a) * alpha;
const byDistance = (a, b) => a.distance - b.distance;

const bladeRings = Array.from({ length: MAX_KNIVES + 1 }, (_, count) => {
  const radius = orbitRadius(count);
  if (count <= 20) return [{ count, radius, spacing: TAU / Math.max(1, count), offset: 0, size: 1,
    trailSegments: 2, trailAngle: .16 + .0015 * count, trailLength: 1.22, trailBrightness: 1 }];

  // 外环仍对齐碰撞半径，第二层错开半个刀位。刀柄和刀尖之间留出空隙。
  const outer = Math.ceil(count / 2);
  const inner = count - outer;
  const size = .73 - .008 * (count - 21);
  return [
    { count: outer, radius, spacing: TAU / outer, offset: 0, size,
      trailSegments: 1, trailAngle: .067, trailLength: .46, trailBrightness: .25 },
    { count: inner, radius: radius - .88, spacing: TAU / inner, offset: Math.PI / outer, size,
      trailSegments: 1, trailAngle: .067, trailLength: .46, trailBrightness: .25 },
  ];
});

export const bladeRing = count => bladeRings[count];

function bladeGeometry(winter) {
  // 刀尖、刀脊、刃面、护手共用一个实例，局部 +Z 指向刀尖。
  const geometry = new BufferGeometry();
  const positions = [], colors = [];
  function face(color, ...points) {
    const tint = new Color(color);
    for (const [x, y, z] of points) {
      positions.push(x, y, z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const tip = [0, 0, 1.03], spine = [0, .15, .1], left = [-.21, 0, -.32], right = [.27, 0, -.24];
  face(0xf4fbff, tip, spine, left);
  face(0xffb24d, tip, right, spine);
  face(0xffcc78, left, spine, right);
  face(0xf1ae53, [-.31, .02, -.23], [0, .11, -.6], [.31, .02, -.24]);
  face(0x748699, [-.12, .02, -.85], [.12, .02, -.85], [0, .11, -.35]);
  if (winter) {
    positions.length = colors.length = 0;
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const point = (r, offset = 0) => [Math.sin(angle + offset) * r, .045, Math.cos(angle + offset) * r];
      face(0xd1e6f9, point(1.03), point(.24, -.44), point(.24, .44));
      for (const side of [-1, 1]) face(0xa0cbe6, point(.83, side * .34), point(.37, side * .15), point(.57, side * .055));
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  // 平面落刀也从俯视角可见，校正多边形的可见面。
  geometry.computeVertexNormals();
  return geometry;
}

function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const image = new CanvasTexture(canvas);
  image.colorSpace = SRGBColorSpace;
  return image;
}

function asphalt(ctx, size) {
  ctx.fillStyle = '#172336';
  ctx.fillRect(0, 0, size, size);
  const random = seeded(0x996451);
  for (let i = 0; i < 14500; i++) {
    ctx.fillStyle = i % 3 ? '#edf8ff0b' : '#050b1780';
    ctx.fillRect(random() * size, random() * size, 1 + random() * 3, 1);
  }
  // 重复的湿路面细节烘在同一张地面纹理里。
  for (let i = 0; i < 85; i++) {
    const x = random() * size, y = random() * size, r = 7 + random() * 19;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(random() * Math.PI);
    ctx.scale(1, .43);
    const reflection = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    reflection.addColorStop(0, i % 2 ? '#608d9a67' : '#96608242');
    reflection.addColorStop(.68, '#28465b80');
    reflection.addColorStop(1, '#0e172500');
    ctx.fillStyle = reflection;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  for (let x = -45; x <= 45; x += 15) {
    for (let z = -45; z <= 45; z += 15) {
      const u = size * (x + 78) / 156, v = size * (z + 78) / 156;
      ctx.fillStyle = '#0c1623';
      ctx.strokeStyle = '#627386';
      ctx.beginPath();
      ctx.arc(u, v, 4, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#324356';
      for (let i = -2; i <= 2; i += 2) ctx.fillRect(u - 2, v + i, 4, 1);
    }
  }
}

function lightPool(ctx, size) {
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, '#ffffffb0');
  gradient.addColorStop(.32, '#ffffff51');
  gradient.addColorStop(.7, '#ffffff12');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
}

export function createScene(root, labels, high, onResize, winter) {
  const renderer = new WebGLRenderer({ antialias: high, alpha: false, powerPreference: 'high-performance' });
  const scene = new Scene();
  scene.background = new Color(0x080e1d);
  const camera = new PerspectiveCamera(34, 1, .1, 180);
  const projected = new Vector3();
  const dummy = new Object3D(), tint = new Color();
  const assets = new Set();
  const own = asset => { assets.add(asset); return asset; };
  const stage = renderer.domElement;
  stage.className = 'orbit-world';
  stage.setAttribute('aria-hidden', 'true');
  root.prepend(stage);
  const pen = labels.getContext('2d');
  let width = 1, height = 1, scale = 1, followX = 0, followZ = 0, initialized = false;
  let zoom = 1, playerHeight = 0, baseFov = 34, dashFov = 0;

  function matrix(mesh, index, x, y, z, sx, sy, sz, yaw = 0, roll = 0, pitch = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, yaw, roll);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  }

  function color(mesh, index, value) { mesh.setColorAt(index, tint.setHex(value)); }

  function batch(geometry, material, capacity, dynamic = false) {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.userData.matrixRange = { start: 0, count: 0 };
    mesh.userData.colorRange = { start: 0, count: 0 };
    mesh.count = 0;
    if (dynamic) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      // 提前创建颜色属性，避免第一个战斗特效触发新的材质变体。
      color(mesh, 0, 0xffffff);
      mesh.instanceColor.setUsage(DynamicDrawUsage);
    }
    scene.add(mesh);
    return mesh;
  }

  function upload(attribute, range, count) {
    range.count = count;
    attribute.updateRanges[0] = range;
    attribute.needsUpdate = true;
  }

  function update(mesh, count) {
    mesh.count = count;
    if (!count) return;
    upload(mesh.instanceMatrix, mesh.userData.matrixRange, count * 16);
    if (mesh.instanceColor) upload(mesh.instanceColor, mesh.userData.colorRange, count * 3);
  }

  const basic = own(new MeshBasicMaterial());
  const cubes = own(new BoxGeometry(1, 1, 1));
  const glowPlane = own(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const glow = own(new MeshBasicMaterial({ map: own(texture(64, lightPool)), transparent: true,
    depthWrite: false, blending: AdditiveBlending }));
  const floor = new Mesh(own(new PlaneGeometry(156, 156).rotateX(-Math.PI / 2)),
    own(new MeshBasicMaterial({ map: own(texture(1024, asphalt)) })));
  floor.position.y = -.03;
  scene.add(floor);

  const city = batch(cubes, basic, 1650);
  const signs = batch(cubes, basic, 24, true);
  const signPositions = [];
  const pools = batch(glowPlane, glow, 80);
  let props = 0, lights = 0;
  function lamp(x, z) {
    pool(x, z, 16, 0xa67a53);
    prop(x, 1.3, z, .12, 2.6, .12, 0x46546a);
    prop(x, 2.65, z, .52, .16, .46, 0xffcf92);
    prop(x, .1, z, .49, .2, .49, 0x283b4b);
  }
  function prop(x, y, z, w, h, d, value, yaw = 0) {
    matrix(city, props, x, y, z, w, h, d, yaw);
    color(city, props++, value);
  }
  function pool(x, z, size, value, length = size, yaw = 0) {
    matrix(pools, lights, x, .057, z, size, 1, length, yaw);
    color(pools, lights++, value);
  }
  const random = seeded(0x2681);
  for (let lane = -45; lane <= 45; lane += 30) {
    prop(lane, 0, 0, 6, .038, 120, 0x121d2b);
    for (const side of SIDES) {
      prop(lane + side * 3.7, .018, 0, 1.35, .085, 120, 0x273646);
      prop(0, .022, lane + side * 3.7, 120, .084, 1.35, 0x293b48);
    }
    prop(0, .025, lane, 120, .02, 6, 0x132031);
    for (let offset = -57; offset <= 57; offset += 6) {
      if (Math.abs((offset + 45) % 30) < 5) continue;
      prop(lane, .032, offset, .09, .012, 2.5, 0x495769);
      prop(offset, .045, lane, 2.5, .012, .09, 0x495769);
    }
    for (let junction = -45; junction <= 45; junction += 30) {
      for (let i = -2; i <= 2; i++) {
        prop(lane + i * .8, .046, junction + 3.8, .43, .012, 1.5, 0x6e7f83);
        prop(lane - 3.8, .048, junction + i * .8, 1.5, .012, .43, 0x6e7f83);
      }
      lamp(lane + 5, junction - 5);
    }
  }
  lamp(-11, -8);
  lamp(12, 7);
  // 路边招牌及纵向湿地反光共用已有批次。
  for (const side of SIDES) {
    const ink = side < 0 ? 0x32e3ee : 0xff4d9e;
    for (let z = -20; z <= 4; z += 12) {
      const x = side * (8 + Math.abs(z % 5));
      prop(x, 1.1, z, .19, 2.2, .19, 0x28364b);
      prop(x, 2.45, z, .48, .7, 2.65, 0x182235);
      prop(x - side * .25, 2.46, z, .055, .24, 2.29, ink);
      pool(x - side * 2.1, z + 1.6, 5.8, ink, 14);
    }
  }
  for (const side of SIDES) {
    for (let i = -2; i <= 2; i++) {
      prop(i * .64, .013, side * 10.8, .34, .012, 1.24, 0x596b72);
    }
    prop(side * 10.9, .015, 0, .12, .015, 9, 0x3a596b);
  }
  const blocks = [0x243144, 0x29364b, 0x1d2b41, 0x333c54];
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 12; i++) {
      const along = -55 + i * 10;
      const outward = 64 + random() * 2;
      const h = 3.8 + random() * 7;
      const w = 6.5 + random() * 2.8;
      const yaw = side * Math.PI / 2;
      const co = Math.round(Math.cos(yaw)), si = Math.round(Math.sin(yaw));
      const x = along * co + outward * si, z = outward * co - along * si;
      const palette = blocks[(side + i) % blocks.length];
      const forward = (distance, offset, y, w, h, depth, value) =>
        prop(x - distance * si + offset * co, y, z - distance * co - offset * si, w, h, depth, value, yaw);
      forward(0, 0, h / 2, w, h, 6.6, palette);
      forward(0, 0, h + .05, w + .32, .22, 6.85, 0x3d4e62);
      forward(-.9, .8, h + .35, 2.2, .48, 1.4, 0x243449);
      forward(3.43, 0, .12, w + 1, .22, 2.1, 0x344053);
      for (let j = 0; j < 8; j++) {
        forward(3.34, (j % 4 - 1.5) * 1.35, h * (j < 4 ? .35 : .66), .64, .45, .09,
          random() > .31 ? 0xffba70 : 0x192337);
      }
      const ink = i % 2 ? CYAN : PINK;
      forward(2.4, 0, h + .57, 3.8, .8, .26, 0x2a334c);
      forward(2.57, 0, h + .61, 3.35, .4, .09, ink);
      if (i % 3 === 0) signPositions.push([x - 2.65 * si, h + .61, z - 2.65 * co, yaw, ink]);
      pool(x - 6.2 * si, z - 6.2 * co, 12.6, i % 3 === 0 ? 0x754058 : i % 3 === 1 ? 0x366274 : 0x997648);
    }
    const yaw = side * Math.PI / 2;
    prop(Math.sin(yaw) * 60.25, .03, Math.cos(yaw) * 60.25, 120, .07, .25, 0x9b7456, yaw);
  }
  update(city, props);
  update(pools, lights);
  signPositions.forEach(([x, y, z, yaw, ink], i) => {
    matrix(signs, i, x, y, z, 2.75, .12, .12, yaw);
    color(signs, i, ink);
  });
  update(signs, signPositions.length);
  let signTick = -1;
  const night = dressNight('orbit-blades', { renderer, scene, camera, hide: [floor, city, signs, pools], high });

  const knives = batch(own(bladeGeometry(Boolean(winter))), own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })),
    MAX_DROPS * 3 + (MAX_AI + 1) * MAX_KNIVES, true);
  winter?.onDisable(() => { knives.geometry = own(bladeGeometry(false)); });
  const sparks = batch(cubes, basic, FX_LIMIT, true);
  const glints = batch(glowPlane, glow, MAX_DROPS + MAX_AI + 1, true);
  const botGeometry = own(new CylinderGeometry(1, 1, .42, 10).rotateX(Math.PI / 2));
  const bots = batch(botGeometry, basic, MAX_AI, true);
  const blockBots = batch(cubes, basic, MAX_AI, true);
  const trail = batch(glowPlane, glow, (MAX_AI + 1) * MAX_KNIVES * 2, true);
  const rain = batch(cubes, basic, 52, true);
  const echoes = batch(botGeometry, own(new MeshBasicMaterial({ transparent: true, opacity: .31,
    depthWrite: false, blending: AdditiveBlending })), 8, true);
  const beamMaterial = own(new MeshBasicMaterial({ transparent: true, opacity: .22,
    blending: AdditiveBlending, depthWrite: false }));
  const beams = batch(cubes, beamMaterial, MAX_DROPS, true);
  const speedLines = batch(glowPlane, glow, 16, true);
  const shockWaves = batch(own(new RingGeometry(.92, 1, 28).rotateX(-Math.PI / 2)),
    own(new MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false, blending: AdditiveBlending })),
    24, true);
  const groundRings = batch(own(new RingGeometry(.86, 1, 16).rotateX(-Math.PI / 2)), basic, MAX_DROPS + 1, true);
  const details = batch(cubes, basic, MAX_AI * 6 + MAX_DROPS, true);
  const halos = batch(own(new RingGeometry(.92, 1, 24).rotateX(-Math.PI / 2)), basic, MAX_AI + 1, true);

  const teacherMotion = { speed: 0 };
  const teacher = createUTeacher({ facing: 'camera-up', scale: 1.28 });
  // 提前生成受击币面，首场碰撞时直接复用贴图。
  teacher.setMood('hurt');
  teacher.setMood('idle');
  scene.add(teacher.group);
  const dust = Array.from({ length: FX_LIMIT }, () => ({ life: 0 }));
  const popups = Array.from({ length: 18 }, () => ({ life: 0 }));
  const playerPopups = Array.from({ length: 3 }, () => ({ life: 0 }));
  const arrowPool = Array.from({ length: MAX_AI }, () => ({}));
  const edgeArrows = [];
  const drawnArrows = [];
  const nameCache = Array.from({ length: MAX_AI + 1 }, () => ({}));
  const flashes = Array.from({ length: 24 }, () => ({ life: 0 }));
  const flashPool = batch(glowPlane, glow, flashes.length, true);
  let dustAt = 0, popupAt = 0, playerPopupAt = 0, flashAt = 0, shake = 0;
  let hurt = 0, pickupPulse = 0, dashTrail = 0;
  const echoPoints = Array.from({ length: 8 }, () => ({ x: 0, z: 0, life: 0 }));
  let echoAt = 0, echoDelay = 0;

  function addFlash(x, z, life, value, ring = false) {
    const flash = flashes[flashAt++ % flashes.length];
    flash.x = x;
    flash.z = z;
    flash.life = flash.duration = life;
    flash.value = value;
    flash.ring = ring;
  }

  function impact(type, x, z, count, mine, reduced) {
    let intensity = 0, value = GOLD;
    if (type === 'burst' || type === 'over') {
      addFlash(x, z, .32, type === 'over' ? PINK : GOLD, true);
      intensity = reduced ? 14 : Math.min(76, 24 + count * 3);
      value = type === 'over' ? PINK : GOLD;
      if (!reduced && (mine || type === 'over')) shake = .22;
    } else if (type === 'clash') {
      intensity = reduced ? 4 : 19;
      addFlash(x, z, .27, 0x8ffbf5, true);
      value = 0xffefbe;
      if (mine && !reduced) shake = Math.max(shake, .09);
    } else if (type === 'pickup' || type === 'dash') {
      intensity = type === 'pickup' ? 5 : 14;
      value = type === 'pickup' ? GOLD : CYAN;
      if (type === 'pickup') pickupPulse = .26;
      else dashTrail = .22;
    }
    for (let i = 0; i < intensity; i++) {
      const particle = dust[dustAt++ % dust.length];
      const angle = random() * TAU, speed = 2 + random() * (type === 'burst' ? 14 : 9);
      particle.x = x;
      particle.z = z;
      particle.y = .18 + random() * 1.65;
      particle.vx = Math.cos(angle) * speed;
      particle.vz = Math.sin(angle) * speed;
      particle.vy = 2 + random() * 7;
      particle.life = .2 + random() * .5;
      particle.color = type === 'burst' ? BURST_COLORS[i % BURST_COLORS.length] : value;
    }
    if (type === 'pickup' || (type === 'clash' && mine)) {
      const item = popups[popupAt++ % popups.length];
      item.x = x;
      item.z = z;
      item.life = .74;
      item.text = type === 'pickup' ? '+' + count : '−1';
      item.color = type === 'clash' ? '#ff99b5' : '#ffe1a5';
    }
    if (type === 'over') {
      hurt = .38;
      teacher.setMood('hurt');
      addFlash(x, z, .12, 0xf68c93);
    }
  }

  function playerPopup(text) {
    const item = playerPopups[playerPopupAt++ % playerPopups.length];
    item.text = text;
    item.life = 1.25;
  }

  function drawPlayerPopups(player, x, z, dt, reduced) {
    const visible = player.active && screen(x, 3.9, z - .65);
    const px = (projected.x + 1) * width / 2;
    const py = (1 - projected.y) * height / 2 - 23;
    if (visible) {
      pen.font = '800 15px sans-serif';
      pen.lineWidth = 4;
      pen.strokeStyle = '#0b1321';
      pen.fillStyle = '#ffe1a5';
    }
    for (let i = 0; i < Math.min(playerPopupAt, playerPopups.length); i++) {
      const item = playerPopups[(playerPopupAt - 1 - i) % playerPopups.length];
      item.life -= dt;
      if (!visible || item.life <= 0) continue;
      const y = py - i * 19 - (reduced ? 0 : (1.25 - item.life) * 8);
      pen.globalAlpha = Math.min(1, item.life * 4);
      pen.strokeText(item.text, px, y);
      pen.fillText(item.text, px, y);
    }
    pen.globalAlpha = 1;
  }

  function drawEdgeArrows(actors, player, playerX, playerZ, alpha) {
    edgeArrows.length = drawnArrows.length = 0;
    for (const actor of actors) {
      if (!actor.active || actor === player || actor.knives === player.knives) continue;
      const ax = lerp(actor.prevX, actor.x, alpha), az = lerp(actor.prevZ, actor.z, alpha);
      const dx = ax - playerX, dz = az - playerZ;
      const distance = Math.hypot(dx, dz);
      if (distance > 32) continue;
      const closing = dx * (actor.vx - player.vx) + dz * (actor.vz - player.vz);
      screen(ax, 1, az);
      const value = edgeRivalColor(actor.knives, player.knives, distance, closing, projected.x, projected.y);
      if (!value) continue;
      const x = projected.x * width / 2, y = -projected.y * height / 2;
      const fit = Math.max(Math.abs(x) / (width / 2 - 12), Math.abs(y) / (height / 2 - 12));
      const arrow = arrowPool[edgeArrows.length];
      arrow.x = width / 2 + x / fit;
      arrow.y = height / 2 + y / fit;
      arrow.angle = Math.atan2(y, x);
      arrow.distance = distance;
      arrow.value = value;
      edgeArrows.push(arrow);
    }
    edgeArrows.sort(byDistance);
    for (const arrow of edgeArrows) {
      let overlap = false;
      for (const other of drawnArrows) {
        if ((arrow.x - other.x) ** 2 + (arrow.y - other.y) ** 2 < 400) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      drawnArrows.push(arrow);
      pen.save();
      pen.translate(arrow.x, arrow.y);
      pen.rotate(arrow.angle);
      pen.beginPath();
      pen.moveTo(9, 0);
      pen.lineTo(-6, 7);
      pen.lineTo(-3, 0);
      pen.lineTo(-6, -7);
      pen.closePath();
      pen.lineJoin = 'round';
      pen.lineWidth = 3;
      pen.strokeStyle = '#0b1321';
      pen.fillStyle = arrow.value;
      pen.stroke();
      pen.fill();
      pen.restore();
    }
  }

  function resize() {
    width = Math.max(1, root.clientWidth);
    height = Math.max(1, root.clientHeight);
    scale = Math.min(high ? 1.25 : 1, window.devicePixelRatio || 1);
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height, false);
    labels.width = Math.round(width * scale);
    labels.height = Math.round(height * scale);
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    camera.aspect = width / height;
    baseFov = camera.aspect < 1.2 ? 42 : 34;
    camera.fov = baseFov + dashFov;
    camera.updateProjectionMatrix();
    onResize();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();

  function screen(x, y, z) {
    projected.set(x, y, z).project(camera);
    return projected.z < 1 && projected.x > -1.08 && projected.x < 1.08 && projected.y > -1.08 && projected.y < 1.08;
  }

  function label(x, y, z, text, value, name) {
    if (!screen(x, y, z)) return;
    const px = (projected.x + 1) * width * .5, py = (1 - projected.y) * height * .5;
    if (name) {
      const len = name.width ??= pen.measureText(text).width;
      pen.fillStyle = '#0b1321dc';
      pen.fillRect(px - len * .5 - 7, py - 11, len + 14, 22);
      pen.fillStyle = value;
      pen.fillRect(px - len * .5 - 7, py + 9, len + 14, 2);
    }
    pen.fillStyle = value;
    pen.fillText(text, px, py + 1);
  }

  function draw(game, names, dt, time, reduced, alpha, defeat) {
    const { actors, player } = game;
    const playerX = lerp(player.prevX, player.x, alpha), playerZ = lerp(player.prevZ, player.z, alpha);
    const aimX = playerX + player.vx * (reduced ? 0 : .16);
    const aimZ = playerZ + player.vz * (reduced ? 0 : .16);
    const follow = initialized ? 1 - Math.exp(-dt * 9) : 1;
    followX += (aimX - followX) * follow;
    followZ += (aimZ - followZ) * follow;
    const targetZoom = reduced ? 1 : cameraZoom(player.knives);
    zoom += (targetZoom - zoom) * follow;
    initialized = true;
    shake = Math.max(0, shake - dt);
    const jitter = reduced ? 0 : shake * Math.sin(time * 82) * 1.9;
    const distance = CAMERA_DISTANCE * zoom * (1 - (reduced ? 0 : .32 * defeat));
    camera.position.set(followX + jitter, distance * Math.sin(CAMERA_TILT), followZ + distance * Math.cos(CAMERA_TILT));
    camera.lookAt(followX, 0, followZ);
    const wantedFov = reduced ? 0 : 4.2 * Math.min(1, dashTrail / .13);
    dashFov = lerp(dashFov, wantedFov, 1 - Math.exp(-dt * 22));
    if (Math.abs(camera.fov - baseFov - dashFov) > .02) {
      camera.fov = baseFov + dashFov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    teacher.group.position.set(playerX, 0, playerZ);
    teacher.group.visible = player.active || defeat > 0;
    teacherMotion.speed = defeat ? 0 : Math.hypot(player.vx, player.vz) / 11;
    teacher.update(dt, teacherMotion);
    if (hurt > 0 && (hurt -= dt) <= 0) teacher.setMood('idle');
    pickupPulse = Math.max(0, pickupPulse - dt);
    dashTrail = Math.max(0, dashTrail - dt);
    if (dashTrail > 0 && !reduced && (echoDelay -= dt) <= 0) {
      echoDelay = .031;
      const echo = echoPoints[echoAt++ % echoPoints.length];
      echo.x = playerX;
      echo.z = playerZ;
      echo.life = .28;
    }
    screen(playerX, 2.40, playerZ - .75);
    const playerTop = projected.y;
    screen(playerX, .08, playerZ + .3);
    playerHeight = Math.round((playerTop - projected.y) * height * .5);
    const maxX = distance * .43 * camera.aspect + 9, maxZ = distance * .61 + 8;
    let blades = 0, bodyCount = 0, blockCount = 0, detailCount = 0, sparkCount = 0, glintCount = 0, ringCount = 0;
    let trails = 0, beamCount = 0, groundCount = 0, echoCount = 0;
    pen.clearRect(0, 0, width, height);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = '800 10px ui-monospace, monospace';
    for (let i = 0; i < game.dropCount; i++) {
      const item = game.drops[i];
      const wait = lerp(item.prevWait, item.wait, alpha);
      const dropHeight = lerp(item.prevHeight, item.height, alpha);
      const scatterTime = item.scatter ? Math.max(0, .32 - wait + defeat * .27) : 0;
      const x = lerp(item.prevX, item.x, alpha) + (defeat && item.scatter ? item.vx * defeat * .19 : 0);
      const z = lerp(item.prevZ, item.z, alpha) + (defeat && item.scatter ? item.vz * defeat * .19 : 0);
      if (Math.abs(x - followX) > maxX || Math.abs(z - followZ) > maxZ) continue;
      const lift = Math.max(0, scatterTime * (4.4 - 13.75 * scatterTime));
      const y = .17 + dropHeight + lift + (item.owner ? .48 : 0);
      const bundled = item.count > 1;
      const size = bundled ? .83 : .92;
      const angle = x * .42 + z * .83 + (reduced ? 0 : Math.max(0, wait) * 8);
      if (bundled) {
        const co = Math.cos(angle), si = Math.sin(angle);
        for (let blade = 0; blade < Math.min(item.count, 3); blade++) {
          const side = blade === 2 ? 0 : blade * 2 - 1;
          matrix(knives, blades, x + side * .17 * co, y + blade * .03, z - side * .17 * si,
            size, size, size, angle - side * .57);
          color(knives, blades++, blade === 0 ? 0xbfcbd6 : 0xfff6e5);
        }
        matrix(details, detailCount, x + .16 * si, y + .16, z + .16 * co, .48, .09, .15, angle);
        color(details, detailCount++, 0x584954);
        if (y < 1.5 && screen(x, y, z)) {
          const badge = String(item.count);
          const px = (projected.x + 1) * width * .5 + 13, py = (1 - projected.y) * height * .5 + 5;
          const badgeWidth = badge.length * 6 + 6;
          pen.fillStyle = '#151d2c';
          pen.fillRect(px - badgeWidth * .5, py - 6, badgeWidth, 12);
          pen.fillStyle = '#ffe3aa';
          pen.fillText(badge, px, py);
        }
      } else {
        matrix(knives, blades, x, y, z, size, size, size, angle, y > 1 ? .76 : 0);
        color(knives, blades++, 0xfff6e5);
      }
      const glowSize = bundled ? 2.65 : 1.75;
      matrix(glints, glintCount, x, .084, z, glowSize, 1, glowSize);
      color(glints, glintCount++, item.falling && wait > -.24 ? 0x4fc7ca : bundled ? 0x95642d : 0x8a572a);
      if (item.owner) continue;
      const ring = bundled ? .74 : .5;
      matrix(groundRings, groundCount, x, .09, z, ring, 1, ring);
      color(groundRings, groundCount++, bundled ? 0x8e693e : 0x805f38);
      if (item.falling && wait > -.24) {
        const beam = Math.max(.86, dropHeight);
        matrix(beams, beamCount, x, beam / 2, z, .17, beam, .17);
        color(beams, beamCount++, CYAN);
      }
    }
    for (const actor of actors) {
      if (!actor.active) continue;
      const ax = lerp(actor.prevX, actor.x, alpha), az = lerp(actor.prevZ, actor.z, alpha);
      if (Math.abs(ax - followX) > maxX || Math.abs(az - followZ) > maxZ) continue;
      const isPlayer = actor.id === 0;
      const value = isPlayer ? PLAYER_COLORS[bladeTier(actor.knives)] : AI_COLORS[(actor.id - 1) % AI_COLORS.length];
      const rings = bladeRing(actor.knives);
      const pulse = isPlayer && !reduced ? 1 + pickupPulse * .73 : 1;
      if (rings.length === 1) {
        const span = rings[0].radius * pulse;
        matrix(halos, ringCount, ax, .075, az, span, 1, span);
        halos.setColorAt(ringCount++, tint.setHex(isPlayer ? value : 0x465469)
          .multiplyScalar(isPlayer ? Math.min(1, .46 + actor.knives * .015 + pickupPulse) : 1));
      }
      matrix(glints, glintCount, ax, .024, az, isPlayer ? 7.5 : 4.2, 1, isPlayer ? 7.5 : 4.2);
      glints.setColorAt(glintCount++, tint.setHex(value).multiplyScalar(isPlayer ? .3 + .01 * actor.knives : .65));
      if (!isPlayer) {
        const y = 1 + (reduced ? 0 : Math.sin(time * 6 + actor.id) * .1);
        if (actor.id % 2) {
          matrix(bots, bodyCount, ax, y, az, .94, .93, .9, 0, 0, -.53);
          color(bots, bodyCount++, value);
        } else {
          matrix(blockBots, blockCount, ax, y, az, 1.55, 1.58, .69, 0, .12, -.53);
          color(blockBots, blockCount++, value);
        }
        for (const side of SIDES) {
          matrix(details, detailCount, ax + side * .79, y - .25, az + .14, .25, .29, .3, 0, side * .34);
          color(details, detailCount++, value);
          matrix(details, detailCount, ax + side * .35, y - .75, az + .24, .32, .29, .37);
          color(details, detailCount++, 0x37435d);
          matrix(details, detailCount, ax + side * .26, y + .2, az + .37, .16, .16, .09);
          color(details, detailCount++, 0x172645);
        }
      }
      const fontSize = isPlayer && !reduced ? Math.round(14 + pickupPulse * 24) : 14;
      pen.font = '800 ' + fontSize + 'px ui-monospace, monospace';
      const name = nameCache[actor.id];
      if (name.base !== names[actor.id] || name.knives !== actor.knives || name.fontSize !== fontSize) {
        name.base = names[actor.id];
        name.knives = actor.knives;
        name.fontSize = fontSize;
        name.text = name.base + '  ◆ ' + name.knives;
        name.width = undefined;
      }
      label(ax, isPlayer ? 3.9 : 2.55, az - (isPlayer ? .65 : 0), name.text,
        isPlayer ? '#d1fffa' : rivalLabelColor(actor.knives, player.knives), name);
      if (isPlayer) {
        const charge = 1 - game.cooldown / DASH_COOLDOWN;
        matrix(groundRings, groundCount, ax, .048, az, 1.42, 1, 1.42);
        color(groundRings, groundCount++, charge >= 1 ? 0x57c2b7 : 0x3c556c);
      }
      const orbitAngle = renderAngle(actor, alpha);
      const brightness = Math.min(1.25, .53 + actor.knives * .027);
      for (const ring of rings) {
        const { radius, spacing, offset, trailSegments, trailAngle, trailLength, trailBrightness } = ring;
        const size = ring.size * (isPlayer ? 1.01 : .89);
        const trailInk = brightness * trailBrightness;
        for (let i = 0; i < ring.count; i++) {
          const angle = orbitAngle + offset + i * spacing;
          const x = ax + Math.cos(angle) * radius, z = az + Math.sin(angle) * radius;
          matrix(knives, blades, x, isPlayer ? .84 : .72, z, size, size, size, -angle);
          color(knives, blades++, value);
          if (reduced) continue;
          for (let segment = 1; segment <= trailSegments; segment++) {
            const trailing = angle - segment * trailAngle;
            matrix(trail, trails, ax + Math.cos(trailing) * radius, isPlayer ? .81 : .69,
              az + Math.sin(trailing) * radius, (segment === 1 ? .64 : .48) * ring.size, 1, trailLength, -trailing);
            trail.setColorAt(trails++, tint.setHex(value).multiplyScalar(trailInk * (segment === 1 ? 1 : .43)));
          }
        }
      }
    }
    for (const echo of echoPoints) {
      if (echo.life <= 0) continue;
      echo.life -= dt;
      const size = Math.max(.03, echo.life * 3.7);
      matrix(echoes, echoCount, echo.x, 1.2, echo.z, size, size, size, 0, 0, -.65);
      color(echoes, echoCount++, echo.life > .14 ? 0x54ddeb : 0x3084ae);
    }
    let speedCount = 0;
    if (!reduced && dashTrail > 0) {
      const yaw = Math.atan2(player.vx, player.vz), co = Math.cos(yaw), si = Math.sin(yaw);
      for (let i = 0; i < 16; i++) {
        const side = (i % 4 - 1.5) * 1.23;
        const back = 1.3 + (i >> 2) * 2 + i % 3 * .37;
        matrix(speedLines, speedCount, playerX + side * co - back * si, .12,
          playerZ - side * si - back * co, .23, 1, 2.4 + (i % 3) * .98, yaw);
        speedLines.setColorAt(speedCount++, tint.setHex(i % 3 ? CYAN : 0xc6ffff).multiplyScalar(dashTrail / .22));
      }
    }
    update(speedLines, speedCount);
    let rainCount = 0;
    if (!reduced) {
      for (let i = 0; i < 52; i++) {
        const y = ((i * 2.37 - time * 6) % 10 + 10) % 10;
        const x = Math.floor(followX / 17) * 17 + ((i * 17.29) % 58) - 25 + y * .12;
        const z = Math.floor(followZ / 17) * 17 + ((i * 11.37) % 50) - 23;
        matrix(rain, rainCount, x, y, z, .024, .36 + y * .04, .024, 0, -.13);
        color(rain, rainCount++, i % 4 ? 0x395d76 : 0x875772);
      }
    }
    const tick = reduced ? 0 : Math.floor(time * 4);
    if (tick !== signTick) {
      signTick = tick;
      signPositions.forEach(([, , , , ink], i) => color(signs, i, (tick + i * 7) % 13 === 0 ? ink : 0xffe5c9));
      signs.instanceColor.needsUpdate = true;
    }
    for (const particle of dust) {
      if (particle.life <= 0) continue;
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.z += particle.vz * dt;
      particle.y = Math.max(.09, particle.y + particle.vy * dt);
      particle.vy -= dt * 22;
      const size = Math.max(.03, particle.life * .48);
      matrix(sparks, sparkCount, particle.x, particle.y, particle.z, size, size, size * 2, time * 6);
      color(sparks, sparkCount++, particle.color);
    }
    let flashCount = 0, waveCount = 0;
    for (const flash of flashes) {
      if (flash.life <= 0) continue;
      flash.life = Math.max(0, flash.life - dt);
      const remaining = flash.life / flash.duration;
      if (flash.ring) {
        const span = 1.2 + (reduced ? .8 : (1 - remaining) * 4.8);
        matrix(shockWaves, waveCount, flash.x, .12, flash.z, span, 1, span);
        shockWaves.setColorAt(waveCount++, tint.setHex(flash.value).multiplyScalar(remaining));
      }
      const flare = flash.ring ? Math.max(0, 1 - (flash.duration - flash.life) / .105) : remaining;
      if (!flare) continue;
      const size = flash.ring ? 2 + flare * 3.5 : 3.7;
      matrix(flashPool, flashCount, flash.x, .17, flash.z, size, 1, size);
      flashPool.setColorAt(flashCount++, tint.setHex(flash.ring ? 0xffffff : flash.value).multiplyScalar(flare));
    }
    update(flashPool, flashCount);
    update(shockWaves, waveCount);
    for (const item of popups) {
      if (item.life <= 0) continue;
      item.life -= dt;
      pen.globalAlpha = Math.max(0, Math.min(1, item.life * 3));
      pen.font = '800 17px ui-monospace, monospace';
      label(item.x, 3.6 + (reduced ? 0 : (.74 - item.life) * 4), item.z, item.text, item.color);
    }
    pen.globalAlpha = 1;
    if (game.phase === 'playing') {
      drawPlayerPopups(player, playerX, playerZ, dt, reduced);
      drawEdgeArrows(actors, player, playerX, playerZ, alpha);
    }
    update(knives, blades);
    update(sparks, sparkCount);
    update(glints, glintCount);
    update(bots, bodyCount);
    update(blockBots, blockCount);
    update(trail, trails);
    update(beams, beamCount);
    update(echoes, echoCount);
    update(rain, rainCount);
    update(groundRings, groundCount);
    update(details, detailCount);
    update(halos, ringCount);
    night.update({ time, ice: Boolean(winter?.enabled?.()) });
    renderer.render(scene, camera);
  }

  function reset() {
    initialized = false;
    shake = hurt = pickupPulse = dashTrail = dashFov = echoDelay = 0;
    teacher.setMood('idle');
    for (const echo of echoPoints) echo.life = 0;
    for (const item of dust) item.life = 0;
    for (const item of popups) item.life = 0;
    playerPopupAt = 0;
    for (const item of playerPopups) item.life = 0;
    for (const item of flashes) item.life = 0;
  }

  function dispose() {
    night.dispose();
    observer.disconnect();
    teacher.dispose();
    scene.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
    for (const asset of assets) asset.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    stage.remove();
  }

  function worldToClient(x, z, out = {}, clamp = true) {
    screen(x, 0, z);
    // 自然局测试限制指针在画布内，操控使用未经截断的玩家屏幕位置。
    const fit = clamp ? Math.max(1, Math.abs(projected.x) / .92, Math.abs(projected.y) / .9) : 1;
    const rect = stage.getBoundingClientRect();
    out.x = rect.left + (projected.x / fit + 1) * width / 2;
    out.y = rect.top + (1 - projected.y / fit) * height / 2;
    return out;
  }

  function visibleRivals(actors) {
    return actors.filter(actor => actor.id && actor.active && screen(actor.x, 1, actor.z)
      && Math.max(Math.abs(projected.x), Math.abs(projected.y)) <= 1).length;
  }

  return { draw, worldToClient, impact, playerPopup, visibleRivals, reset, dispose, stats: () => ({ calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles, knives: knives.count, playerHeight, night: night.active }) };
}
