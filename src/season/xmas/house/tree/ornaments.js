import {
  CanvasTexture, CylinderGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, SRGBColorSpace, TorusGeometry, Vector2,
} from 'three';
import { Shape } from 'three/src/extras/core/Shape.js';
import { ExtrudeGeometry } from 'three/src/geometries/ExtrudeGeometry.js';
import { edition, inks, rng, stipple } from '../print-kit.js';

// 来历卡和立体饰品的彩绘正面共用 128 × 128 画片。
export function drawHeirloom(ctx,id) {
  if (!globalThis.document) return paintHeirloom(ctx,id);
  const image = edition('heirloom-'+id,128,128,c => {
    paintHeirloom(c,id);
    const field = new Path2D('M0 0H128V128H0Z'), random = rng(317+id);
    c.globalCompositeOperation = 'source-atop';
    stipple(c,field,random,{bounds:[0,0,128,128],density:.16,color:'#baa58145'});
    stipple(c,field,random,{bounds:[0,0,128,128],density:.025,color:'#f5e5cc74'});
    c.globalCompositeOperation = 'source-over';
  });
  ctx.drawImage(image,0,0);
}

function paintHeirloom(ctx,id) {
  const ivory = '#e8d9bc', white = '#f1e8d2', red = inks.red, dark = '#55372d';
  const gold = inks.ochre, straw = '#dcc28b', pine = inks.pine, blue = inks.mist;
  const tau = Math.PI * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 128, 128);
  ctx.clip();
  ctx.lineJoin = ctx.lineCap = 'round';

  function paint(fill, edge, width) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge && (!fill || width <= 1.5)) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  function oval(x, y, w, h, fill, edge, width = 2, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, angle, 0, tau);
    paint(fill, edge, width);
  }
  function path(points, fill, edge, width) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (fill) ctx.closePath();
    paint(fill, edge, width);
  }
  const poly = (fill, points, edge, width = 2) => path(points, fill, edge, width);
  const line = (edge, width, ...points) => path(points, null, edge, width);
  function glint(x,y,size = 1) {
    for (let i=0;i<4;i++) {
      const dx = i*2.3*size, dy = i*1.5*size;
      poly('#ffecc3ad',[x+dx,y+dy,x+dx+2*size,y+dy-6*size,x+dx+3*size,y+dy-7*size,x+dx+2*size,y+dy]);
    }
  }
  function flake(x, y, r, color, w) {
    for (let k = 0; k < 6; k++) {
      const a = k * tau / 6, dx = Math.sin(a) * r, dy = Math.cos(a) * r;
      line(color, w, x, y, x + dx, y + dy);
      for (const side of [-.24, .24]) {
        line(color, w * .72, x + dx * .54, y + dy * .54, x + dx * .76 + dy * side, y + dy * .76 - dx * side);
      }
    }
  }

  if (id !== 1) {
    oval(64, 16, 8, 12, null, '#8a5525', 4);
    oval(64, 16, 8, 12, null, straw, 2);
    line(gold, 3, 64, 25, 64, 47);
  }
  switch (id) {
    case 1:
    case 17: {
      const bird = id === 1;
      const coat = bird ? '#57b9b7' : '#785240';
      line(gold, 4, 50, 89, 50, 103, 43, 106);
      line(gold, 4, 65, 90, 67, 102, 60, 106);
      if (bird) {
        line('#bc8749', 7, 40, 108, 83, 101);
        line(ivory, 2, 40, 106, 83, 99);
      }
      poly(bird ? '#2c879a' : dark, [67, 73, 121, 44, 110, 69, 120, 76, 69, 87], ivory);
      oval(57, 70, 39, 28, coat, ivory, 2, .22);
      oval(38, 48, 22, 23, coat);
      oval(41, 71, 20, 24, bird ? ivory : '#ef5b37', null, 0, -.46);
      poly(gold, [21, 44, 5, 50, 22, 55], dark, 1);
      oval(31, 43, 4.5, 4.5, dark, ivory);
      oval(30, 42, 1.7, 1.7, white);
      poly(bird ? '#247c8b' : '#54372e', [46, 65, 64, 57, 104, 70, 82, 82, 57, 83], straw, 2);
      line(bird ? '#bdf6e7' : '#d6a16e', 3, 55, 68, 65, 74, 86, 73);
      if (bird) glint(43, 35, .72);
      break;
    }
    case 2:
      oval(42, 48, 26, 26, red);
      oval(86, 48, 26, 26, ivory);
      poly(red, [22, 65, 64, 30, 106, 65, 64, 111]);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = 64 + (i - j) * 11, y = 24 + (i + j) * 11;
        poly((i + j) % 2 ? red : ivory, [x, y, x + 11, y + 11, x, y + 22, x - 11, y + 11], '#92332c55', 1);
      }
      break;
    case 3:
      oval(64, 65, 33, 44, '#62768a', ivory);
      for (let row = 5; row >= 0; row--) {
        const count = [2, 3, 4, 3, 2, 1][row];
        for (let k = 0; k < count; k++) {
          const x = 64 + (k - (count - 1) / 2) * 17, y = 27 + row * 14;
          poly('#92afbd', [x - 11, y, x + 11, y, x + 7, y + 13, x, y + 20, x - 8, y + 12], ivory);
          line(white, 3, x - 5, y + 5, x, y + 12);
        }
      }
      break;
    case 4:
      poly('#7dc5ed', [48, 22, 80, 22, 86, 41, 65, 121, 43, 41], white, 3);
      poly('#e0fbff', [53, 25, 67, 25, 60, 44, 65, 115, 47, 42]);
      poly('#3a7baf', [67, 47, 82, 36, 66, 108]);
      line(white, 3, 51, 34, 73, 41, 54, 57, 72, 65, 60, 77);
      break;
    case 5:
      line(straw, 11, 37, 74, 34, 105);
      line(straw, 11, 82, 75, 88, 105);
      line(gold, 8, 50, 77, 48, 104);
      line(gold, 8, 73, 78, 70, 104);
      poly(straw, [10, 52, 33, 33, 51, 59, 92, 57, 106, 45, 96, 81, 37, 84, 28, 56, 14, 64], '#a56322');
      line(gold, 6, 28, 39, 32, 22, 53, 15, 68, 26);
      line(straw, 5, 34, 37, 40, 24, 57, 21);
      line(red, 6, 28, 60, 46, 46);
      for (const x of [50, 77]) line(red, 6, x, 61, x, 81);
      oval(27, 47, 2, 2, dark);
      break;
    case 6:
      poly('#c37437', [17, 69, 46, 58, 55, 38, 96, 32, 109, 78, 99, 94, 38, 100, 12, 89], straw, 3);
      oval(74, 40, 22, 8, dark, gold, 4, -.2);
      line(straw, 5, 17, 84, 40, 93, 96, 87);
      flake(71, 67, 13, ivory, 3);
      break;
    case 7:
      poly(red, [24, 44, 104, 44, 104, 94, 64, 108, 24, 94], gold, 5);
      line(ivory, 4, 25, 90, 36, 52, 50, 99, 64, 56, 78, 99, 94, 52, 103, 90);
      oval(64, 43, 40, 12, ivory, gold, 5);
      line(dark, 4, 36, 20, 71, 43);
      line(dark, 4, 89, 18, 51, 41);
      oval(71, 43, 5, 5, gold);
      oval(51, 41, 5, 5, gold);
      break;
    case 8:
    case 24: {
      const silver = id === 8;
      const color = silver ? '#a8c5d2' : red;
      poly(gold, [53, 20, 75, 20, 79, 35, 49, 35], ivory);
      oval(64, 70, 43, 43, color, straw, 2);
      if (silver) {
        for (let k = 0; k < 23; k++) {
          const a = k * 2.4, r = 32 + k % 8;
          oval(64 + r * Math.cos(a), 70 + r * Math.sin(a), k % 3 + 1, 2, k % 2 ? '#847463' : ivory);
        }
        flake(64, 70, 24, white, 3);
      } else {
        line(gold, 3, 24, 58, 64, 64, 104, 58);
        line(gold, 3, 26, 86, 64, 90, 102, 86);
        ctx.font = 'bold 21px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = straw;
        ctx.fillText('192…', 64, 82);
      }
      glint(42, 48);
      break;
    }
    case 9:
      line(dark, 10, 54, 85, 54, 112, 47, 112);
      line(dark, 10, 74, 85, 74, 112, 81, 112);
      oval(64, 42, 17, 18, '#dba972');
      poly(pine, [44, 19, 84, 19, 81, 39, 47, 39], gold);
      line(dark, 5, 44, 38, 84, 38);
      for (const x of [58, 70]) oval(x, 45, 2, 2, dark);
      poly(red, [41, 58, 87, 58, 92, 86, 36, 86], straw);
      line(ivory, 5, 49, 58, 77, 85);
      line(dark, 5, 46, 80, 82, 80);
      break;
    case 10:
      oval(64, 68, 45, 45, ivory, '#c96624', 6);
      for (let k = 0; k < 10; k++) {
        const p = t => [64 + Math.sin(t * tau / 10) * 40, 68 + Math.cos(t * tau / 10) * 40];
        poly(k % 2 ? '#eb8d24' : '#d86a1d', [64, 68, ...p(k), ...p(k + .5), ...p(k + 1)], ivory, 2);
      }
      oval(64, 68, 6, 6, ivory);
      break;
    case 11:
      line(ivory, 19, 36, 52, 41, 34, 60, 27, 74, 35, 78, 47, 53, 109);
      line(red, 8, 30, 43, 46, 49);
      line(red, 8, 50, 24, 55, 39);
      line(red, 8, 69, 44, 83, 35);
      for (let k = 0; k < 4; k++) line(red, 8, 66 - 6 * k, 53 + k * 15, 80 - 6 * k, 59 + k * 15);
      break;
    case 12:
      line('#ac5525', 21, 23, 47, 38, 67, 62, 63, 101, 62);
      line('#ac5525', 23, 42, 108, 63, 79, 86, 108);
      oval(63, 41, 20, 20, '#bf6a30', ivory);
      oval(63, 74, 19, 23, '#bf6a30');
      for (const x of [56, 70]) oval(x, 37, 2.8, 2.8, white);
      line(ivory, 3, 56, 47, 63, 50, 70, 47);
      for (const y of [66, 79]) oval(63, y, 4, 4, red, ivory);
      break;
    case 13:
      oval(64, 98, 12, 12, '#995624', gold, 3);
      poly(gold, [20, 91, 34, 77, 39, 43, 53, 26, 75, 26, 89, 43, 94, 77, 108, 91], straw, 3);
      line(straw, 6, 22, 92, 106, 92);
      line('#87411d', 3, 32, 82, 96, 82);
      glint(52, 46);
      break;
    case 14:
      oval(67, 60, 29, 36, red, ivory);
      line(red, 19, 48, 77, 25, 56);
      poly(red, [38, 63, 95, 62, 89, 101, 44, 101]);
      flake(68, 57, 20, ivory, 3);
      line(ivory, 18, 44, 99, 89, 99);
      for (let x = 47; x < 90; x += 8) line(gold, 2, x, 94, x, 104);
      break;
    case 15:
      flake(64, 68, 48, '#90bfd1', 10);
      flake(64, 68, 48, white, 6);
      oval(64, 68, 14, 14, null, ivory, 5);
      break;
    case 16:
      oval(64, 73, 28, 37, '#c77328', gold);
      poly(dark, [29, 56, 36, 35, 54, 26, 74, 26, 92, 35, 99, 56], straw);
      for (let k = 0; k < 4; k++) line(gold, 3, 39 + k * 12, 41, 45 + k * 12, 49, 51 + k * 12, 41);
      glint(49, 70, .82);
      break;
    case 18:
      for (const y of [74, 95]) line(red, 7, 14, y - 12, 25, y + 2, 107, y + 2);
      for (const x of [38, 86]) line(dark, 7, x, 57, x, 94);
      for (let k = 0; k < 3; k++) line(k % 2 ? gold : '#b06432', 10, 21 + k * 5, 39 + k * 12, 92 + k * 5, 39 + k * 12);
      line(ivory, 2, 26, 39, 64, 24, 100, 61);
      break;
    case 19:
      oval(64, 67, 35, 43, gold, straw);
      line('#93551d', 4, 64, 25, 61, 43, 66, 67, 60, 90, 64, 109);
      for (const side of [-1, 1]) {
        for (const y of [43, 66, 86]) line('#a66421', 4, 64 + side * 12, y + 7, 64 + side * 17, y - 5, 64 + side * 23, y);
      }
      glint(48, 40, .76);
      break;
    case 20:
      oval(64, 83, 21, 29, ivory, gold);
      poly(red, [17, 68, 28, 44, 52, 25, 76, 25, 100, 44, 111, 68, 64, 75], ivory, 3);
      for (const [x, y] of [[38, 56], [58, 38], [70, 60], [86, 47]]) oval(x, y, 5, 5, ivory);
      break;
    case 21:
      ctx.beginPath();
      ctx.moveTo(93, 25);
      ctx.bezierCurveTo(9, 5, 5, 124, 85, 111);
      ctx.quadraticCurveTo(105, 106, 112, 91);
      ctx.bezierCurveTo(55, 115, 42, 37, 93, 25);
      paint(straw,ivory,3);
      glint(44, 42, .86);
      break;
    case 22:
      oval(64, 69, 40, 47, blue, ivory, 3);
      oval(64, 87, 24, 23, white);
      oval(64, 53, 18, 18, white);
      for (const x of [57, 70]) oval(x, 49, 2, 2, dark);
      poly('#df6f26', [64, 54, 82, 59, 63, 60]);
      line(red, 8, 46, 68, 78, 68, 83, 88);
      for (const y of [81, 94]) oval(64, y, 3, 3, dark);
      break;
    case 23:
      line('#265f37', 40, 68, 44, 76, 63, 70, 81, 52, 95);
      line('#66a645', 33, 66, 41, 73, 60, 67, 77, 49, 92);
      for (const [x, y] of [[62, 40], [77, 52], [63, 65], [78, 73], [64, 84], [48, 94]]) oval(x, y, 4, 4, '#add66a', '#458136');
      glint(56, 41, .74);
      break;
  }
  ctx.restore();
}

