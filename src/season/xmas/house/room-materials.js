import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { mulberry32 } from './room-random.js';
export { mulberry32 };


export function canvasSurface(width, height, color, repeat = false, linear = false) {
  if (!globalThis.document) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  }
  const map = new THREE.CanvasTexture(canvas);
  if (!linear) map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return { ctx, map };
}

function* specks(ctx, w, h, count, rng) {
  for (let index = 0; index < count; index++) {
    const alpha = .028 + rng() * .095;
    ctx.fillStyle = index % 2 ? 'rgba(255,246,231,' + alpha + ')' : 'rgba(26,19,18,' + alpha + ')';
    ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 2);
    if (index % 180 === 0) yield;
  }
}

function* wood(ctx, w, h, rng) {
  const knots = [[.24, .36], [.73, .69], [.51, .15]];
  for (let i = 0; i < 300; i++) {
    const base = i * h / 300;
    const phase = rng() * Math.PI * 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const angle = x / w * Math.PI * 2, wave = Math.sin(angle + phase) * 2 + Math.sin(angle * 2 + 1) * 1.4;
      let y = base + wave;
      for (const [kx, ky] of knots) {
        const dx = (x - kx * w) / 44, dy = (y - ky * h) / 18;
        y += Math.sign(dy) * 12 * Math.exp(-dx * dx - dy * dy);
      }
      if (x) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.lineWidth = i % 7 === 0 ? 2.4 : .5 + rng();
    ctx.strokeStyle = i % 3 ? 'rgba(36,21,15,' + (.08 + rng() * .21) + ')' : 'rgba(255,222,180,.37)';
    ctx.stroke();
    if (i % 12 === 0) yield;
  }
  for (const [x, y] of knots) {
    for (let ring = 2; ring < 8; ring++) {
      ctx.beginPath();
      ctx.ellipse(x * w, y * h, 4 + ring * 5, ring * 1.8, -.04, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(50,26,14,.14)';
      ctx.stroke();
    }
  }
}

const masonry = ['#8c4a3a', '#7a3f33', '#9a5a45', '#6e3a30', '#805345', '#906253'];

function* bricks(ctx, w, h, rng) {
  const rowHeight = h / 16;
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col <= 5; col++) {
      const x = (col + (row % 2) * .5) * w / 5, y = row * rowHeight;
      const notch = 3 + rng() * 7;
      ctx.beginPath();
      ctx.moveTo(x + 7 + notch, y + 4);
      ctx.lineTo(x + w / 5 - 11, y + 3);
      ctx.lineTo(x + w / 5 - 6, y + 9);
      ctx.lineTo(x + w / 5 - 7, y + rowHeight - 4);
      ctx.lineTo(x + 12, y + rowHeight - 5);
      ctx.lineTo(x + 5, y + rowHeight - 10);
      ctx.lineTo(x + 7, y + 10 + notch);
      ctx.closePath();
      const tint = masonry[Math.floor(rng() * masonry.length)];
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.lineWidth = 2.7;
      ctx.strokeStyle = '#482b2499';
      ctx.stroke();
    }
    yield;
  }
  yield* specks(ctx, w, h, 7600, rng);
}

function* wallpaper(ctx, w, h, rng) {
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = x % 16 ? 'rgba(104,76,53,.035)' : 'rgba(104,76,53,.10)';
    ctx.fillRect(x, 0, 1, h);
  }
  for (let row = -1; row <= 8; row++) {
    for (let col = -1; col <= 5; col++) {
      const x = (col + .5 * (row % 2)) * 128 + 19, y = row * 64 + 30;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(.57);
      ctx.fillStyle = '#9876514f';
      ctx.strokeStyle = '#98765163';
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.quadraticCurveTo(-3, 0, 0, -16);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse((i % 2 ? 1 : -1) * 4, 10 - i * 10, 2.6, 6.8, (i % 2 ? 1 : -1) * .78, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    }
    yield;
  }
  yield* specks(ctx, w, h, 1600, rng);
}

