import * as THREE from 'three';
import { candle } from './room-hearth.js';
import { canvasSurface, mulberry32 } from './room-materials.js';
import { plane } from './room-parts.js';

const wood = 0x775c48, trim = 0x4a3326, gold = 0xc7a06e;
const white = 0xffffff;

function wall(put, width, window = false) {
  if (window) {
    // 后墙留出真实窗洞，清晨窗光可以经过窗格到达地毯。
    put('box', white, -1.668, 2.119, 0, 4.762, 2.502, .09, 0, 0, 0, 'wallpaper');
    put('box', white, 3.864, 2.119, 0, .392, 2.502, .09, 0, 0, 0, 'wallpaper');
    put('box', white, 2.20, 3.084, 0, 2.973, .573, .09, 0, 0, 0, 'wallpaper');
  } else {
    put('box', white, 0, 2.119, 0, width, 2.502, .09, 0, 0, 0, 'wallpaper');
  }
  put('box', white, 0, .452, .015, width, .907, .105, 0, 0, 0, 'paint');
  for (let i = 0; i < width / .52; i++) {
    const x = -width / 2 + .52 * i;
    put('box', 0x8eab91, x, .456, .091, .045, .769, .048, 0, 0, 0, 'paint');
    put('box', white, x + .255, .449, .087, .372, .553, .036, 0, 0, 0, 'paint');
  }
  for (const y of [.094, .878, 3.218]) {
    put('box', trim, 0, y, .112, width, .137, .088, 0, 0, 0, 'wood');
    put('box', wood, 0, y + .05, .129, width, .032, .101, 0, 0, 0, 'wood');
  }
}

function harborPainting(pixels) {
  const surface = canvasSurface(384, 256, '#2d4358');
  if (!surface) return null;
  const { ctx, map } = surface, rng = mulberry32(1902);
  const w = 384, h = 256;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1b2e47'); sky.addColorStop(.55, '#566c7d'); sky.addColorStop(1, '#2e3d53');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const pixel = (x, y) => {
    const sx = Math.max(0, Math.min(pixels.width - 1, Math.round(x / w * (pixels.width - 1))));
    const sy = Math.max(0, Math.min(pixels.height - 1, Math.round((1 - y / h) * (pixels.height - 1))));
    return (sy * pixels.width + sx) * 4;
  };
  const luma = index => pixels.data[index] * .21 + pixels.data[index + 1] * .72 + pixels.data[index + 2] * .07;
  if (pixels) for (let i = 0; i < 2000; i++) {
    const x = rng() * w, y = rng() * h, p = pixel(x, y), size = 6 + rng() * 8;
    const angle = Math.atan2(luma(pixel(x, y + 4)) - luma(pixel(x, y - 4)),
      luma(pixel(x + 4, y)) - luma(pixel(x - 4, y))) + Math.PI / 2;
    const red = Math.min(222, 23 + pixels.data[p] * 1.34);
    const green = Math.min(223, 32 + pixels.data[p + 1] * 1.19);
    const blue = Math.min(231, 51 + pixels.data[p + 2] * 1.02);
    ctx.fillStyle = 'rgba(' + red + ',' + green + ',' + blue + ',.48)';
    ctx.beginPath();
    ctx.ellipse(x, y, size * .5, size * .21, angle, 0, 2 * Math.PI);
    ctx.fill();
  }

  // 雪脊和港口灯火覆盖在窗景取色的油画底子上。
  ctx.fillStyle = '#91a3ac70';
  ctx.beginPath();
  ctx.moveTo(0, 155);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, 132 + Math.sin(x * .027) * 17 + rng() * 8);
  ctx.lineTo(w, 171);
  ctx.lineTo(0, 171);
  ctx.fill();
  for (let i = 0; i < 35; i++) {
    const x = 12 + i * 10.65, y = 155 - rng() * 23, bw = 5 + rng() * 10, bh = 14 + rng() * 29;
    const color = ['#4a5057', '#5d5b59', '#405160', '#6c625c'][i % 4];
    ctx.fillStyle = color;
    ctx.fillRect(x, y - bh, bw, bh + 15);
    ctx.fillStyle = i % 2 ? '#a8b5bc' : '#b8bec1';
    ctx.beginPath();
    ctx.moveTo(x - 2, y - bh + 1);
    ctx.lineTo(x + bw * .51, y - bh - 7 - rng() * 5);
    ctx.lineTo(x + bw + 2, y - bh + 1);
    ctx.fill();
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = j % 2 ? '#e8b67eab' : '#d5c299bd';
      ctx.fillRect(x + 2 + rng() * (bw - 4), y - bh + 7 + rng() * bh * .71, 1 + rng() * 2.2, 2 + rng() * 2);
      ctx.fillStyle = '#ac996a7c';
      const reflection = 163 + rng() * 40;
      ctx.fillRect(x + rng() * 12 - 6, reflection, 2 + rng() * 10, .7 + rng() * 1.25);
    }
  }
  for (let i = 0; i < 780; i++) {
    const x = rng() * w, y = rng() * h;
    ctx.fillStyle = i % 7 ? '#f5efdf29' : '#d3e2efaf';
    ctx.fillRect(x, y, .65 + rng() * 1.5, .44 + rng() * 1.2);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = '#ead6b125';
    ctx.fillRect(x, 0, .8, h);
  }
  return map;
}