// 沿不透明像素的边界走一圈，保留原画外形，略去不连在本体上的吊环。
function silhouette(ctx) {
  const size = 32, step = 4, row = size + 1;
  const { data } = ctx.getImageData(0, 0, 128, 128);
  const solid = (x, y) => x >= 0 && x < size && y >= 0 && y < size &&
    data[((x * step + 2) + (y * step + 2) * 128) * 4 + 3] > 128;
  const edges = new Map();
  const edge = (a, b) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push(b);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!solid(x, y)) continue;
    const a = x + y * row, b = a + 1, c = a + row, d = c + 1;
    if (!solid(x, y - 1)) edge(a, b);
    if (!solid(x + 1, y)) edge(b, d);
    if (!solid(x, y + 1)) edge(d, c);
    if (!solid(x - 1, y)) edge(c, a);
  }

  let outline = [], largest = 0;
  while (edges.size) {
    const start = edges.keys().next().value;
    const path = [];
    let current = start;
    do {
      path.push(new Vector2((current % row - 16) / size, (16 - Math.floor(current / row)) / size));
      const next = edges.get(current);
      const last = current;
      current = next?.pop();
      if (!next?.length) edges.delete(last);
    } while (current != null && current !== start);
    if (current !== start || path.length < 4) continue;
    const area = Math.abs(path.reduce((sum, p, i) => sum + p.cross(path[(i + 1) % path.length]), 0));
    if (area > largest) { largest = area; outline = path; }
  }
  // 只保留转折点。单位画片在制成网格时统一换算成米。
  return outline.filter((p, i) => {
    const a = outline[(i + outline.length - 1) % outline.length], b = outline[(i + 1) % outline.length];
    return (p.x - a.x) * (b.y - p.y) !== (p.y - a.y) * (b.x - p.x);
  });
}

