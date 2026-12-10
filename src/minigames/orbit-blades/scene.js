import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry,
  Float32BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera,
  Plane, PlaneGeometry, Raycaster, RingGeometry, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { createUTeacher } from '../shared/u-teacher.js';
import { CAMERA_DISTANCE, CAMERA_TILT, cameraZoom, DASH_COOLDOWN, EDGE, MAX_AI, MAX_DROPS, MAX_KNIVES, orbitRadius, seeded } from './core.js';
import { edgeRivalColor, rivalLabelColor } from './feedback.js';

const GOLD = 0xffcb74, CYAN = 0x77efdf, PINK = 0xff81ae;
const AI_COLORS = [0x87e7cb, 0xf581ab, 0x9aaaff, 0xf1a76c, 0xb5db79, 0xaa8ade];
const TAU = Math.PI * 2;
const FX_LIMIT = 512;

function bladeGeometry() {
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

export function createScene(root, labels, high, onResize) {
  const renderer = new WebGLRenderer({ antialias: high, alpha: false, powerPreference: 'high-performance' });
  const scene = new Scene();
  scene.background = new Color(0x080e1d);
  const camera = new PerspectiveCamera(34, 1, .1, 180);
  const ray = new Raycaster(), plane = new Plane(new Vector3(0, 1, 0));
  const ndc = new Vector2(), projected = new Vector3(), point = new Vector3();
  const dummy = new Object3D(), tint = new Color();
  const assets = new Set();
  const own = asset => { assets.add(asset); return asset; };
  const stage = renderer.domElement;
  stage.className = 'orbit-world';
  stage.setAttribute('aria-hidden', 'true');
  root.prepend(stage);
  const pen = labels.getContext('2d');
  let width = 1, height = 1, scale = 1, followX = 0, followZ = 0, initialized = false;
  let zoom = 1, playerHeight = 0;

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
    mesh.count = 0;
    if (dynamic) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    }
    scene.add(mesh);
    return mesh;
  }

  function update(mesh, count, colored = true) {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (colored && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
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
  const pools = batch(glowPlane, glow, 72);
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
  function pool(x, z, size, value) {
    matrix(pools, lights, x, .015, z, size, 1, size);
    color(pools, lights++, value);
  }
  const random = seeded(0x2681);
  for (let lane = -45; lane <= 45; lane += 30) {
    prop(lane, 0, 0, 6, .038, 120, 0x121d2b);
    for (const side of [-1, 1]) {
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
  for (const side of [-1, 1]) {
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

  const knives = batch(own(bladeGeometry()), own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })),
    MAX_DROPS * 3 + (MAX_AI + 1) * MAX_KNIVES, true);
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
  const groundRings = batch(own(new RingGeometry(.86, 1, 16).rotateX(-Math.PI / 2)), basic, MAX_DROPS + 1, true);
  const botFaces = batch(cubes, basic, MAX_AI * 6, true);
  const halos = batch(own(new RingGeometry(.92, 1, 24).rotateX(-Math.PI / 2)), basic, MAX_AI + 1, true);

  const teacher = createUTeacher({ facing: 'camera-up', scale: 1.28 });
  scene.add(teacher.group);
  const dust = Array.from({ length: FX_LIMIT }, () => ({ life: 0 }));
  const popups = Array.from({ length: 18 }, () => ({ life: 0 }));
  const playerPopups = [];
  const edgeArrows = [];
  const drawnArrows = [];
  const flashes = Array.from({ length: 24 }, () => ({ life: 0 }));
  const flashPool = batch(glowPlane, glow, flashes.length, true);
  let dustAt = 0, popupAt = 0, flashAt = 0, shake = 0;
  let hurt = 0, pickupPulse = 0, dashTrail = 0;
  const echoPoints = Array.from({ length: 8 }, () => ({ x: 0, z: 0, life: 0 }));
  let echoAt = 0, echoDelay = 0;

  function addFlash(x, z, life, value) {
    const flash = flashes[flashAt++ % flashes.length];
    Object.assign(flash, { x, z, life, duration: life, value });
  }

  function impact(type, x, z, count, mine, reduced) {
    let intensity = 0, value = GOLD;
    if (type === 'burst' || type === 'over') {
      addFlash(x, z, .24, type === 'over' ? PINK : GOLD);
      intensity = reduced ? 14 : Math.min(76, 24 + count * 3);
      value = type === 'over' ? PINK : GOLD;
      if (!reduced && (mine || type === 'over')) shake = .22;
    } else if (type === 'clash') {
      intensity = reduced ? 4 : 19;
      if (!reduced) addFlash(x, z, .14, 0xffb572);
      value = 0xffefbe;
      if (mine && !reduced) shake = Math.max(shake, .065);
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
      particle.color = value;
    }
    if (type === 'pickup' || (type === 'clash' && mine)) {
      const item = popups[popupAt++ % popups.length];
      item.x = x;
      item.z = z;
      item.life = .74;
      item.text = type === 'pickup' ? '+' + count : '−1';
      item.color = type === 'clash' ? '#ff99b5' : '#ffe1a5';
    }
    if (type === 'warning' || type === 'over') {
      hurt = .38;
      teacher.setMood('hurt');
      addFlash(x, z, .12, 0xf68c93);
    }
  }

  function playerPopup(text) {
    if (playerPopups.length === 3) playerPopups.shift();
    playerPopups.push({ text, life: 1.25 });
  }

  function drawPlayerPopups(player, dt, reduced) {
    if (!player.active || !screen(player.x, 3.9, player.z - .65)) return;
    const x = (projected.x + 1) * width / 2;
    const y = (1 - projected.y) * height / 2 - 23;
    pen.font = '800 15px sans-serif';
    pen.lineWidth = 4;
    pen.strokeStyle = '#0b1321';
    pen.fillStyle = '#ffe1a5';
    for (let i = playerPopups.length - 1; i >= 0; i--) {
      const item = playerPopups[i];
      item.life -= dt;
      if (item.life <= 0) {
        playerPopups.splice(i, 1);
        continue;
      }
      const py = y - (playerPopups.length - 1 - i) * 19 - (reduced ? 0 : (1.25 - item.life) * 8);
      pen.globalAlpha = Math.min(1, item.life * 4);
      pen.strokeText(item.text, x, py);
      pen.fillText(item.text, x, py);
    }
    pen.globalAlpha = 1;
  }

  function drawEdgeArrows(actors, player) {
    edgeArrows.length = drawnArrows.length = 0;
    for (const actor of actors) {
      if (!actor.active || actor === player || actor.knives === player.knives) continue;
      const dx = actor.x - player.x, dz = actor.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 32) continue;
      const closing = dx * (actor.vx - player.vx) + dz * (actor.vz - player.vz);
      screen(actor.x, 1, actor.z);
      const value = edgeRivalColor(actor.knives, player.knives, distance, closing, projected.x, projected.y);
      if (!value) continue;
      const x = projected.x * width / 2, y = -projected.y * height / 2;
      const fit = Math.max(Math.abs(x) / (width / 2 - 12), Math.abs(y) / (height / 2 - 12));
      edgeArrows.push({ x: width / 2 + x / fit, y: height / 2 + y / fit, angle: Math.atan2(y, x), distance, value });
    }
    edgeArrows.sort((a, b) => a.distance - b.distance);
    for (const arrow of edgeArrows) {
      if (drawnArrows.some(other => Math.hypot(arrow.x - other.x, arrow.y - other.y) < 20)) continue;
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
    camera.fov = camera.aspect < 1.2 ? 42 : 34;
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

  function label(x, y, z, text, value, bg = true) {
    if (!screen(x, y, z)) return;
    const px = (projected.x + 1) * width * .5, py = (1 - projected.y) * height * .5;
    const len = pen.measureText(text).width;
    if (bg) {
      pen.fillStyle = '#0b1321dc';
      pen.fillRect(px - len * .5 - 7, py - 11, len + 14, 22);
      pen.fillStyle = value;
      pen.fillRect(px - len * .5 - 7, py + 9, len + 14, 2);
    }
    pen.fillStyle = value;
    pen.fillText(text, px, py + 1);
  }

  function draw(game, names, dt, time, reduced, defeat = 0) {
    const { actors, player } = game;
    const aimX = player.x + player.vx * (reduced ? 0 : .16);
    const aimZ = player.z + player.vz * (reduced ? 0 : .16);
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
    camera.updateMatrixWorld();
    teacher.group.position.set(player.x, 0, player.z);
    teacher.group.visible = player.active || game.phase === 'intro' || defeat > 0;
    teacher.update(dt, { speed: defeat ? 0 : Math.hypot(player.vx, player.vz) / 11 });
    if (hurt > 0 && (hurt -= dt) <= 0) teacher.setMood('idle');
    pickupPulse = Math.max(0, pickupPulse - dt);
    dashTrail = Math.max(0, dashTrail - dt);
    if (dashTrail > 0 && !reduced && (echoDelay -= dt) <= 0) {
      echoDelay = .031;
      Object.assign(echoPoints[echoAt++ % echoPoints.length], { x: player.x, z: player.z, life: .28 });
    }
    screen(player.x, 2.40, player.z - .75);
    const playerTop = projected.y;
    screen(player.x, .08, player.z + .3);
    playerHeight = Math.round((playerTop - projected.y) * height * .5);
    const maxX = distance * .43 * camera.aspect + 9, maxZ = distance * .61 + 8;
    let blades = 0, bodyCount = 0, blockCount = 0, faceCount = 0, sparkCount = 0, glintCount = 0, ringCount = 0;
    let trails = 0, beamCount = 0, groundCount = 0, echoCount = 0;
    pen.clearRect(0, 0, width, height);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    for (const actor of actors) {
      if (!actor.active || Math.abs(actor.x - followX) > maxX || Math.abs(actor.z - followZ) > maxZ) continue;
      const isPlayer = actor.id === 0;
      const value = isPlayer ? GOLD : AI_COLORS[(actor.id - 1) % AI_COLORS.length];
      const radius = orbitRadius(actor.knives);
      const pulse = isPlayer && !reduced ? 1 + pickupPulse * .73 : 1;
      matrix(halos, ringCount, actor.x, .075, actor.z, radius * pulse, 1, radius * pulse);
      color(halos, ringCount++, isPlayer ? (pickupPulse > 0 ? GOLD : 0xa47543) : 0x465469);
      matrix(glints, glintCount, actor.x, .024, actor.z, isPlayer ? 7.5 : 4.2, 1, isPlayer ? 7.5 : 4.2);
      color(glints, glintCount++, isPlayer ? 0x95634b : value);
      if (!isPlayer) {
        const y = 1 + (reduced ? 0 : Math.sin(time * 6 + actor.id) * .1);
        if (actor.id % 2) {
          matrix(bots, bodyCount, actor.x, y, actor.z, .94, .93, .9, 0, 0, -.53);
          color(bots, bodyCount++, value);
        } else {
          matrix(blockBots, blockCount, actor.x, y, actor.z, 1.55, 1.58, .69, 0, .12, -.53);
          color(blockBots, blockCount++, value);
        }
        for (const side of [-1, 1]) {
          matrix(botFaces, faceCount, actor.x + side * .79, y - .25, actor.z + .14, .25, .29, .3, 0, side * .34);
          color(botFaces, faceCount++, value);
          matrix(botFaces, faceCount, actor.x + side * .35, y - .75, actor.z + .24, .32, .29, .37);
          color(botFaces, faceCount++, 0x37435d);
          matrix(botFaces, faceCount, actor.x + side * .26, y + .2, actor.z + .37, .16, .16, .09);
          color(botFaces, faceCount++, 0x172645);
        }
      }
      const fontSize = isPlayer && !reduced ? Math.round(14 + pickupPulse * 24) : 14;
      pen.font = '800 ' + fontSize + 'px ui-monospace, monospace';
      const name = names[actor.id] + '  ◆ ' + actor.knives;
      label(actor.x, isPlayer ? 3.9 : 2.55, actor.z - (isPlayer ? .65 : 0), name,
        isPlayer ? '#ffdf9a' : rivalLabelColor(actor.knives, player.knives));
      if (isPlayer) {
        const charge = 1 - game.cooldown / DASH_COOLDOWN;
        matrix(groundRings, groundCount, actor.x, .048, actor.z, 1.42, 1, 1.42);
        color(groundRings, groundCount++, charge >= 1 ? 0x57c2b7 : 0x3c556c);
      }
      for (let i = 0; i < actor.knives; i++) {
        const x = actor.bx[i], z = actor.bz[i];
        const angle = Math.atan2(z - actor.z, x - actor.x);
        const size = isPlayer ? 1.01 : .89;
        matrix(knives, blades, x, isPlayer ? .84 : .72, z, size, size, size, -angle);
        color(knives, blades++, isPlayer ? 0xffffff : value);
        if (reduced) continue;
        for (let segment = 1; segment <= 2; segment++) {
          const trailing = angle - segment * (.11 + .0015 * actor.knives);
          matrix(trail, trails, actor.x + Math.cos(trailing) * radius, .13,
            actor.z + Math.sin(trailing) * radius, .44, 1, .98, -trailing);
          color(trail, trails++, isPlayer ? (segment === 1 ? 0xe4a44e : 0x945023)
            : (segment === 1 ? value : 0x455478));
        }
      }
    }
    for (let i = 0; i < game.dropCount; i++) {
      const item = game.drops[i];
      const scatterTime = item.scatter ? Math.max(0, .32 - item.wait + defeat * .27) : 0;
      const x = item.x + (defeat && item.scatter ? item.vx * defeat * .19 : 0);
      const z = item.z + (defeat && item.scatter ? item.vz * defeat * .19 : 0);
      if (Math.abs(x - followX) > maxX || Math.abs(z - followZ) > maxZ) continue;
      const lift = Math.max(0, scatterTime * (4.4 - 13.75 * scatterTime));
      const y = .17 + item.height + lift + (item.owner ? .48 : 0);
      const size = item.count > 1 ? 1.38 : .92;
      const angle = x * .42 + z * .83 + (item.wait > 0 && !reduced ? time * 3 : 0);
      for (let blade = 0; blade < Math.min(item.count, 3); blade++) {
        const spread = blade - 1;
        matrix(knives, blades, x + (blade ? spread * .48 + .32 : 0), y + blade * .09, z,
          size, size, size, angle + blade * .83, y > 1 ? .76 : 0);
        color(knives, blades++, 0xfff6e5);
      }
      const glowSize = item.count > 1 ? 4.45 : 2.1;
      matrix(glints, glintCount, x, .084, z, glowSize, 1, glowSize);
      color(glints, glintCount++, item.falling && item.wait > -.24 ? 0x4fc7ca : item.count > 1 ? 0xe79e46 : 0xa56b2c);
      if (item.owner) continue;
      const ring = item.count > 1 ? 1.21 : .53;
      matrix(groundRings, groundCount, x, .09, z, ring, 1, ring);
      color(groundRings, groundCount++, item.count > 1 ? 0xe2a95c : 0x9c723a);
      if (item.falling && item.wait > -.24) {
        const beam = Math.max(.86, item.height);
        matrix(beams, beamCount, x, beam / 2, z, .17, beam, .17);
        color(beams, beamCount++, CYAN);
      }
    }
    for (const echo of echoPoints) {
      if (echo.life <= 0) continue;
      echo.life -= dt;
      const size = Math.max(.03, echo.life * 3.7);
      matrix(echoes, echoCount, echo.x, 1.2, echo.z, size, size, size, 0, 0, -.65);
      color(echoes, echoCount++, echo.life > .14 ? 0x54ddeb : 0x3084ae);
    }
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
    let flashCount = 0;
    for (const flash of flashes) {
      if (flash.life <= 0) continue;
      flash.life = Math.max(0, flash.life - dt);
      const size = 3.7 + (reduced ? 0 : (flash.duration - flash.life) * 16);
      matrix(flashPool, flashCount, flash.x, .1, flash.z, size, 1, size);
      flashPool.setColorAt(flashCount++, tint.setHex(flash.value).multiplyScalar(flash.life / flash.duration));
    }
    update(flashPool, flashCount);
    for (const item of popups) {
      if (item.life <= 0) continue;
      item.life -= dt;
      pen.globalAlpha = Math.max(0, Math.min(1, item.life * 3));
      pen.font = '800 17px ui-monospace, monospace';
      label(item.x, 3.6 + (reduced ? 0 : (.74 - item.life) * 4), item.z, item.text, item.color, false);
    }
    pen.globalAlpha = 1;
    if (game.phase === 'playing' || game.phase === 'practice') drawPlayerPopups(player, dt, reduced);
    if (game.phase === 'playing') drawEdgeArrows(actors, player);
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
    update(botFaces, faceCount);
    update(halos, ringCount);
    renderer.render(scene, camera);
  }

  function aimAt(clientX, clientY, out) {
    const rect = stage.getBoundingClientRect();
    ndc.set((clientX - rect.left) * 2 / width - 1, 1 - (clientY - rect.top) * 2 / height);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, point)) {
      out.x = point.x;
      out.z = point.z;
    }
  }

  function reset() {
    initialized = false;
    shake = hurt = pickupPulse = dashTrail = echoDelay = 0;
    teacher.setMood('idle');
    for (const echo of echoPoints) echo.life = 0;
    for (const item of dust) item.life = 0;
    for (const item of popups) item.life = 0;
    playerPopups.length = 0;
    for (const item of flashes) item.life = 0;
  }

  function dispose() {
    observer.disconnect();
    teacher.dispose();
    scene.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
    for (const asset of assets) asset.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    stage.remove();
  }

  function worldToClient(x, z) {
    // 限制测试指针在场景内部，保留移动方向。
    screen(x, 0, z);
    const fit = Math.max(1, Math.abs(projected.x) / .92, Math.abs(projected.y) / .9);
    const rect = stage.getBoundingClientRect();
    return { x: rect.left + (projected.x / fit + 1) * width / 2,
      y: rect.top + (1 - projected.y / fit) * height / 2 };
  }

  function visibleRivals(actors) {
    return actors.filter(actor => actor.id && actor.active && screen(actor.x, 1, actor.z)
      && Math.max(Math.abs(projected.x), Math.abs(projected.y)) <= 1).length;
  }

  return { draw, aimAt, worldToClient, impact, playerPopup, visibleRivals, reset, dispose, stats: () => ({ calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles, knives: knives.count, playerHeight }) };
}
