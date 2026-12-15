import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lang } from '../../i18n.js';
import { batch, instance } from '../../venue/market-scene.js';
import { canvas, tex } from '../../world/kit.js';
import { walkingPose } from '../../world/pedestrians.js';
import { PARK } from '../../world/world.js';
import { parkFigures } from './park-figures.js';
import { BALL_STEP, SNOWMAN_LIMIT } from './park-state.js';

export const PARK_SNOWFIELD_CENTER = [PARK.cx + 18, PARK.cz + 17];
const ground = .47, ballRadius = [1.04, .8, .59], ballCenter = [1.04, 2.37, 3.34];
const run = 3400;
const number = { en: new Intl.NumberFormat('en'), zh: new Intl.NumberFormat('zh-CN') };
const dateFormat = { en: new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }),
  zh: new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }) };

function frostTint(geometry, shade, snow = false) {
  const color = new THREE.Color(shade), paints = [];
  const normals = geometry.getAttribute('normal');
  for (let i = 0; i < normals.count; i++) {
    const light = snow ? .65 + normals.getY(i) * .24 + normals.getZ(i) * .08 : .86 + normals.getY(i) * .11;
    paints.push(color.r * light, color.g * light, color.b * light);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paints, 3));
  return geometry;
}

function snowGeometry(radius) {
  return frostTint(new THREE.SphereGeometry(radius, 16, 12), '#e6eef4', true);
}

function snowmanGeometry() {
  const pieces = ballRadius.map((radius, index) => snowGeometry(radius).translate(0, ballCenter[index], 0));
  const ellipsoid = (x, y, z, w, h, d, tint) =>
    pieces.push(frostTint(new THREE.SphereGeometry(1, 9, 6).scale(w, h, d).translate(x, y, z), tint));
  const twigs = (start, end, width) => {
    const from = new THREE.Vector3(...start), to = new THREE.Vector3(...end);
    const delta = to.clone().sub(from);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
    const geometry = new THREE.CylinderGeometry(width * .64, width, delta.length(), 5)
      .applyQuaternion(quat).translate(...from.lerp(to, .5).toArray());
    pieces.push(frostTint(geometry, '#715546'));
  };
  for (const side of [-1, 1]) {
    ellipsoid(side * .194, 3.47, .555, .066, .070, .043, '#28292b');
    twigs([side * .57, 2.24, .04], [side * 1.49, 2.83, .15], .084);
    twigs([side * 1.27, 2.69, .135], [side * 1.54, 2.69, .28], .048);
  }
  for (const [y, z] of [[2.54, .78], [2.22, .77], [1.88, .63]]) ellipsoid(0, y, z, .070, .067, .045, '#343437');
  pieces.push(frostTint(new THREE.ConeGeometry(.12, .52, 8).rotateX(Math.PI / 2).translate(0, 3.29, .76), '#ab6437'));
  pieces.push(frostTint(new THREE.TorusGeometry(.48, .105, 8, 24).rotateX(Math.PI / 2).translate(0, 2.94, .02), '#a75456'));
  pieces.push(frostTint(new THREE.BoxGeometry(.28, .62, .09).rotateZ(-.26).translate(.35, 2.62, .69), '#945052'));
  const merged = mergeGeometries(pieces);
  for (const shape of pieces) shape.dispose();
  return merged;
}

function slotLocations(openSite) {
  const [cx, cz] = PARK_SNOWFIELD_CENTER;
  const locations = [];
  for (let index = 0; index < 40; index++) {
    const row = Math.floor(index / 8);
    const column = (index % 8 + 1) / 2;
    const x = 10 * Math.floor(column) * (index % 2 ? -1 : 1) + (row % 2 ? 5 : 0);
    const z = 10 - row * 8 + Math.sin(index * 3.81) * 1.9;
    if (openSite(cx + x, cz + z, 3)) locations.push([x, z]);
    if (locations.length === SNOWMAN_LIMIT) break;
  }
  return locations;
}