const heirloomTones = ['#38818d','#a73f47','#7895a9','#a0d5df','#c7a16c','#a37454',
  '#bf5140','#b9cad2','#456f56','#d5944a','#eee3c3','#bc8153','#dcac5d','#ae5359',
  '#cadae0','#b17943','#a06449','#965948','#cb9c57','#ba5b54','#e0be81','#6c9fb1','#467752','#aa4d55'];
const turned = new Map([
  [3, [[0,-.43],[.11,-.39],[.28,-.26],[.32,-.07],[.3,.16],[.2,.3],[.05,.39],[0,.39]]],
  [4, [[0,-.48],[.02,-.42],[.094,-.14],[.162,.2],[.135,.31],[.095,.36],[0,.36]]],
  [7, [[0,-.34],[.33,-.34],[.33,.15],[.26,.18],[0,.18]]],
  [8, [[0,-.39],[.17,-.36],[.32,-.23],[.36,-.06],[.32,.11],[.22,.22],[.1,.3],[0,.3]]],
  [13, [[0,-.28],[.37,-.28],[.34,-.22],[.27,-.16],[.21,.18],[.12,.29],[0,.29]]],
  [16, [[0,-.44],[.16,-.37],[.23,-.21],[.23,.06],[.27,.18],[.18,.28],[0,.32]]],
  [19, [[0,-.36],[.14,-.32],[.25,-.2],[.29,-.06],[.26,.14],[.15,.29],[0,.36]]],
  [20, [[0,-.39],[.17,-.39],[.2,-.09],[.37,-.04],[.28,.14],[.16,.27],[0,.29]]],
  [22, [[0,-.4],[.25,-.34],[.31,-.19],[.33,-.02],[.26,.19],[.15,.29],[0,.35]]],
]);
turned.set(24, turned.get(8));