function* brushed(ctx, w, h, rng) {
  for (let i = 0; i < 380; i++) {
    ctx.fillStyle = i % 2 ? '#17292224' : '#c9bc8d36';
    ctx.fillRect(rng() * w, rng() * -32, .25 + rng() * 3.7, 56 + rng() * h);
    if (i % 35 === 0) yield;
  }
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = '#a2795048';
    ctx.fillRect(i % 2 ? rng() * 10 : w - rng() * 10, rng() * h, rng() * 4, rng() * 3);
  }
}

function* woven(ctx, w, h, rng, linen = false) {
  for (let x = 0; x <= w; x += 3) {
    ctx.fillStyle = linen ? '#f1e6d0a1' : '#e4ceaa59';
    ctx.fillRect(x, 0, 1, h);
    ctx.fillStyle = '#44311f36';
    ctx.fillRect(x + 1, 0, 1, h);
    if (x % 48 === 0) yield;
  }
  for (let y = 0; y <= h; y += 3) {
    for (let x = y % 2 ? 0 : 3; x < w; x += 6) {
      ctx.fillStyle = 'rgba(255,240,215,' + (.16 + rng() * .32) + ')';
      ctx.fillRect(x, y, 4, 1);
      ctx.fillStyle = '#3e2b2138';
      ctx.fillRect(x, y + 1, 4, 1);
    }
    if (y % 48 === 0) yield;
  }
}

function* fibers(ctx, w, h, rng, count = 3000, long = false) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w, y = rng() * h, angle = rng() * 2 * Math.PI, length = (1 + rng() * 3) * (long ? 2.2 : 1);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(angle + .3) * length * .5, y + Math.sin(angle + .3) * length * .5,
      x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.strokeStyle = i % 2 ? '#ffecd59b' : '#3b2e222e';
    ctx.lineWidth = long ? .55 : .8;
    ctx.stroke();
    if (i % 90 === 0) yield;
  }
}

function* stains(ctx, w, h, rng, dark = '#58433323', light = '#fff3dc35') {
  for (let i = 0; i < 110; i++) {
    const x = rng() * w, y = rng() * h, radius = 4 + rng() * Math.min(w, h) * .16;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, i % 2 ? dark : light);
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    if (i % 12 === 0) yield;
  }
}

function* leather(ctx, w, h, rng) {
  yield* stains(ctx, w, h, rng, '#31180854', '#e5bc8a50');
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 1700; i++) {
    const x = rng() * w, y = rng() * h, n = 2 + rng() * 3;
    ctx.strokeStyle = i % 2 ? '#301b1533' : '#c9986a48';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + n, y + n * .25);
    ctx.lineTo(x + n * 1.7, y - n);
    ctx.stroke();
    if (i % 120 === 0) yield;
  }
}

function* rug(ctx, w, h, rng) {
  const center = w / 2;
  const colors = ['#2f3d55', '#38465d', '#5f6265', '#c9b593', '#8f6a54', '#9a5236'];
  for (let ring = 0; ring < 56; ring++) {
    const radius = 4.1 + ring * 9.13;
    const count = Math.max(5, Math.round(radius * Math.PI / 5.9));
    const tones = ring > 48 ? [0, 1, 2, 3, 2, 4, 3][ring - 49] : ring === 40 ? 5 : ring % 7 < 5 ? 0 : 1;
    for (let stitch = 0; stitch < count; stitch++) {
      const theta = (stitch + .5 * (ring % 2)) / count * 2 * Math.PI;
      const r = radius + .9 * (stitch / count - .5);
      ctx.beginPath();
      ctx.ellipse(center + Math.sin(theta) * r, center + Math.cos(theta) * r,
        5.35, 3.8, -theta + (stitch % 3 - 1) * .36, 0, 2 * Math.PI);
      ctx.fillStyle = colors[tones];
      ctx.fill();
      ctx.strokeStyle = stitch % 3 ? '#12182838' : '#eee2c131';
      ctx.lineWidth = .65 + rng() * .64;
      ctx.stroke();
      if (stitch && stitch % 120 === 0) yield;
    }
    yield;
  }
  yield* specks(ctx, w, h, 6000, rng);
}