function frame(root, solids, pixels, materials) {
  const framePosition = [-.48, 2.398, -2.227];
  const put = solids.local(...framePosition);
  put('rounded', trim, 0, 0, 0, 1.521, .958, .096, 0, 0, 0, 'wood');
  for (const s of [-1, 1]) {
    put('rounded', gold, 0, s * .435, .065, 1.478, .069, .052, 0, 0, 0, 'brass');
    put('rounded', gold, s * .714, 0, .067, .071, .926, .049, 0, 0, 0, 'brass');
    put('rounded', 0xbe9c72, 0, s * .392, .077, 1.365, .016, .028, 0, 0, 0, 'wood');
    put('rounded', 0xbe9c72, s * .666, 0, .078, .018, .806, .028, 0, 0, 0, 'wood');
  }
  const art = plane(root, harborPainting(pixels), framePosition[0], framePosition[1], framePosition[2] + .055, 1.309, .768,
    { color: 0xaaa19b });
  art.name = 'harbour-oil-painting';
  materials?.own(art.material.map);
  for (let i = 0; i < 33; i++) {
    const x = -.687 + i * .043;
    for (const s of [-1, 1]) put('leaf', 0xe4c387, x, s * .438, .094, .038, .031, .019,
      s * .8, 0, 0, 'brass');
  }
}

function curtain(solids, put, side) {
  const fabric = new THREE.PlaneGeometry(.65, 2.161, 32, 40);
  const position = fabric.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    const tie = Math.exp(-(((y + .193) / .30) ** 2));
    const width = 1 - tie * .49;
    const folds = .050 * Math.sin((x / .65 + .5) * 2 * Math.PI * 6 + y * .85) * (1 - tie * .48);
    position.setXYZ(i, side * (1.369 + x * width + tie * .12), y + .013 * Math.sin(x * 19) * Math.max(0, -y),
      .198 + folds + .033 * Math.sin(y * 4));
  }
  fabric.computeVertexNormals();
  solids.custom(fabric, 'velvet', put.matrix, 0xffffff);
  put('ring', gold, side * 1.477, -.192, .201, .394, .083, .36, 0, Math.PI / 2, 0, 'brass');
  put('lathe', gold, side * 1.458, -.291, .305, .048, .151, .049, side * .1, 0, 0, 'brass');
  for (let i = 0; i < 7; i++) {
    put('cylinder', 0xc49a65, side * 1.456 + .008 * Math.cos(i), -.352, .310 + .012 * Math.sin(i),
      .005, .067, .005, .15 * Math.cos(i), .16 * Math.sin(i), 0, 'felt');
  }
}