function paintedSurface(size, paint) {
  if (!globalThis.document) return {};
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const draw = (source, backing) => {
    ctx.clearRect(0, 0, size, size);
    source(ctx);
    if (backing) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = backing;
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = 'source-over';
    }
    map.needsUpdate = true;
  };
  draw(paint);
  return { ctx, map, draw };
}

function projection(geometry, scale = 1, offset = 0) {
  const positions = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, .5 + positions.getX(i) * scale, .5 + positions.getY(i) * scale + offset);
  }
  return geometry;
}

function hook(parent, y) {
  const brass = new MeshStandardMaterial({ color: 0xb8894a, metalness: .85, roughness: .38 });
  const loop = new Mesh(new TorusGeometry(.01, .0017, 5, 12), brass);
  loop.position.y = y + .014;
  loop.rotation.y = .26;
  const cap = new Mesh(new CylinderGeometry(.009, .012, .013, 10), brass);
  cap.position.y = y + .003;
  parent.add(loop, cap);
  return brass;
}

function reflection(group, materials, ...reflectors) {
  if (!materials) return;
  group.userData.disposePaint = materials.onEnvironment(map => {
    for (const material of reflectors) {
      material.envMap = map;
      material.envMapIntensity = .38;
      material.needsUpdate = true;
    }
  });
}