function* knit(ctx, w, h) {
  ctx.fillStyle = '#d5b794';
  ctx.fillRect(0, 0, w, h);
  for (const [color, line, width] of [['#3b4659a8', 28, 17], ['#8e463e96', 58, 8], ['#f0d2a68a', 46, 3], ['#313c4ba1', 75, 2]]) {
    ctx.fillStyle = color;
    for (let i = 0; i < w; i += 84) {
      ctx.fillRect(i + line, 0, width, h);
      ctx.fillRect(0, i + line, w, width);
    }
  }
  for (let y = 4; y < h; y += 8) {
    for (let x = 3; x < w; x += 6) {
      ctx.strokeStyle = '#f1dcc329';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 2, y - 3);
      ctx.quadraticCurveTo(x - 2, y, x, y + 3);
      ctx.quadraticCurveTo(x + 2, y, x + 2, y - 3);
      ctx.stroke();
    }
    yield;
  }
}

function* gobo(ctx, w, h, rng) {
  const gradient = ctx.createRadialGradient(w * .51, h * .54, w * .16, w * .51, h * .54, w * .7);
  gradient.addColorStop(0, '#fff'); gradient.addColorStop(.62, '#dedede'); gradient.addColorStop(1, '#040404');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#333';
  ctx.fillRect(w * .5 - 4, h * .078, 8, h * .85);
  ctx.fillRect(w * .08, h * .45 - 4, w * .86, 8);
  for (let i = 0; i < 230; i++) {
    const angle = rng() * Math.PI * 2, radius = .38 + rng() * .11;
    ctx.fillStyle = '#1919193d';
    ctx.fillRect(w * (.5 + radius * Math.cos(angle)), h * (.5 + radius * Math.sin(angle)), 1 + rng() * 5, 1 + rng() * 4);
  }
}

function* frost(ctx, w, h, rng) {
  for (let seed = 0; seed < 95; seed++) {
    const edge = seed % 4, along = rng(), reach = 3 + rng() ** 3 * (along < .12 || along > .88 ? 41 : 22);
    const x = edge > 1 ? (edge === 2 ? 0 : w) : along * w;
    const y = edge < 2 ? (edge === 0 ? 0 : h) : along * h;
    const angle = [0, Math.PI, Math.PI / 2, -Math.PI / 2][edge] + (rng() - .5) * 1.12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, reach);
    for (let j = 4; j < reach; j += 5 + rng() * 8) {
      for (const side of [-1, 1]) {
        ctx.moveTo(0, j);
        ctx.lineTo(side * reach * .24 * (1 - j / reach), j + reach * .15);
      }
    }
    ctx.lineWidth = .45 + rng() * 1.35;
    ctx.strokeStyle = seed % 3 ? '#c9dde965' : '#91b4d157';
    ctx.stroke();
    ctx.restore();
    if (seed % 14 === 0) yield;
  }
}

const frac = x => x - Math.floor(x);

// 用同一组编织周期与砖缝尺寸直接计算高度，在 CPU 分行做 Sobel，避免从加速画布同步回读。
const heightFields = {
  brick(x, y, w, h, rng) {
    const row = y / h * 16;
    const col = x / w * 5 - (Math.floor(row) % 2) * .5;
    const edge = Math.min(frac(row) * 64, (1 - frac(row)) * 64, frac(col) * 204, (1 - frac(col)) * 204);
    return Math.min(1, Math.max(0, (edge - 3) * .16)) * (.88 + rng() * .18);
  },
  rug(x, y, w, h) {
    const dx = x / w - .5, dy = y / h - .5;
    const radius = Math.hypot(dx, dy) * 112;
    const theta = Math.atan2(dx, dy);
    return .30 + .29 * Math.sin(radius * Math.PI * 2 + theta) + .14 * Math.sin(theta * (9 + Math.round(radius) * 4) + radius * 4);
  },
  knit(x, y) {
    const width = Math.abs(frac(y / 8) - .5);
    return .46 + .10 * Math.cos((x / 6 + width) * Math.PI * 2) + .1 * Math.cos((x / 6 - width) * Math.PI * 2);
  },
  cable(x,y) {
    // 两股绞花交会时，一股隆起，另一股压低。
    const phase = y*.09, bend = 6*Math.sin(phase);
    const strand = center => Math.max(0,Math.cos((x-center)*Math.PI/12))**2;
    const lift = .5+.24*Math.cos(phase);
    return lift*strand(bend)+(1-lift)*strand(12-bend);
  },
  linen(x, y) {
    return .5 + .11 * Math.cos(x / 3 * Math.PI * 2) + .11 * Math.cos(y / 3 * Math.PI * 2) * Math.sin(x / 3 * Math.PI);
  },
};

