import { pickPoint, pickTarget } from '../interact.js';
import { blockRow } from './hud.js';
import * as THREE from 'three';
import { createAmbient, work } from '../ambient.js';
import { t } from '../../world/i18n-city.js';
import { batch, cube, disposeMarket, instance, lit, mesh, surface } from '../market-scene.js';
import { canvasTexture, createGlow, VENUE_GRADE } from '../scene-kit.js';
import { intervalText } from './hud.js';
import { dressCouncil } from './props.js';
import { proposerLabel, SEAT_LIMIT } from './rules.js';

const TAU = Math.PI * 2;
const FLIGHT_MS = 420;
const GOLD = '#ffc976';
const grade = { ...VENUE_GRADE, exposure: 1.04, bloom: [.34, .42, .88], vig: .34 };
const polar = (angle, radius, y) => new THREE.Vector3(Math.sin(angle) * radius, y, -Math.cos(angle) * radius);

function floorArt() {
  return canvasTexture(768, 768, (ctx, size) => {
    const middle = size / 2;
    const fade = ctx.createRadialGradient(middle, middle, 30, middle, middle, middle);
    fade.addColorStop(0, '#6b3e48');
    fade.addColorStop(.32, '#51313a');
    fade.addColorStop(.36, '#342d33');
    fade.addColorStop(.72, '#3a3038');
    fade.addColorStop(.76, '#2d3438');
    fade.addColorStop(1, '#24272e');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
    ctx.translate(middle, middle);
    for (const radius of [middle * .31, middle * .35, middle * .73, middle * .77, middle * .98]) {
      ctx.strokeStyle = '#c09b64a1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    for (let radius = 30; radius < middle; radius += 25) {
      ctx.strokeStyle = radius % 50 === 5 ? '#ba93545e' : '#b19a7b34';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 48; i++) {
      ctx.rotate(TAU / 48);
      ctx.beginPath();
      ctx.moveTo(43, 0);
      ctx.lineTo(middle, 0);
      ctx.stroke();
    }
  }).texture;
}

function writeBoard(ctx, w, h, block) {
  ctx.fillStyle = '#171613';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#a3814b';
  ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#dbb577';
  ctx.font = '600 29px system-ui, sans-serif';
  ctx.fillText(t('cityPlace_council'), w / 2, 49);
  ctx.fillStyle = '#ffe6aa';
  ctx.font = '700 69px monospace';
  ctx.fillText(block ? '#' + block.height : '—', w / 2, 121, w - 40);
  ctx.fillStyle = '#f6d29a';
  ctx.font = '600 29px system-ui, sans-serif';
  ctx.fillText(t('councilTransactions') + '  ' + (block?.transactions ?? '—') +
    '     /     ' + t('councilInterval') + '  ' + intervalText(block?.interval), w / 2, 175, w - 40);
}