export function createHeirloom(parent, id, materials) {
  const group = new Group();
  group.name = 'house-heirloom-' + id;
  parent.add(group);
  const tint = heirloomTones[id - 1] ?? '#b8894a';
  const paint = ctx => drawHeirloom(ctx, id);
  const surface = paintedSurface(128, paint);
  const profile = turned.get(id), glass = !!profile || id === 23;
  let geometry, top, side;
  if (profile) {
    geometry = projection(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 24));
    surface.draw?.(paint, tint);
    top = profile.at(-1)[1];
  } else {
    const outline = surface.ctx ? silhouette(surface.ctx) : [];
    const shape = new Shape();
    if (outline.length > 2) {
      shape.setFromPoints(outline);
      shape.closePath();
    } else {
      shape.absellipse(0, 0, .31, .39, 0, Math.PI * 2);
    }
    geometry = projection(new ExtrudeGeometry(shape, {
      depth: id === 23 ? .125 : .032, bevelEnabled: true, bevelSize: .008, bevelThickness: .008,
      bevelSegments: 1, curveSegments: 12,
    }));
    top = .31;
    side = new MeshStandardMaterial({ color: tint, roughness: id === 23 ? .28 : .65, metalness: id === 23 ? .32 : .08,
      map: ([5, 18].includes(id) && materials?.texture('wood')) || null });
  }
  const face = new MeshPhysicalMaterial({
    color: surface.map ? 0xffffff : tint,
    map: surface.map ?? null, alphaTest: profile ? 0 : .12,
    metalness: glass ? .85 : .08, roughness: glass ? .12 : .78,
    roughnessMap: (glass && materials?.texture('glassRough')) || null, clearcoat: glass ? 1 : .12,
    sheen: [2, 14].includes(id) ? .55 : 0, sheenRoughness: .83, sheenColor: 0xd8c7a6,
  });
  const size = .19;
  geometry.scale(size, size, size);
  const body = new Mesh(geometry, side ? [face, side] : face);
  body.castShadow = true;
  group.add(body);
  const brass = hook(group, top * size);
  reflection(group, materials, face, brass);
  return group;
}

export function createYearGlass(parent, materials, draw) {
  const group = new Group();
  parent.add(group);
  const surface = paintedSurface(256, draw);
  const profile = Array.from({ length: 17 }, (_, i) => {
    const a = Math.PI * i / 16;
    return new Vector2(.105 * Math.sin(a), -.102 * Math.cos(a));
  });
  const geometry = projection(new LatheGeometry(profile, 24), 3.95, -.03);
  const face = new MeshPhysicalMaterial({ color: surface.map ? 0xffffff : 0x486488, map: surface.map ?? null,
    roughnessMap: materials?.texture('glassRough') ?? null, metalness: .85, roughness: .12, clearcoat: 1 });
  const body = new Mesh(geometry, face);
  body.castShadow = true;
  group.add(body);
  reflection(group, materials, face, hook(group, .101));
  group.userData.updatePaint = paint => surface.draw?.(paint, '#3f536d');
  group.userData.updatePaint(draw);
  return group;
}