function* toNormal(surface, w, h, rng, sample) {
  const input = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) input[y * w + x] = sample(x, y, w, h, rng);
    if (y % 12 === 0) yield;
  }
  const image = surface.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w, down = ((y + 1) % h) * w, row = y * w;
    for (let x = 0; x < w; x++) {
      const left = (x + w - 1) % w, right = (x + 1) % w;
      const dx = (input[up + left] + 2 * input[row + left] + input[down + left] -
        input[up + right] - 2 * input[row + right] - input[down + right]) * .32;
      const dy = (input[down + left] + 2 * input[down + x] + input[down + right] -
        input[up + left] - 2 * input[up + x] - input[up + right]) * .32;
      const scale = 127 / Math.hypot(dx, dy, 1), pixel = (row + x) * 4;
      image.data[pixel] = 128 + scale * dx;
      image.data[pixel + 1] = 128 + scale * dy;
      image.data[pixel + 2] = 128 + scale;
      image.data[pixel + 3] = 255;
    }
    if (y % 12 === 0) yield;
  }
  surface.putImageData(image, 0, 0);
}

const presets = {
  wood: { roughness: .83 },
  radioWood: { roughness: .67, clearcoat: .4, clearcoatRoughness: .42 },
  floor: { roughness: .65, clearcoat: .25, clearcoatRoughness: .5, envMapIntensity: .33 },
  brick: { color: 0xffffff, roughness: .93 },
  firebrick: { color: 0xffffff, roughness: .95, emissive: 0x8e2710, emissiveIntensity: .4 },
  wallpaper: { color: 0xffffff, roughness: .9 },
  paint: { color: 0xffffff, roughness: .72 },
  plaster: { color: 0xffffff, roughness: 1 },
  rug: { roughness: 1 },
  felt: { roughness: .96, sheen: .6, sheenRoughness: .8, sheenColor: 0xdfc8aa },
  knit: { roughness: .92, sheen: .5, sheenRoughness: .76, sheenColor: 0xe2c7ad, side: THREE.DoubleSide },
  velvet: { roughness: .88, color: 0x5a2a33, sheen: 1, sheenColor: 0xb0606e, sheenRoughness: .45, side: THREE.DoubleSide },
  linen: { roughness: .88, sheen: .45, sheenColor: 0xf4dbbd, sheenRoughness: .85 },
  leather: { roughness: .64 },
  paper: { roughness: .95 },
  brass: { color: 0xb8894a, metalness: 1, roughness: .51, envMapIntensity: .36 },
  iron: { color: 0x4a4341, metalness: .6, roughness: .83 },
  glass: { metalness: .85, roughness: .2, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: .38 },
  shade: { color: 0xcbbb9c, emissive: 0xffc98a, emissiveIntensity: 1.6, roughness: .92, side: THREE.DoubleSide },
  book: { roughness: .91 },
  bark: { roughness: .98 },
  rattan: { roughness: .87 },
  matte: { roughness: .84 },
};

