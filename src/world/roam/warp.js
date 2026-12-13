export const WARP_MS = 1100;

const CHARGE_END = 250;
const EXIT_START = 800;
const clip = value => Math.max(0, Math.min(1, value));
const ease = (start, end, value) => {
  const u = clip((value - start) / (end - start));
  return u * u * (3 - 2 * u);
};

export function sampleWarp(milliseconds, reduced = false) {
  const elapsed = Math.max(0, Math.min(WARP_MS, milliseconds));
  const done = elapsed >= WARP_MS;
  if (reduced || done) return {
    phase: done ? 'idle' : 'fade', elapsed, done, arrive: elapsed >= (reduced ? 500 : 380),
    cover: done ? 0 : ease(0, 380, elapsed) * (1 - ease(550, WARP_MS, elapsed)),
    travel: 0, tunnel: 0, flash: 0, rush: 0, dolly: 0, shakeX: 0, shakeY: 0,
  };

  const charge = ease(0, CHARGE_END, elapsed);
  const enter = ease(225, 345, elapsed);
  const trip = clip((elapsed - CHARGE_END) / (EXIT_START - CHARGE_END));
  const running = enter * (1 - ease(755, EXIT_START, elapsed));
  const returnView = 1 - ease(EXIT_START, 1050, elapsed);
  return {
    phase: elapsed < CHARGE_END ? 'charge' : elapsed < EXIT_START ? 'tunnel' : 'exit',
    elapsed, done, arrive: elapsed >= 380,
    cover: ease(120, 320, elapsed) * (1 - ease(EXIT_START, 1045, elapsed)),
    travel: -.65 * charge + 28 * trip * trip * (1.6 - .6 * trip),
    tunnel: ease(45, CHARGE_END, elapsed) * (1 - ease(EXIT_START, 910, elapsed)),
    flash: .20 * (1 - ease(EXIT_START, EXIT_START + 26, elapsed)) * Number(elapsed >= EXIT_START),
    rush: ease(30, 330, elapsed) * returnView,
    dolly: 2.2 * charge * (1 - enter) - 2.5 * enter * returnView,
    shakeX: running * .075 * (Math.sin(elapsed * .079) + .27 * Math.sin(elapsed * .111)),
    shakeY: running * .050 * Math.sin(elapsed * .073 + .6),
  };
}