export function createInterior({ engine, showDetail } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#21202a');
  const camera = new THREE.PerspectiveCamera(39, 1, .1, 110);
  camera.position.set(0, 23.5, 30);
  camera.lookAt(0, 1.5, -1.15);
  scene.add(new THREE.HemisphereLight('#ffe2ba', '#463e53', 1.9));
  const key = new THREE.DirectionalLight('#ffdbab', 1.5);
  key.position.set(-6, 15, 4);
  scene.add(key);

  const slab = surface('#333137'), dark = surface('#242326'), brass = surface('#947046', { metalness: .38 });
  const column = surface('#51443f', { emissive: '#5b443a', emissiveIntensity: .42 });
  const wall = surface('#332b2b', { emissive: '#3c2e2b', emissiveIntensity: .46 });
  const walnut = surface('#51352a'), gold = lit('#c29351'), dim = lit('#765b40'), bright = lit(GOLD);
  const cylindrical = new THREE.CylinderGeometry(1, 1, 1, 64);
  const plane = new THREE.PlaneGeometry(), beamShape = new THREE.CylinderGeometry(.5, 1, 1, 16, 1, true);
  const hoop = new THREE.TorusGeometry(1, .012, 6, 96).rotateX(-Math.PI / 2);
  const ground = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2);
  const floor = new THREE.MeshBasicMaterial({ map: floorArt() });
  mesh(scene, cylindrical, dark, 0, -.31, 0, 14.1, .6, 14.1);
  mesh(scene, ground, floor, 0, 0, 0, 14, 1, 14);
  mesh(scene, cylindrical, slab, 0, .13, 0, 10.6, .26, 10.6);
  mesh(scene, ground, floor, 0, .27, 0, 10.59, 1, 10.59);
  for (const radius of [4.34, 6.8, 10.6, 12.52, 13.85]) {
    mesh(scene, hoop, radius === 4.34 ? gold : dim, 0, radius > 12 ? .03 : .29, 0, radius, 2.2, radius);
  }

  // 后半圈柱廊在高机位下仍保留入口一侧的完整视线。
  const pillars = batch(scene, new THREE.CylinderGeometry(.27, .35, 1, 12), column, 15);
  const caps = batch(scene, cube, brass, 30);
  const panels = batch(scene, cube, wall, 14);
  const strips = batch(scene, cube, gold, 28);
  for (let i = 0; i < 15; i++) {
    const angle = (i - 7) * .166;
    const at = polar(angle, 13.15, 0);
    instance(pillars, i, at.x, 2.8, at.z, 1.4, 5.6, 1.4);
    for (let j = 0; j < 2; j++) instance(caps, i * 2 + j, at.x, j ? 5.55 : .19, at.z, 1.36, .33, 1.36, undefined, -angle);
    if (i === 14) continue;
    const mid = polar(angle + .083, 13.27, 0);
    instance(panels, i, mid.x, 3.04, mid.z, 2.28, 5.14, .27, undefined, -angle - .083);
    for (const [j, y] of [4.8, .65].entries()) {
      instance(strips, i * 2 + j, mid.x, y, mid.z, 2.24, .047, .45, undefined, -angle - .083);
    }
  }

  const board = canvasTexture(512, 208);
  const ink = new THREE.MeshBasicMaterial({ map: board.texture });
  mesh(scene, cylindrical, slab, 0, .25, 0, 4.1, .5, 4.1);
  mesh(scene, cylindrical, walnut, 0, .59, 0, 3.55, .28, 3.55);
  mesh(scene, cylindrical, dark, 0, 1.84, 0, 2.75, 2.38, 2.75);
  for (const y of [.72, 3.05]) mesh(scene, hoop, gold, 0, y, 0, 3.0, 3, 3);
  mesh(scene, cylindrical, brass, 0, 3.11, 0, 2.95, .14, 2.95);
  mesh(scene, ground, lit('#2c261e'), 0, 3.19, 0, 2.85, 1, 2.85);
  mesh(scene, hoop, bright, 0, 3.21, 0, 1.88, 2, 1.88);
  for (let i = 0; i < 4; i++) {
    const angle = i * TAU / 4;
    const at = polar(angle, 3.08, 1.89);
    const panel = mesh(scene, plane, ink, at.x, at.y, at.z, 5.5, 2.19);
    panel.rotation.set(-.12, Math.PI - angle, 0, 'YXZ');
  }

  const chairs = batch(scene, cube, walnut, SEAT_LIMIT * 3 + 12);
  const seats = Array.from({ length: SEAT_LIMIT }, (_, i) => {
    const angle = (i - 6) * TAU / SEAT_LIMIT;
    const at = polar(angle, 8.63, .28);
    const desk = new THREE.Group();
    desk.position.copy(at);
    desk.rotation.y = -angle;
    scene.add(desk);
    mesh(desk, cube, dark, 0, .13, 0, 1.99, .26, 1.63);
    mesh(desk, cube, walnut, 0, .51, 0, 1.7, .69, 1.3);
    mesh(desk, cube, slab, 0, .89, 0, 1.98, .14, 1.45);
    mesh(desk, cube, brass, 0, 1.17, -.59, 1.88, .48, .19);
    const lamp = mesh(desk, cube, dim, 0, 1.43, -.59, 1.55, .075, .14);
    // 名牌朝场内抬起，避开外圈代表，同时保留桌号的拾取位置。
    const tag = canvasTexture(384, 144);
    const tagAt = polar(angle, 8.18, 2.15);
    const face = mesh(scene, plane, new THREE.MeshBasicMaterial({ map: tag.texture, toneMapped: false }),
      tagAt.x, tagAt.y, tagAt.z, 1.95, .82);
    face.rotation.x = -.6;
    const beam = mesh(scene, beamShape, new THREE.MeshBasicMaterial({
      color: GOLD, transparent: true, opacity: .23, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    }), at.x, 1.93, at.z, .26, 1, .26);
    beam.visible = false;
    const chair = polar(angle, 10.12, .28);
    const rear = chair.z < -4.5;
    instance(chairs, chairs.count, chair.x, rear ? 1.03 : .94, chair.z, 1.02, .13, .92, undefined, -angle);
    instance(chairs, chairs.count, chair.x, .61, chair.z, .41, .67, .43, undefined, -angle);
    const back = polar(angle, 10.53, .28);
    instance(chairs, chairs.count, back.x, 1.34, back.z, 1.02, 1.18, .16, undefined, -angle);
    const seat = { desk, face, lamp, tag, beam, chair, at: at.clone().setY(1.86),
      scale: rear ? 1.35 : 1.22, hand: new THREE.Vector3(), height: 0, impulse: -Infinity, label: '' };
    // 人物共用三批实例，只把这位代表的模型命中映射到本席的桌子。
    desk.raycast = (raycaster, hits) => {
      const start = hits.length;
      seat.actor?.traverse(part => { if (part.isMesh && part.visible) part.raycast(raycaster, hits); });
      for (let j = start; j < hits.length; j++) hits[j].object = desk;
    };
    return seat;
  });

  dressCouncil(scene, seats);

  const orb = new THREE.Group();
  const globe = new THREE.SphereGeometry(.18, 16, 12);
  const handle = new THREE.CylinderGeometry(.07, .052, .63, 10);
  const head = new THREE.CylinderGeometry(.19, .19, .34, 12);
  mesh(orb, handle, walnut, 0, .16, 0);
  mesh(orb, head, brass, 0, .49, 0).rotation.z = Math.PI / 2;
  const gavelGlow = createGlow(GOLD, { size: 1.8, opacity: .76 });
  orb.add(gavelGlow);
  orb.rotation.z = -.65;
  scene.add(orb);
  const trail = Array.from({ length: 5 }, (_, i) =>
    mesh(scene, globe, bright, 0, 0, 0, .6 - i * .09, .6 - i * .09, .6 - i * .09));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let destination = null, flight, progress, focused, blockNumber, paintedBlock, language;

  const audience = [-4.8, -1.6, 1.6, 4.8].map(x => {
    const z = Math.sqrt(12.1 ** 2 - x ** 2);
    instance(chairs, chairs.count, x, .75, z, 1.15, .14, .96);
    instance(chairs, chairs.count, x, .35, z, .43, .70, .43);
    instance(chairs, chairs.count, x, 1.21, z + .43, 1.15, .96, .12);
    return { scale: 1.34, loop: [work('deliberate', [x, 0, z], Math.PI / 2)] };
  });
  const representatives = seats.map((seat, index) => ({
    seat: true, scale: seat.scale, appearance: { hairStyle: index % 5 },
    pose: () => ({ at: seat.chair.toArray(), yaw: seat.desk.rotation.y - Math.PI / 2,
      action: index === focused ? 'gavel' : 'deliberate' }),
    onPose(hand, yaw, actor) {
      seat.actor = actor;
      seat.hand.setFromMatrixPosition(hand.matrixWorld);
      if (index === focused && !flight) {
        orb.position.copy(seat.hand);
        orb.rotation.y = yaw;
      }
    },
  }));
  const ambient = createAmbient({ scene, seed: 207, minimum: SEAT_LIMIT + audience.length,
    actors: [...representatives, ...audience] });

  const seatBlocks = new Map();
  function paint(state) {
    seatBlocks.clear();
    for (const [proposer, index] of state.seats) {
      const block = state.latestBySeat.get(proposer);
      if (block) seatBlocks.set(seats[index], block);
    }
    const block = state.recent[0];
    blockNumber = block?.height;
    const title = t('cityPlace_council');
    if (paintedBlock !== block || language !== title) {
      board.redraw((ctx, w, h) => writeBoard(ctx, w, h, block));
      paintedBlock = block;
      language = title;
    }
    const rows = new Map(state.summary().rows.map(row => [row.proposer, row.count]));
    const labels = new Map([...state.seats].map(([proposer, index]) =>
      [index, [proposerLabel(proposer), rows.get(proposer) ?? 0]]));
    seats.forEach(({ tag }, index) => {
      const lines = labels.get(index) ?? [String(index + 1).padStart(2, '0'), ''];
      const text = lines.join(' ');
      if (text === seats[index].label) return;
      seats[index].label = text;
      tag.redraw((ctx, w, h) => {
        ctx.fillStyle = '#211c18';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#886741';
        ctx.strokeRect(3, 3, w - 6, h - 6);
        ctx.textAlign = 'center';
        ctx.fillStyle = labels.has(index) ? '#f2d7a2' : '#bea38a';
        ctx.font = 'bold 60px monospace';
        ctx.fillText(lines[0], w / 2, lines[1] === '' ? 88 : 62, w - 24);
        ctx.font = 'bold 42px monospace';
        ctx.fillText(String(lines[1]), w / 2, 118);
      });
    });
  }

  function reset() {
    destination = focused = null;
    flight = undefined;
    orb.visible = false;
    trail.forEach(part => { part.visible = false; });
    seats.forEach(seat => {
      seat.lamp.material = dim;
      seat.beam.visible = false;
      seat.impulse = -Infinity;
    });
  }
  reset();

  function move(previous, block, assignments, live) {
    const now = performance.now();
    const next = assignments.get(block.proposer);
    const seat = seats[next];
    if (focused != null) seats[focused].lamp.material = dim;
    focused = destination = next ?? null;
    const target = (seat?.actor ? seat.hand : seat?.at) ?? new THREE.Vector3(0, 3.42, 0);
    flight = live && previous?.proposer !== block.proposer && !reduced.matches && orb.visible
      ? { at: now, from: orb.position.clone(), target } : undefined;
    orb.visible = true;
    progress = flight ? 0 : 1;
    if (!flight) orb.position.copy(target);
    if (seat) {
      seat.lamp.material = bright;
      seat.height = .2 + Math.min(3.55, Math.sqrt(block.transactions) * .47);
      seat.impulse = now;
    }
  }

  function fly(position, progress) {
    const u = THREE.MathUtils.clamp(progress, 0, 1);
    position.lerpVectors(flight.from, flight.target, u);
    position.y += Math.sin(Math.PI * u) * 4.9;
  }

  function update() {
    const now = performance.now();
    gavelGlow.visible = Boolean(flight);
    if (flight) {
      progress = Math.min(1, (now - flight.at) / FLIGHT_MS);
      fly(orb.position, progress);
      trail.forEach((part, i) => {
        const t = progress - (i + 1) * .075;
        part.visible = t > 0 && progress < 1;
        if (part.visible) fly(part.position, t);
      });
      if (progress >= 1) flight = undefined;
    }
    for (const seat of seats) {
      const height = seat.height * Math.exp(-(now - seat.impulse) / 1800);
      seat.beam.visible = height > .09;
      if (seat.beam.visible) {
        seat.beam.scale.y = height;
        seat.beam.position.y = 1.52 + height / 2;
      }
    }
  }

  return {
    scene, camera, ambient, grade, paint, move, reset, update,
    interaction: {
      targets: () => [...seatBlocks.keys()].flatMap(({ desk, face }) => [desk, face]),
      resolve(hit) {
        for (let object = hit.object; object; object = object.parent) {
          const seat = seats.find(({ desk, face }) => object === desk || object === face);
          if (seat) {
            const block = seatBlocks.get(seat);
            return pickTarget(hit, block, seat.desk, block?.proposer);
          }
        }
      },
      onSelect: ({ value }) => showDetail(blockRow(value)),
    },
    stats: () => ({
      blockNumber,
      pickPoints: [...seatBlocks.keys()].map(({ face }) => pickPoint(face, camera, engine?.renderer.domElement)),
      representativePoints: [...seatBlocks.keys()].map(({ actor }) =>
        pickPoint(actor?.getObjectByName('head'), camera, engine?.renderer.domElement)),
      gavel: { seat: destination, moving: Boolean(flight), progress, position: orb.position.toArray() },
    }),
    dispose: () => disposeMarket(scene),
  };
}