function roomShader(material, kind, box) {
  const aligned = kind === 'wood' || kind === 'bark' || kind === 'floor';
  const density = { wood: [.83, 3.65], floor: [.72, 5.55], wallpaper: [.62, .9], brick: [.88, .88], paint: [.9, .62],
    bark: [1.3, 3.1], linen: [3.8, 3.8], book: [2.5, 2.5], felt: [3, 3] }[kind] || [1.3, 1.3];
  material.customProgramCacheKey = () => 'house-' + kind + (box ? '-box' : '');
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vRoomPoint;\n' + shader.vertexShader;
    shader.fragmentShader = 'varying vec3 vRoomPoint;\n' + shader.fragmentShader;
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', `
      #include <worldpos_vertex>
      vec4 roomPoint = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        roomPoint = instanceMatrix * roomPoint;
      #endif
      vRoomPoint = (modelMatrix * roomPoint).xyz;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float floorAO = mix(.71, 1., smoothstep(0., .45, vRoomPoint.y));
      float walls = min(4. - abs(vRoomPoint.x), vRoomPoint.z + 3.02);
      float ceilingAO = mix(.48, 1., smoothstep(0., .93, 3.35 - vRoomPoint.y));
      float wallAO = mix(.78, 1., smoothstep(0., .55, walls));
      diffuseColor.rgb *= floorAO * wallAO * ceilingAO;
    `);
    if (!box) return;
    const variables = 'varying vec3 vBoxPoint, vBoxScale, vBoxNormal; varying mat3 vBoxRotation;\n';
    shader.vertexShader = variables + shader.vertexShader;
    shader.fragmentShader = variables + shader.fragmentShader;
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 p = position * s;
        vec3 axis = abs(normal);
        vec2 texCoord = axis.x > .5 ? p.zy : axis.y > .5 ? p.xz : p.xy;
        ${aligned ? `vec2 dimensions = axis.x > .5 ? s.zy : axis.y > .5 ? s.xz : s.xy;
          if (dimensions.y > dimensions.x) texCoord = texCoord.yx;` : ''}
        float offset = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
        vec2 roomUv = texCoord * vec2(${density[0].toFixed(3)}, ${density[1].toFixed(3)}) ${kind === 'brick' || kind === 'wallpaper' ? '' : '+ vec2(offset, fract(offset * 7.31))'};
        vBoxPoint = p;
        vBoxScale = s;
        vBoxNormal = normal;
        vBoxRotation = normalMatrix * mat3(instanceMatrix[0].xyz / s.x, instanceMatrix[1].xyz / s.y, instanceMatrix[2].xyz / s.z);
        #ifdef USE_MAP
          vMapUv = roomUv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = roomUv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = roomUv;
        #endif
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      #ifdef USE_INSTANCING
        vec3 b = min(vec3(.006), vBoxScale * .26);
        vec3 edge = clamp((abs(vBoxPoint) - vBoxScale * .5 + b) / b, 0., 1.);
        normal = normalize(vBoxRotation * normalize(vBoxNormal + sign(vBoxPoint) * edge * (1. - abs(vBoxNormal)) * .78));
      #endif
    `);
  };
}

