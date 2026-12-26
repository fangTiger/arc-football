import * as THREE from 'three';
import { series, seriesFor } from '../../cinema/catalog.js';
import { cinemaSchedule, releaseDateLabel } from '../../cinema/releases.js';
import { lang, t } from '../../world/i18n-city-common.js';
import { bake, box, canvas, cyl, lightPool, rng, signTex, tex } from '../../world/kit.js';

const nightSchool = series[0];
const posters = nightSchool.seasons.flatMap(season => season.episodes).slice(0, 3);
const finishes = [
  ['#102b36', '#367983', '#b9d7be'],
  ['#261d30', '#7e4c65', '#efd6ae'],
  ['#272b24', '#647749', '#e4d8a5'],
];

function posterScreen() {
  const [surface, ctx] = canvas(768, 448);
  const texture = tex(surface);
  let currentEpisode, currentLanguage, currentLabel;
  return {
    texture,
    paint(episode, language, label) {
      if (episode === currentEpisode && language === currentLanguage && label === currentLabel) return;
      currentEpisode = episode;
      currentLanguage = language;
      currentLabel = label;
      const page = (episode.number - 1) % finishes.length;
      const [dark, mid, ink] = label ? ['#221b1b', '#805236', '#dfba82'] : finishes[page];
      const background = ctx.createLinearGradient(0, 0, 768, 448);
      background.addColorStop(0, '#101824');
      background.addColorStop(.56, dark);
      background.addColorStop(1, mid);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 768, 448);

      // 轨道、星点和颗粒由画布生成，每期换色及构图。
      const random = rng(482 + page);
      ctx.fillStyle = ink;
      for (let i = 0; i < 160; i++) {
        ctx.globalAlpha = .12 + random() * .40;
        const size = .7 + random() * 2;
        ctx.fillRect(random() * 768, random() * 448, size, size);
      }
      ctx.globalAlpha = 1;
      const x = 561, y = 214;
      const sphere = ctx.createRadialGradient(x - 38, y - 50, 2, x, y, 127);
      sphere.addColorStop(0, ink);
      sphere.addColorStop(.56, mid);
      sphere.addColorStop(1, dark);
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(x, y, 126, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-.58 + page * .36);
      ctx.strokeStyle = ink;
      for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = .22 + i * .08;
        ctx.lineWidth = i === 4 ? 3.5 : 1.1;
        ctx.beginPath();
        ctx.ellipse(0, 0, 134 + i * 9, 22 + i * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      ctx.fillRect(35, 40, 42, 3);
      ctx.font = '650 29px system-ui,sans-serif';
      ctx.fillText(seriesFor(episode).title[language], 35, 74, 340);
      ctx.font = '780 62px system-ui,sans-serif';
      ctx.fillStyle = '#f2dfc8';
      ctx.fillText(episode.title[language], 35, 218, 377);
      ctx.fillStyle = ink;
      ctx.font = '650 21px system-ui,sans-serif';
      ctx.fillText(label || (language === 'zh' ? `第 ${episode.number} 课  ·  非官方科普` :
        `LESSON ${episode.number}  ·  UNOFFICIAL EXPLAINER`), 35, 291, 365);
      ctx.globalAlpha = .36;
      ctx.fillRect(35, 399, 698, 1);
      ctx.fillRect(35, 399, 95, 3);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,.11)';
      for (let row = 0; row < 448; row += 4) ctx.fillRect(0, row, 768, 1);
      texture.needsUpdate = true;
    },
  };
}

function plane(w, h, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  return mesh;
}