export function windowView(root, solids, windowTexture, materials, pixels) {
  wall(solids.local(0, 0, -3.02), 8.1, true);
  wall(solids.local(-4, 0, .35, Math.PI / 2), 7.15);
  wall(solids.local(4, 0, .35, -Math.PI / 2), 7.15);
  wall(solids.local(0, 0, 3.843, Math.PI), 8.1);
  const put = solids.local();
  put('box', white, 0, 3.352, .25, 8.24, .121, 7.11, 0, 0, 0, 'plaster');
  for (let i = 0; i < 5; i++) put('box', 0x352b26, -3.6 + 1.8 * i, 3.209, .25, .149, .229, 7.11, 0, 0, 0, 'plaster');
  frame(root, solids, pixels, materials);

  const shelves = solids.local(-2.844, 0, -2.81);
  shelves('box', trim, 0, 1.94, 0, 1.584, 1.198, .098, 0, 0, 0, 'wood');
  const spines = [0x974e42, 0xbc9066, 0x45655a, 0x52617a, 0x7e493c, 0xbeae86];
  const rng = mulberry32(584);
  for (let j = 0; j < 3; j++) {
    const y = 1.398 + j * .365;
    shelves('rounded', wood, 0, y, .092, 1.68, .057, .357, 0, 0, 0, 'wood');
    let x = -.699;
    for (let i = 0; i < 13; i++) {
      const h = .16 + .12 * rng(), w = .059 + .046 * rng();
      const yaw = i % 4 ? .05 * (rng() - .5) : .18;
      if (i === 4 + 2 * j) {
        for (let k = 0; k < 3; k++) {
          shelves('box', spines[(j + k + 2) % 6], x + .072, y + .046 + .042 * k, .13,
            .24 - .013 * k, .039, .173 - .011 * k, 0, 0, .09 * k, 'book');
        }
        shelves('ball', 0xa78361, x + .061, y + .199, .126, .086, .108, .087, 0, 0, 0, 'brass');
        x += .245;
      }
      const tint = spines[Math.floor(rng() * spines.length)];
      const z = .114 + rng() * .042;
      shelves('box', tint, x + w / 2, y + .032 + h / 2, z, w, h, .174, yaw, 0, 0, 'book');
      if (i % 3) shelves('box', gold, x + w / 2 + .015 * yaw, y + .079 + h * .29, z + .09, w * .79, .008, .006, yaw, 0, 0, 'brass');
      x += w + .009;
      if (x > .685) break;
    }
  }
  shelves('rounded', wood, 0, 2.521, .091, 1.68, .083, .357, 0, 0, 0, 'wood');
  for (const s of [-1, 1]) shelves('rounded', wood, s * .761, 1.953, .094, .068, 1.102, .317, 0, 0, 0, 'wood');
  const hanging = solids.local(-3.85, 0, .092, Math.PI / 2);
  for (let i = -7; i <= 7; i++) {
    const high = .006 * i * i;
    hanging('box', 0x853c3b, i * .225, 2.033 + high, .056, .233, .012, .014, i * .053);
    if (i % 2) hanging('box', 0xb58359, i * .225, 2.044 + high, .068, .027, .091, .029, .16, 0, 0, 'wood');
  }

  const win = solids.local(2.201, 1.841, -2.832);
  const glass = plane(root, windowTexture, 2.201, 1.841, -2.832, 2.952, 1.842, {});
  glass.name = 'city-window';
  // 小窗把快照滤成蜡玻璃后的灯斑，也避免高对比像素穿过散景盖住前景。
  glass.material.customProgramCacheKey = () => 'house-frozen-window';
  glass.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec2 w = vMapUv;
        vec2 stepSize = vec2(.011, .017);
        vec3 filtered = texture2D(map, w).rgb * .20;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * .785398;
          filtered += texture2D(map, w + vec2(cos(a), sin(a)) * stepSize).rgb * .10;
        }
        float peak = max(filtered.r, max(filtered.g, filtered.b));
        filtered /= 1. + peak * .32;
        diffuseColor.rgb *= filtered + vec3(.004, .008, .016);
      #endif
    `);
  };
  const iceMap = materials?.texture('frost');
  if (iceMap) {
    const ice = plane(root, iceMap, 2.201, 1.841, -2.808, 2.95, 1.84,
      { transparent: true, opacity: .63, depthWrite: false });
    ice.name = 'window-frost';
  }
  for (const s of [-1, 1]) {
    win('rounded', trim, 1.48 * s, 0, .069, .112, 2.071, .165, 0, 0, 0, 'wood');
    win('rounded', trim, 0, .946 * s, .076, 3.108, .116, .19, 0, 0, 0, 'wood');
    win('box', wood, .491 * s, 0, .072, .049, 1.86, .089, 0, 0, 0, 'wood');
    curtain(solids, win, s);
  }
  win('box', wood, 0, -.024, .078, 2.998, .056, .097, 0, 0, 0, 'wood');
  win('rounded', wood, 0, -.992, .122, 3.29, .074, .361, 0, 0, 0, 'wood');
  win('cylinder', gold, 0, 1.091, .181, .046, 3.42, .046, Math.PI / 2, 0, 0, 'brass');
  for (const [i, x] of [-.99, -.693, -.208, .603, .913].entries()) candle(win, x, -.949, .21, [.47, .78, .54, .72, .42][i]);

  const positions = new THREE.Float32BufferAttribute(new Float32Array(248 * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', positions),
    new THREE.PointsMaterial({ color: 0xe4f1ff, size: .012, transparent: true, opacity: .55, depthWrite: false }));
  snow.name = 'window-snow';
  const mist = plane(root, null, 2.201, 1.841, -2.823, 2.945, 1.835, {
    color: 0xcfe0f5, transparent: true, opacity: .26, depthWrite: false,
  });
  mist.name = 'dawn-mist';
  snow.frustumCulled = false;
  snow.position.set(2.201, 1.841, -2.819);
  root.add(snow);
  const lights = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial({
    color: new THREE.Color(.46, .40, .31), transparent: true, depthWrite: false,
  }), 28);
  lights.position.set(2.201, 1.841, -2.816);
  lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(lights);
  const matrix = new THREE.Matrix4();
  return (now, morning, lit, eve) => {
    mist.visible = !!morning;
    snow.geometry.setDrawRange(0, eve ? positions.count : 156);
    glass.material.color.set(morning ? 0x829ab3 : 0x40536d);
    const time = now * .001;
    for (let i = 0; i < snow.geometry.drawRange.count; i++) {
      positions.setXYZ(i, 2.718 * ((i * .618033989) % 1 - .5) + Math.sin(i * 7.32 + time) * .081,
        .88 - (time * (.153 + i % 13 * .023) + i * .4291) % 1.76, 0);
    }
    positions.needsUpdate = true;
    for (let i = 0; i < lights.count; i++) {
      const distant = i < 16, frac = distant ? i / 16 : (i - 16) / 12;
      const radius = distant || lit ? (.009 + Math.sin(time * 2.6 + i * 4.1) * .004) * (distant ? 1 : 1.3) : 0;
      matrix.makeScale(radius, radius, radius);
      matrix.setPosition((distant ? .37 : -.76) + Math.sin(i * 7.531) * frac * (distant ? .24 : .618),
        .694 - frac * 1.393, 0);
      lights.setMatrixAt(i, matrix);
    }
    lights.instanceMatrix.needsUpdate = true;
  };
}