const textures = {
  wood: [1024, 256, '#ddd1bd', wood, true],
  woodRough: [1024, 256, '#c3c3c3', wood, true, true],
  bark: [512, 256, '#7b5841', wood, true],
  brick: [1024, 1024, '#6b5f55', bricks, true],
  brickNormal: [512, 512, '#8080ff', (c, w, h, r) => toNormal(c, w, h, r, heightFields.brick), true, true],
  firebrick: [512, 512, '#292023', function* (c, w, h, r) {
    yield* bricks(c, w, h, r);
    c.fillStyle = '#210f0fdc';
    c.fillRect(0, 0, w, h);
  }],
  fireGlow: [256, 256, '#000', function* (c, w, h) {
    const light = c.createRadialGradient(w / 2, h * .78, 0, w / 2, h * .78, w * .66);
    light.addColorStop(0, '#dd943c'); light.addColorStop(1, '#080303');
    c.fillStyle = light; c.fillRect(0, 0, w, h);
  }],
  wallpaper: [512, 512, '#d9c8a8', wallpaper, true],
  paint: [256, 256, '#34433c', brushed, true],
  paintRough: [256, 256, '#d3d3d3', brushed, true, true],
  plaster: [256, 256, '#cbb89c', stains, true],
  rug: [1024, 1024, '#242b3d', rug],
  rugNormal: [512, 512, '#8080ff', (c, w, h, r) => toNormal(c, w, h, r, heightFields.rug), false, true],
  felt: [256, 256, '#d6cbb9', fibers, true],
  feltRough: [256, 256, '#e1e1e1', fibers, true, true],
  knit: [252, 252, '#dbbf96', knit, true],
  knitNormal: [252, 252, '#8080ff', (c, w, h, r) => toNormal(c, w, h, r, heightFields.knit), true, true],
  linen: [256, 256, '#b8aa99', (c, w, h, r) => woven(c, w, h, r, true), true],
  linenNormal: [252, 252, '#8080ff', (c, w, h, r) => toNormal(c, w, h, r, heightFields.linen), true, true],
  leather: [512, 512, '#b9a38a', leather, true],
  leatherRough: [256, 256, '#c9c9c9', leather, true, true],
  paper: [256, 256, '#cdb393', (c, w, h, r) => fibers(c, w, h, r, 2100, true), true],
  brassRough: [256, 256, '#c0c0c0', stains, true, true],
  ironRough: [128, 128, '#c9c9c9', (c, w, h, r) => specks(c, w, h, 600, r), true, true],
  glassRough: [128, 128, '#d0d0d0', (c, w, h, r) => specks(c, w, h, 900, r), true, true],
  shadeGlow: [128, 128, '#e7b67b', function* (c, w, h, r) {
    const light = c.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, '#ae774e'); light.addColorStop(1, '#ffe9c3');
    c.fillStyle = light; c.fillRect(0, 0, w, h);
    yield* woven(c, w, h, r, true);
  }, true],
  rattan: [256, 256, '#b28553', woven, true],
  gobo: [256, 256, '#fff', gobo, false, true],
  frost: [512, 256, null, frost],
};

const colorMaps = { floor: 'wood', radioWood: 'wood', book: 'linen', shade: 'linen' };
const normalMaps = { brick: 'brickNormal', rug: 'rugNormal', linen: 'linenNormal', knit: 'knitNormal', shade: 'linenNormal' };
const roughnessMaps = { wood: 'woodRough', radioWood: 'woodRough', floor: 'woodRough', paint: 'paintRough', felt: 'feltRough', leather: 'leatherRough',
  brass: 'brassRough', iron: 'ironRough', glass: 'glassRough' };
const reflective = ['floor', 'brass', 'glass'];