const TAU = Math.PI * 2;
const DEPTH = 11;
const NEAR = .45;
const wrap = (value, period) => ((value % period) + period) % period;
const noise = seed => {
  const value = Math.sin(seed * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

const stripStyles = [
  { color: '#90b0d9', opacity: .37, width: .6, count: 104 },
  { color: '#daebff', opacity: .58, width: 1, count: 86 },
  { color: '#f8fcff', opacity: .88, width: 1.65, count: 48 },
];

// 固定的圆柱面轴向光条和环段，只按深度循环，穿行中不新建粒子或纹理。
const strips = stripStyles.map(({ count }, band) => Array.from({ length: count }, (_, i) => {
  const seed = i + band * 125;
  const angle = (i + noise(seed + 79)) / count * TAU;
  return { x: Math.cos(angle), y: Math.sin(angle), z: noise(seed + 29) * DEPTH,
    length: .3 + noise(seed + 41) ** 2 * 3.7, radius: .94 + noise(seed + 97) * .15 };
}));
const rings = Array.from({ length: 22 }, (_, i) => ({ z: i / 22 * DEPTH,
  angle: noise(i + 300) * TAU, strong: i % 4 === 2 }));

function drawRings(ctx, frame, cx, cy, focal, cap) {
  for (const strong of [false, true]) {
    ctx.beginPath();
    for (const ring of rings) {
      if (ring.strong !== strong) continue;
      const z = NEAR + wrap(ring.z - frame.travel, DEPTH);
      const radius = focal / z;
      if (radius > cap) continue;
      // 各圈局部缺口和错相保留纵深，亮圈对应疏落的壁灯。
      for (let part = 0; part < 5; part++) {
        const angle = ring.angle + part * TAU / 5;
        const span = strong ? .61 + .38 * noise(part + ring.z) : .83;
        ctx.moveTo(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
        ctx.arc(cx, cy, radius, angle, angle + span);
      }
    }
    if (strong) {
      ctx.strokeStyle = '#a5c7f3';
      ctx.lineWidth = 5;
      ctx.globalAlpha = .16 * frame.tunnel;
      ctx.stroke();
    }
    ctx.strokeStyle = strong ? '#f6fbff' : '#a7c2e7';
    ctx.lineWidth = strong ? 1.55 : .7;
    ctx.globalAlpha = (strong ? .76 : .40) * frame.tunnel;
    ctx.stroke();
  }
}

function drawStrips(ctx, frame, cx, cy, focal, cap, edge) {
  const path = (list, offset = 0) => {
    ctx.beginPath();
    for (const strip of list) {
      const z = NEAR + wrap(strip.z - frame.travel, DEPTH);
      const start = focal * strip.radius / (z + strip.length * (.50 + frame.rush));
      const end = Math.min(cap, focal * strip.radius / z);
      if (start >= end || (offset && end < edge)) continue;
      const shift = offset * (end - edge) / edge;
      ctx.moveTo(cx + strip.x * start, cy + strip.y * start);
      ctx.lineTo(cx + strip.x * end - strip.y * shift, cy + strip.y * end + strip.x * shift);
    }
  };

  for (let band = 0; band < strips.length; band++) {
    const { color, opacity, width } = stripStyles[band];
    path(strips[band]);
    if (band === 2) {
      ctx.strokeStyle = '#bedafd';
      ctx.lineWidth = 4;
      ctx.globalAlpha = .17 * frame.tunnel;
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity * frame.tunnel;
    ctx.stroke();
  }

  // 两个很淡的偏色分量只落在画面外圈，核心保留白光。
  for (const [offset, color] of [[1.8, '#83b8ff'], [-1.8, '#d6cbf7']]) {
    path(strips[2], offset);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.globalAlpha = .19 * frame.tunnel * frame.rush;
    ctx.stroke();
  }
}

function drawAperture(ctx, frame, cx, cy, w, h) {
  const radius = h * (.27 + .13 * frame.rush + .27 * frame.flash);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(.09, '#ffffff');
  glow.addColorStop(.20, '#e7f4ffe0');
  glow.addColorStop(.38, '#b2d6ff55');
  glow.addColorStop(.66, '#6293ca1c');
  glow.addColorStop(1, '#6293ca00');
  ctx.fillStyle = glow;
  ctx.globalAlpha = .94 * frame.tunnel + .12 * frame.flash;
  ctx.fillRect(cx - radius, cy - radius, 2 * radius, 2 * radius);

  const haze = ctx.createRadialGradient(cx, cy, .15 * h, cx, cy, 1.1 * h);
  haze.addColorStop(0, '#587baf17');
  haze.addColorStop(.54, '#3b55783b');
  haze.addColorStop(1, '#03050a00');
  ctx.fillStyle = haze;
  ctx.globalAlpha = frame.tunnel * frame.cover;
  ctx.fillRect(0, 0, w, h);
}

export function makeWarp(parent) {
  const canvas = document.createElement('canvas');
  canvas.className = 'roam-warp';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  parent.prepend(canvas);
  const ctx = canvas.getContext('2d');

  return frame => {
    const hidden = !frame || frame.done;
    if (canvas.hidden !== hidden) canvas.hidden = hidden;
    if (hidden) return;
    if (canvas.dataset.phase !== frame.phase) canvas.dataset.phase = frame.phase;
    if (!ctx) {
      canvas.style.backgroundColor = `rgb(3 7 15 / ${frame.cover})`;
      return;
    }
    const scale = Math.min(.78, 1240 / Math.max(1, canvas.clientWidth));
    const w = Math.max(1, Math.ceil(canvas.clientWidth * scale));
    const h = Math.max(1, Math.ceil(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#03070f';
    ctx.globalAlpha = frame.cover;
    ctx.fillRect(0, 0, w, h);
    if (frame.tunnel > 0) {
      const cx = w * .50 + frame.shakeX * .042 * w;
      const cy = h * .475 + frame.shakeY * .06 * h;
      const focal = h * (.89 + .16 * frame.rush);
      const cap = .64 * Math.hypot(w, h);
      drawAperture(ctx, frame, cx, cy, w, h);
      drawRings(ctx, frame, cx, cy, focal, cap);
      drawStrips(ctx, frame, cx, cy, focal, cap, h * .5);
    }
    if (frame.flash > 0) {
      ctx.fillStyle = '#f1f8ff';
      ctx.globalAlpha = frame.flash;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
  };
}