function snowmanBoards(group) {
  const [atlas, paint] = canvas(1024, 768), map = tex(atlas);
  const material = new THREE.MeshBasicMaterial({ map, color: '#e9cab1', side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 boardCell;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = (vMapUv + boardCell) / vec2(4., 6.);');
  };
  const geometry = new THREE.PlaneGeometry(4.08, 2.04);
  const offsets = new Float32Array(SNOWMAN_LIMIT * 2);
  for (let i = 0; i < SNOWMAN_LIMIT; i++) {
    offsets[i * 2] = i % 4;
    offsets[i * 2 + 1] = 5 - Math.floor(i / 4);
  }
  geometry.setAttribute('boardCell', new THREE.InstancedBufferAttribute(offsets, 2));
  const boards = batch(group, geometry, material, SNOWMAN_LIMIT);
  const posts = batch(group, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: '#654e3e' }), SNOWMAN_LIMIT);
  let previous;
  return {
    clear() { boards.count = posts.count = 0; },
    place(index, x, z, scale) {
      instance(boards, index, x + 2.44, 1.54 * scale, z + 1.58, scale, scale, scale, null, .10);
      instance(posts, index, x + 2.44, .84 * scale, z + 1.54, .19 * scale, 1.66 * scale, .19 * scale);
    },
    paint(rows) {
      const language = lang() === 'zh' ? 'zh' : 'en';
      const key = language + ':' + rows.map(({ n, day }) => n + day).join(',');
      if (key === previous) return;
      previous = key;
      paint.clearRect(0, 0, 1024, 768);
      for (const [index, { n, day }] of rows.entries()) {
        const x = index % 4 * 256, y = Math.floor(index / 4) * 128;
        paint.fillStyle = '#986749';
        paint.fillRect(x, y, 256, 128);
        paint.fillStyle = '#493226';
        paint.fillRect(x + 5, y + 5, 246, 118);
        paint.textAlign = 'center';
        paint.textBaseline = 'middle';
        paint.fillStyle = '#ffe4b7';
        paint.font = '23px Georgia, serif';
        paint.fillText(language === 'zh' ? '由已观测的' : 'Built from', x + 128, y + 27);
        paint.font = '27px Georgia, serif';
        paint.fillText(number[language].format(n) + (language === 'zh' ? ' 笔转账堆成' : ' transfers'), x + 128, y + 62, 237);
        paint.fillStyle = '#e3b98a';
        paint.font = '20px Georgia, serif';
        const local = new Date(day + 'T12:00:00');
        paint.fillText(Number.isFinite(+local) ? dateFormat[language].format(local) : day, x + 128, y + 98);
      }
      map.needsUpdate = true;
    },
  };
}

export function buildSnowfield(group, openSite, reduced) {
  const locations = slotLocations(openSite);
  const people = parkFigures(group, 1);
  const snow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const men = batch(group, snowmanGeometry(), snow, SNOWMAN_LIMIT);
  const balls = batch(group, snowGeometry(1), snow, 3);
  const roll = new THREE.Object3D();
  const plaques = snowmanBoards(group);
  const known = new Map();
  let applied, pushing, lastRows = '', shown = 0;
  const slot = sequence => locations[(sequence - 1) % locations.length];
  return {
    reset(count) {
      known.clear();
      applied = Math.floor(count / BALL_STEP);
      pushing = undefined;
    },
    update(now, { transfersSeen, snowmen }) {
      const target = Math.floor(transfersSeen / BALL_STEP);
      if (applied == null || target < applied) this.reset(transfersSeen);
      if (!locations.length) return;
      for (const row of snowmen) known.set(row.n, row);
      if (reduced) applied = target;
      if (pushing && now - pushing.startedAt >= run) {
        applied++;
        pushing = undefined;
      }
      if (applied < target && !pushing) {
        // 汇总一次收到的大批日志，只为最近三个积雪球保留入场动画。
        applied = Math.max(applied, target - 3);
        pushing = { startedAt: now };
      }
      const rows = [...known.values()].filter(row => row.n <= applied * BALL_STEP).slice(-SNOWMAN_LIMIT);
      for (const n of known.keys()) if (rows.length && n < rows[0].n) known.delete(n);
      const [x, z] = slot(Math.floor(applied / 3) + 1);
      const level = applied % 3;
      const progress = pushing ? (now - pushing.startedAt) / run : 0;
      const melting = Boolean(pushing && level === 2 && rows.length === SNOWMAN_LIMIT && progress > .65);
      const rowKey = rows.map(row => row.n).join(',');
      plaques.paint(rows);
      if (lastRows !== rowKey || melting) {
        lastRows = rowKey;
        men.count = 0;
        plaques.clear();
        rows.forEach((row, index) => {
          const [sx, sz] = slot(row.n / (BALL_STEP * 3));
          const fade = melting && index === 0 ? Math.max(.02, (1 - progress) / .35) : 1;
          const size = (.9 + (row.n % 7) * .026) * fade;
          instance(men, index, sx, ground, sz, size, size, size, null, Math.sin(row.n) * .22);
          plaques.place(index, sx, sz, fade);
        });
        shown = rows.length;
      }
      people.clear();
      balls.count = 0;
      for (let index = 0; index < level; index++) {
        const radius = ballRadius[index];
        instance(balls, index, x, ground + ballCenter[index], z, radius, radius, radius);
      }
      if (pushing) {
        const radius = ballRadius[level], reach = Math.min(1, progress / .76);
        const lift = THREE.MathUtils.smoothstep(progress, .76, .96);
        const ballZ = z + (1 - reach) * 13;
        roll.position.set(x, ground + THREE.MathUtils.lerp(radius, ballCenter[level], lift), ballZ);
        roll.scale.setScalar(radius);
        roll.rotation.x = -reach * 13 / radius;
        roll.updateMatrix();
        balls.setMatrixAt(balls.count++, roll.matrix);
        balls.instanceMatrix.needsUpdate = true;
        if (progress < .94) {
          const walker = { x, z: z + 14 + radius, y: ground, dx: 0, dz: -13, length: 13, phase: 0, speed: 13 };
          people.add({ ...walkingPose(walker, reach), step: Math.sin(now * .014), pushing: true, skating: false },
            'snowball-builder');
        }
      }
    },
    snapshot: () => ({ rolling: Boolean(pushing), shownSnowmen: shown }),
  };
}