export function createRoomMaterials(renderer) {
  const resources = new Set(), maps = new Map(), materials = new Map(), jobs = [], envListeners = new Set();
  const runIdle = globalThis.requestIdleCallback?.bind(globalThis) || (fn => setTimeout(() => fn(), 0));
  const cancelIdle = globalThis.cancelIdleCallback?.bind(globalThis) || clearTimeout;
  let scheduled, environment, completeTextures, completeEnvironment, preparing;
  let cpu = 0, longest = 0, bytes = 0, environmentMs = 0, closed = false;
  function own(resource) {
    if (resource) resources.add(resource);
    return resource;
  }

  function schedule(fn, options) {
    return preparing ? setTimeout(fn, 0) : runIdle(fn, options);
  }
  function cancel(id) {
    if (id != null) (preparing ? clearTimeout : cancelIdle)(id);
  }
  function enqueue() {
    if (scheduled != null || closed) return;
    scheduled = schedule(deadline => {
      scheduled = undefined;
      const started = performance.now();
      let elapsed;
      try {
        do {
          if (jobs[0].next().done) jobs.shift();
          elapsed = performance.now() - started;
        } while (jobs.length && elapsed < 5 && (deadline?.timeRemaining() ?? 6) > .6);
      } catch (error) {
        if (!completeTextures) throw error;
        completeTextures.reject(error);
        return;
      }
      cpu += elapsed;
      longest = Math.max(longest, elapsed);
      if (jobs.length) enqueue();
      else completeTextures?.resolve();
    }, { timeout: 90 });
  }

  function deferTexture(w, h, color, draw, { repeat = false, linear = false, seed = 0x4d1b3 } = {}) {
    const surface = canvasSurface(w, h, color, repeat, linear);
    if (!surface) return null;
    const { ctx, map } = surface;
    own(map);
    bytes += w * h * 4 * (4 / 3);
    jobs.push((function* () {
      const steps = draw(ctx, w, h, mulberry32(seed));
      if (steps) yield* steps;
      map.needsUpdate = true;
    })());
    enqueue();
    return map;
  }

  function texture(kind) {
    if (maps.has(kind)) return maps.get(kind);
    if (!textures[kind]) return null;
    const [w, h, color, draw, repeat, linear] = textures[kind];
    const map = deferTexture(w, h, color, draw, { repeat, linear, seed: 0x4d1b3 + kind.length * 1337 });
    maps.set(kind, map);
    return map;
  }

  function prepareEnvironment() {
    pendingEnv = undefined;
    const started = performance.now();
    const source = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    try {
      const target = own(pmrem.fromScene(source, .06, .1, 100, { size: 128 }));
      bytes += target.width * target.height * 8;
      environment = target.texture;
      for (const callback of envListeners) callback(environment);
      envListeners.clear();
      completeEnvironment?.resolve();
    } catch (error) {
      if (!completeEnvironment) throw error;
      completeEnvironment.reject(error);
    } finally {
      source.dispose();
      pmrem.dispose();
      environmentMs = performance.now() - started;
    }
  }
  let pendingEnv = renderer ? runIdle(prepareEnvironment, { timeout: 180 }) : undefined;

  function onEnvironment(callback) {
    if (environment) {
      callback(environment);
      return () => {};
    }
    envListeners.add(callback);
    return () => envListeners.delete(callback);
  }

  function get(kind = 'matte', box = false) {
    const key = kind + (box ? '-box' : '');
    if (materials.has(key)) return materials.get(key);
    if (kind === 'glow') {
      const material = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 1.65) }));
      material.name = 'house-' + key;
      materials.set(key, material);
      return material;
    }
    const params = presets[kind] || presets.matte;
    const Material = 'clearcoat' in params || 'sheen' in params ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const material = own(new Material({
      ...params, map: texture(colorMaps[kind] || kind), normalMap: texture(normalMaps[kind]), roughnessMap: texture(roughnessMaps[kind]),
    }));
    material.name = 'house-' + key;
    if (kind === 'firebrick') material.emissiveMap = texture('fireGlow');
    if (kind === 'shade') material.emissiveMap = texture('shadeGlow');
    const scale = { brick: .68, rug: .59, linen: .37, knit: .51, shade: .35 }[kind];
    if (scale) material.normalScale.setScalar(scale);
    roomShader(material, kind, box);
    if (reflective.includes(kind)) onEnvironment(map => {
      material.envMap = map;
      material.needsUpdate = true;
    });
    materials.set(key, material);
    return material;
  }

  return {
    get, texture, deferTexture, own, onEnvironment, owns: resource => resources.has(resource),
    ready() {
      // 加载遮罩内按短任务推进纹理，避免高刷新率下长期等不到空闲回调。
      cancel(scheduled);
      cancel(pendingEnv);
      preparing = true;
      scheduled = undefined;
      if (jobs.length) enqueue();
      if (pendingEnv != null) pendingEnv = schedule(prepareEnvironment);
      const textures = jobs.length && new Promise((resolve, reject) => { completeTextures = { resolve, reject }; });
      const lighting = pendingEnv != null && new Promise((resolve, reject) => { completeEnvironment = { resolve, reject }; });
      void Promise.allSettled([textures, lighting]).then(() => { preparing = false; });
      return { textures, lighting };
    },
    stats: () => ({ textureMs: cpu, textureSliceMs: longest, texturePending: jobs.length, textureBytes: bytes, environmentMs }),
    dispose() {
      closed = true;
      cancel(scheduled);
      cancel(pendingEnv);
      jobs.length = 0;
      for (const resource of resources) resource.dispose();
      resources.clear();
      envListeners.clear();
    },
  };
}