function strut(a, b, width, depth, material) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  const mesh = box(width, direction.length(), depth, material);
  mesh.position.copy(start.addScaledVector(direction, .5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function addLobby(detail, metal, dark, brass, amber) {
  const floor = new THREE.MeshBasicMaterial({ color: '#745547' });
  const [infill, ctx] = canvas(512, 224);
  ctx.fillStyle = '#513728';
  ctx.fillRect(0, 0, 512, 224);
  for (let x = 29; x < 512; x += 51) {
    const spill = ctx.createRadialGradient(x, 48, 6, x, 70, 92);
    spill.addColorStop(0, 'rgba(232,174,113,.57)');
    spill.addColorStop(1, 'rgba(232,174,113,0)');
    ctx.fillStyle = spill;
    ctx.fillRect(x - 68, 0, 136, 174);
  }
  ctx.fillStyle = '#553c32';
  ctx.fillRect(0, 153, 512, 71);
  const wall = new THREE.MeshBasicMaterial({ map: tex(infill) });
  const glass = new THREE.MeshBasicMaterial({
    color: '#8aafb7', transparent: true, opacity: .15, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  detail.add(box(49, .37, 15, floor, 0, 1.55, 17),
    box(49, .55, 10.5, floor, 0, 13.65, 15.6),
    box(48, 22, .3, wall, 0, 2, 8.1),
    box(49, .9, 8.8, metal, 0, 24.4, 11.75),
    box(48, .17, .28, amber, 0, 13.8, 20.96));

  // 折线幕墙近似浅弧，上沿内收；灯、挑台和扶梯在玻璃后有实际景深。
  const point = (x, y) => [x, y, 25.4 - 3.2 * (x / 24.5) ** 2 - (y - 1.92) * .30];
  const front = new THREE.PlaneGeometry(49, 22.5, 10, 1);
  const position = front.attributes.position;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...point(position.getX(i), position.getY(i) + 13.17));
  front.computeVertexNormals();
  detail.add(new THREE.Mesh(front, glass));

  for (let i = 0; i <= 10; i++) {
    const x = (i - 5) * 4.9;
    detail.add(strut(point(x, 1.92), point(x, 24.42), .24, .35, metal));
    if (i === 10) continue;
    for (const y of [1.95, 8.5, 16.1, 24.4]) {
      detail.add(strut(point(x, y), point(x + 4.9, y), .16, .26, metal));
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 24.5;
    const sideGlass = new THREE.PlaneGeometry(1, 1);
    const positions = sideGlass.attributes.position;
    for (let i = 0; i < 4; i++) {
      const y = positions.getY(i) > 0 ? 24.42 : 1.92;
      positions.setXYZ(i, x, y, positions.getX(i) > 0 ? point(x, y)[2] : 8.15);
    }
    sideGlass.computeVertexNormals();
    detail.add(new THREE.Mesh(sideGlass, glass), strut([x, 24.42, 8.15], point(x, 24.42), .32, .47, metal));
  }

  for (let x = -19.6; x <= 19.7; x += 4.9) {
    detail.add(box(.27, 22, .85, brass, x, 1.94, 8.45),
      box(1.08, .19, 1.3, amber, x, 23.15, 9.2));
  }
  for (const [x, z, drop] of [[-15, 17, 2.7], [-6, 18.3, 4.2], [2.8, 18, 3], [12.6, 16.8, 4]]) {
    const y = 24.4 - drop;
    detail.add(box(.10, drop, .10, dark, x, y, z),
      cyl(.89, 1.47, .39, dark, x, y - .39, z, 8),
      cyl(.94, .94, .12, amber, x, y - .47, z, 8));
  }
  for (const z of [17.5, 19.8]) {
    detail.add(strut([-21.4, 2.1, z], [-3, 14.1, z], 1.25, 1.5, dark),
      strut([-21.8, 3.5, z], [-3.1, 15.5, z], .16, .19, brass));
  }
  for (let i = 0; i < 11; i++) {
    detail.add(box(1.1, .27, 3.95, metal, -21 + i * 1.66, 2.4 + i * 1.08, 18.65));
  }
  for (const x of [4, 8, 12, 16, 20]) {
    detail.add(box(.11, 1.24, .13, brass, x, 14.2, 20.7));
  }
  detail.add(box(18, .14, .19, brass, 12, 15.36, 20.7));
  for (const x of [-8, -4, 0, 4, 8]) {
    detail.add(box(.15, 5.11, .23, dark, x, 1.94, 24.4),
      box(.79, .10, .16, brass, x + 1.7, 4.28, 24.42));
  }
  detail.add(box(19, .24, .33, brass, 0, 7.03, 24.4));
}

const steps = Array.from({ length: 4 }, (_, i) => [33 - i * 1.1, 29.4 - i * 1.12, .36 + i * .385]);

function addCrowd(detail) {
  const random = rng(635);
  const queue = 4;
  const people = Array.from({ length: queue }, (_, i) => [
    10.8 + i * .98, 26.1 + i * .20 + Math.sin(i * 2.2) * .45,
  ]);
  for (const [x, z, count] of [[-24.5, 26.6, 2], [-17.8, 28.5, 2], [24.5, 27.1, 2]]) {
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      people.push([x + Math.cos(angle) * (1 + random()), z + Math.sin(angle) * (.77 + random() * .61)]);
    }
  }
  const torso = new THREE.CylinderGeometry(.36, .28, .92, 5);
  const material = new THREE.MeshBasicMaterial();
  const limbs = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, people.length * 3);
  const bodies = new THREE.InstancedMesh(torso, material, people.length);
  const palette = ['#917074', '#687d85', '#9b8262', '#667958', '#716580', '#52626e'];
  const skins = ['#a47b62', '#795743', '#bd9776'];
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const figures = [];
  limbs.userData.crowd = { bodies: [limbs, bodies], people: () => figures };
  people.forEach(([x, z], i) => {
    const scale = .81 + random() * .34;
    const yaw = i < queue ? -1.2 + random() * .7 : random() * 6.28;
    const step = steps.findLast(([width, front]) => Math.abs(x) < width / 2 && z < front);
    const base = step ? step[2] + .385 : .42;
    figures.push({ x, y: base, z, yaw });
    pose.rotation.y = yaw;
    pose.scale.setScalar(scale);
    pose.position.set(x, base + 1.19 * scale, z);
    pose.updateMatrix();
    bodies.setMatrixAt(i, pose.matrix);
    bodies.setColorAt(i, color.set(palette[i % palette.length]));
    pose.position.y = base + 1.86 * scale;
    pose.scale.set(.41, .46, .40).multiplyScalar(scale);
    pose.updateMatrix();
    limbs.setMatrixAt(i * 3, pose.matrix);
    limbs.setColorAt(i * 3, color.set(skins[i % skins.length]));
    pose.scale.set(.22, .76, .34).multiplyScalar(scale);
    for (const side of [-1, 1]) {
      pose.position.set(x + side * .16 * Math.cos(yaw), base + .38 * scale, z - side * .16 * Math.sin(yaw));
      pose.updateMatrix();
      const index = i * 3 + (side + 3) / 2;
      limbs.setMatrixAt(index, pose.matrix);
      limbs.setColorAt(index, color.set('#343641'));
    }
  });
  for (const batch of [limbs, bodies]) {
    batch.raycast = () => {};
    detail.add(batch);
  }
}

function addPlaza(detail, metal, dark, brass, amber) {
  const [surface, ctx] = canvas(512, 192);
  ctx.fillStyle = '#392f2f';
  ctx.fillRect(0, 0, 512, 192);
  const random = rng(235);
  for (let row = 0; row < 8; row++) {
    for (let x = -(row % 2) * 16; x < 512; x += 32) {
      ctx.fillStyle = ['#504448', '#4a4145', '#53474a', '#453d42'][Math.floor(random() * 4)];
      ctx.fillRect(x + 1, row * 24 + 1, 30, 22);
    }
  }
  ctx.fillStyle = '#7a6258';
  ctx.fillRect(0, 172, 512, 2);
  const paving = plane(57.5, 19, new THREE.MeshBasicMaterial({ map: tex(surface) }), 0, .42, 22.5);
  paving.rotation.x = -Math.PI / 2;
  detail.add(paving);
  for (const [width, front, base] of steps) {
    detail.add(box(width, .385, front - 22, metal, 0, base, (front + 22) / 2),
      box(width - .2, .065, .13, brass, 0, base + .32, front));
  }
  for (const [index, x] of [[0, -22.3], [1, 22.3]]) {
    const poster = signTex([
      { text: () => nightSchool.title[lang()], y: 56, font: '700 24px system-ui', color: '#d0c5ac' },
      { text: index === 0 ? '◉' : '◈', y: 174, font: '500 138px system-ui', color: '#a8c3ba', blur: 3 },
      { text: () => posters[index].title[lang()], y: 302, font: '700 25px system-ui', color: '#e2c6a4' },
    ], { w: 232, h: 368, bg: finishes[index][0], border: '#75634e', glow: 0 });
    const panel = plane(3.28, 5.19, new THREE.MeshBasicMaterial({ map: poster }), x, 4.5, 24.33);
    panel.userData.dynamic = true;
    detail.add(box(3.76, 5.62, .56, dark, x, 1.69, 24.0), box(1.16, 1.35, .47, metal, x, .36, 24),
      box(3.7, .10, .56, amber, x, 7.16, 24.02), panel);
  }
  const lamps = [[-26.5, 26.3], [26.5, 26.3], [-17.8, 27.8], [17.8, 27.8]];
  const pool = lightPool('#ffbf89', 4.6, .17);
  const pools = new THREE.InstancedMesh(pool.geometry.rotateX(-Math.PI / 2), pool.material, lamps.length);
  pools.userData.groundGlow = true;
  pools.renderOrder = pool.renderOrder;
  const translation = new THREE.Matrix4();
  for (const [i, [x, z]] of lamps.entries()) {
    detail.add(cyl(.10, .18, 5.15, metal, x, .37, z, 6),
      box(.95, .16, .62, metal, x, 5.5, z),
      box(.8, .13, .52, amber, x, 5.39, z));
    pools.setMatrixAt(i, translation.makeTranslation(x, .435, z));
  }
  detail.add(pools);
  for (const [x, z] of [[-25.1, 17.8], [25.1, 17.8]]) {
    detail.add(box(4.9, 1.12, 4.25, metal, x, .37, z), box(4.4, .68, .19, amber, x, 1.62, z + 1.98),
      box(5.4, .53, 4.75, dark, x, 3.62, z), box(5.05, .12, .24, brass, x, 3.61, z + 2.37),
      box(4.85, 2.15, .2, brass, x, 1.48, z - 2));
    for (const side of [-1, 1]) detail.add(box(.2, 2.15, 4.3, metal, x + side * 2.32, 1.48, z));
  }
  addCrowd(detail);
}

export function buildCinema() {
  const group = new THREE.Group(), detail = new THREE.Group();
  const solid = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .66 });
  const shell = solid('#27363f'), metal = solid('#3d535b'), dark = solid('#27262c'), brass = solid('#826558');
  const amber = new THREE.MeshBasicMaterial({ color: '#cca277' });
  const ice = new THREE.MeshBasicMaterial({ color: '#699ba5' });

  // 主厅与裙房轮廓交给现有远景合批，只有屏幕继续使用原贴图。
  group.add(box(58, .36, 57, dark, 0, 0, 3.5),
    box(51, 58.5, 33, shell, 0, .36, -8.7),
    box(52, .85, 34, metal, 0, 58.86, -8.7),
    box(33, 3.1, 20, shell, 0, 59.71, -12),
    box(47, 1.18, 15, dark, 0, .36, 14.4));
  const screen = posterScreen();
  const led = plane(46, 26.83, new THREE.MeshBasicMaterial({ map: screen.texture, color: '#c5cbcc' }), 0, 41.45, 8.56);
  led.userData.lodKeep = true;
  group.add(led, detail);

  detail.add(box(47.5, 28.05, .66, dark, 0, 27.43, 8.2),
    box(47.6, .15, .22, ice, 0, 55.55, 8.61),
    box(48, .15, .24, brass, 0, 27.3, 8.63));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 20; i++) {
      const z = -24 + i * 1.55;
      detail.add(box(.47, 55.25 - i % 3 * .45, .28, i % 4 === 0 ? metal : shell, side * 25.74, 2.7, z));
      if (i % 4 === 1) detail.add(box(.19, 37, .20, ice, side * 26.01, 12.7, z));
    }
    detail.add(box(1.06, 31.6, .53, brass, side * 24.45, 25.85, 8.18),
      box(.13, 30.3, .24, amber, side * 24.12, 26.5, 8.58),
      box(7.2, 1.15, 5.4, metal, side * 10.5, 62.81, -12.3));
  }
  for (let i = 0; i < 9; i++) detail.add(box(.21, .36, 5.2, dark, (i - 4) * 1.6, 62.85, -6.6));
  addLobby(detail, metal, dark, brass, amber);
  addPlaza(detail, metal, dark, brass, amber);

  // 悬挑雨棚上下分出金属封边和灯带，文字的背层与亮面有实际间距。
  detail.add(box(38, 1.42, 8.7, dark, 0, 8.44, 25.48),
    box(37.55, .15, 8.19, brass, 0, 8.35, 25.48),
    box(38.05, .21, .17, ice, 0, 9.66, 29.82),
    box(27, .34, .71, dark, 0, 9.86, 28.05));
  const letters = signTex([{ text: () => t('cityPlace_cinema'), blur: 4, color: '#eed4b7' }],
    { w: 768, h: 132, bg: '', border: '', font: '800 108px system-ui,sans-serif' });
  for (const [y, z, color] of [[11.53, 28.11, '#7c5445'], [11.63, 28.45, '#ecd2b6']]) {
    const face = plane(25, 4.3, new THREE.MeshBasicMaterial({
      color, map: letters, transparent: true, depthWrite: false,
    }), 0, y, z);
    face.userData.dynamic = true;
    detail.add(face);
  }

  const bulbs = Array.from({ length: 4 }, () => new THREE.MeshBasicMaterial());
  for (let i = 0; i < 38; i++) {
    detail.add(box(.24, .14, .24, bulbs[i % 4], (i - 18.5) * .98, 8.21, 29.62));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) detail.add(box(.24, .14, .24, bulbs[(i + side + 2) % 4], side * 18.6, 8.21, 28.64 - i));
  }

  const [fade, ctx] = canvas(4, 64);
  const gradient = ctx.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,0)');
  gradient.addColorStop(.34, 'rgba(255,255,255,.33)');
  gradient.addColorStop(.96, 'rgba(255,255,255,1)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 64);
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: '#a9c3da', map: tex(fade), transparent: true, opacity: .092, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamShape = new THREE.CylinderGeometry(4.1, .62, 24, 10, 1, true).translate(0, 12, 0);
  const beams = [-1, 1].map(side => {
    const beam = new THREE.Mesh(beamShape, beamMaterial);
    beam.position.set(side * 10.5, 63.9, -12.3);
    beam.userData.dynamic = true;
    beam.raycast = () => {};
    detail.add(beam);
    return beam;
  });

  // 大堂和广场各材质预合批，作为单棵近景子树交给 LOD。
  bake(detail);
  for (const object of detail.children) object.userData.dynamic = true;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let language = lang(), started = performance.now();
  let day, schedule, nextLabel, latestLabel;
  function activity() {
    const now = performance.now();
    const currentLanguage = lang(), translated = language !== currentLanguage;
    if (translated) {
      language = currentLanguage;
      letters.userData.localize();
      detail.traverse(object => {
        const map = object.material?.map;
        if (map && map !== letters) map.userData.localize?.();
      });
      started = now;
    }
    const wall = Date.now(), today = Math.floor(wall / 86400_000);
    if (today !== day || translated) {
      day = today;
      schedule = cinemaSchedule(undefined, wall);
      latestLabel = t('cinemaLatest');
      nextLabel = schedule.next && t('cinemaNext', { date: releaseDateLabel(schedule.next, language) });
    }
    const elapsed = now - started, reduced = motion.matches;
    const page = Math.floor(elapsed / 8500);
    const { latest, next } = schedule;
    if (next && (!latest || page % 2)) screen.paint(next, language, nextLabel);
    else if (latest) screen.paint(latest, language, latestLabel);
    else screen.paint(posters[reduced ? 0 : page % posters.length], language);
    if (!detail.parent.visible) return;
    const lightTime = reduced ? 0 : elapsed;
    const phase = lightTime / 410;
    bulbs.forEach(({ color }, i) => color.set('#ffcca0').multiplyScalar(.44 + .31 * (.5 + .5 * Math.cos((phase - i) * Math.PI / 2))));
    beams.forEach((beam, i) => {
      const side = 2 * i - 1;
      beam.rotation.set(.22 + .12 * Math.sin(lightTime / 3300 + i), 0, -side * (.53 + .13 * Math.sin(lightTime / 4200)));
    });
  }
  activity();
  return { group, anchor: new THREE.Vector3(0, 66.7, -7), hub: new THREE.Vector3(0, 4, 17), activity };
}
