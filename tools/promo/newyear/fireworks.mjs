// 跨年短片专用烟花：只在录制页面里生效，数量是画面设计，不代表链上数据。
// 所有火花由时间直接算出，分镜可以并行录制，重录结果一致。
export function installFireworks(schedule) {
  const { shells, water } = schedule;
  const find = test => { for (const scene of window.__xvScenes) { let hit; scene.traverse(o => { if (!hit && test(o)) hit = o; }); if (hit) return [scene, hit]; } };
  // 借用线上烟花的点精灵材质，同时把线上那一份移出镜头，避免两套重叠。
  const [scene, source] = find(o => o.isPoints && o.material?.size === 8 && o.material.vertexColors && o.geometry.attributes.position.count === 2400);
  source.layers.set(31);
  const Geometry = source.geometry.constructor, Attribute = source.geometry.attributes.position.constructor, Points = source.constructor;
  const layer = (capacity, size) => {
    const geometry = new Geometry();
    geometry.setAttribute('position', new Attribute(new Float32Array(capacity * 3), 3).setUsage(35048));
    geometry.setAttribute('color', new Attribute(new Float32Array(capacity * 3), 3).setUsage(35048));
    const material = source.material.clone();
    material.size = size;
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 20;
    scene.add(points);
    const p = geometry.attributes.position, c = geometry.attributes.color;
    let n = 0;
    return {
      begin() { n = 0; },
      add(x, y, z, r, g, b) { if (n < capacity) { p.setXYZ(n, x, y, z); c.setXYZ(n++, r, g, b); } },
      end() { geometry.setDrawRange(0, n); p.needsUpdate = c.needsUpdate = true; },
      get n() { return n; },
    };
  };
  const sparks = layer(260_000, 13), mirror = layer(140_000, 13), glow = layer(600, 380), halo = layer(4, 52);
  const ball = find(o => o.geometry?.type === 'IcosahedronGeometry' && o.geometry.parameters.radius === 3.6)?.[1];
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const sky = find(o => o.name === 'city-sky')[1].material.uniforms;
  const night = ['hor', 'warm', 'mid'].map(key => [sky[key].value, sky[key].value.clone()]);
  // 把文字描成等距光点；从海面看城市时画面右侧是 -x，所以横向取反。
  const glyphs = shell => {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = 1200; canvas.height = 400;
    c.font = '700 380px Georgia, serif'; c.fontVariantNumeric = 'lining-nums'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(shell.text, 600, 210, 1160);
    const { data } = c.getImageData(0, 0, 1200, 400), points = [];
    for (let y = 0; y < 400; y += 11) for (let x = (y / 11 % 2) * 5; x < 1200; x += 11) if (data[(y * 1200 + x) * 4 + 3] > 128) points.push([-(x - 600) / 600 * shell.radius, (200 - y) / 600 * shell.radius, 0]);
    return points;
  };
  const directions = shells.map((shell, k) => shell.kind === 'text' ? glyphs(shell) : Array.from({ length: shell.count }, (_, i) => {
    const y = 1 - 2 * (i + .5) / shell.count, a = i * 2.399963 + hash(k, 1) * 6.28, r = Math.sqrt(1 - y * y);
    if (shell.kind === 'ring') { const t = i / shell.count * Math.PI * 2, tilt = .5 + hash(k, 2); return [Math.cos(t), Math.sin(t) * Math.cos(tilt), Math.sin(t) * Math.sin(tilt)]; }
    const v = .9 + hash(k, i + 9) * .14;
    return [Math.cos(a) * r * v, y * v, Math.sin(a) * r * v];
  }));
  const reflect = (camera, x, y, z, r, g, b, seed) => {
    // 把水下镜像点投到水面，这样岸线和楼宇能正常遮挡倒影。
    const [cx, cy, cz] = camera, u = (cy - 1) / (cy + y);
    const px = cx + (x - cx) * u, pz = cz + (z - cz) * u;
    if (pz > water.shore || ((px - water.island[0]) / water.island[2]) ** 2 + ((pz - water.island[1]) / water.island[3]) ** 2 < 1.02) return;
    // 波浪把倒影拉成竖向光带；离镜头太近的点会糊成光斑，按距离减弱。
    const near = Math.min(1, Math.max(0, (Math.hypot(px - cx, pz - cz) - 260) / 700));
    for (let j = 0; j < 3 && near > .02; j++) {
      const f = near * (1 - j * .28);
      mirror.add(px + (hash(seed, j + 3) - .5) * 22, 1.6, pz + (hash(seed, j + 11) - .5) * 260, r * f, g * f, b * f);
    }
  };
  window.__xvFireworks = (t, camera) => {
    sparks.begin(); mirror.begin(); glow.begin(); halo.begin();
    let flash = 0;
    // 降球加一圈暖光，零点后熄掉。
    if (ball && t < .4) { const e = ball.matrixWorld.elements, f = .5 + .15 * Math.cos(t * Math.PI * 2); const d = [camera[0] - e[12], camera[1] - e[13], camera[2] - e[14]], k = 6 / Math.hypot(...d); halo.add(e[12] + d[0] * k, e[13] + d[1] * k, e[14] + d[2] * k, f, f * .5, f * .16); }
    shells.forEach((shell, k) => {
      const e = t - shell.at;
      if (e < 0 || e > shell.climb + shell.life) return;
      const [x, y, z] = shell.burst, [r, g, b] = shell.color, [r2, g2, b2] = shell.tip ?? shell.color;
      if (shell.kind === 'comet') {
        // 从驳船斜射出的彗星，拖长尾，不炸开。
        for (let i = 0; i < 60; i++) {
          const q = e - i * .008;
          if (q < 0) break;
          const reach = (1 - Math.exp(-q * 1.5)) / 1.5, f = Math.max(0, 1 - e / shell.life) ** .7 * (1 - i / 60) ** 1.4 * .75;
          const px = shell.from[0] + shell.speed[0] * reach, py = shell.from[1] + shell.speed[1] * reach - 26 * q * q, pz = shell.from[2] + shell.speed[2] * reach;
          if (py < 2) break;
          sparks.add(px, py, pz, r * f, g * f, b * f);
          if (i % 9 === 0) reflect(camera, px, py, pz, r * f * .3, g * f * .3, b * f * .3, k * 200 + i + Math.floor(t * 12) * .37);
        }
        return;
      }
      if (e < shell.climb) {
        for (let i = 0; i < 26; i++) {
          const u = (e - i * .009) / shell.climb;
          if (u < 0) break;
          const h = 1 - (1 - u) ** 2, f = (1 - i / 26) * .6;
          sparks.add(shell.from[0] + (x - shell.from[0]) * u, shell.from[1] + (y - shell.from[1]) * h, shell.from[2] + (z - shell.from[2]) * u, f, f * .72, f * .4);
        }
        return;
      }
      const s = e - shell.climb, willow = shell.kind === 'willow';
      flash += (shell.radius / 125) ** 2 * Math.exp(-s * 3.2);
      if (shell.kind === 'text') {
        // 天幕字：从中心甩开到位，停住闪烁，最后化成金雨落下。
        const open = 1 - Math.exp(-s * 4.5), fall = Math.max(0, s - shell.life * .62);
        directions[k].forEach(([dx, dy], i) => {
          const lag = hash(i, 5), q = Math.max(0, fall - lag * .7), f = Math.max(0, 1 - q / 1.7) * (1.5 + .5 * Math.sin(t * 9 + lag * 40)) * 1.5;
          if (f < .02) return;
          for (let j = 0; j < 5; j++) {
            const o = 1 - Math.exp(-Math.max(0, s - j * .04) * 4.5), h = Math.max(0, q - j * .05), d = f * (1 - j / 5) ** 1.6;
            if (j && open > .985 && !q) break;
            sparks.add(x + dx * o, y + dy * o - 26 * h * h, z, r * d, g * d, b * d);
          }
          if (i % 2 === 0) reflect(camera, x + dx * open, y + dy * open, z, r * f * .2, g * f * .2, b * f * .2, k * 200 + i + Math.floor(t * 12) * .37);
        });
        return;
      }
      if (s < .5) { const f = (1 - s / .5) ** 2 * .22; glow.add(x, y, z, r * f, g * f, b * f); }
      const dim = shell.dim ?? 1, large = shell.radius > 140, trail = willow ? 16 : large ? 14 : 8, step = willow ? .042 : large ? .018 : .03;
      directions[k].forEach(([dx, dy, dz], i) => {
        for (let j = 0; j < trail; j++) {
          const q = s - j * step;
          if (q < 0) break;
          const spread = shell.radius * (1 - Math.exp(-q * (willow ? 1.7 : 2.6))), drop = (willow ? 20 : 13) * q * q;
          const fade = Math.max(0, 1 - s / (shell.life * (.78 + .22 * hash(k, i)))) ** .8 * (1 - j / trail) ** 1.5;
          if (fade < .015) break;
          const twinkle = shell.kind === 'crackle' && s > shell.life * .35 ? (hash(i, Math.floor(s * 24)) > .55 ? 1.9 : .15) : 1;
          const m = Math.min(1, s / shell.life * 1.7), f = fade * twinkle * 1.15 * dim;
          const px = x + dx * spread, py = y + dy * spread - drop, pz = z + dz * spread;
          if (py < 2) break;
          const cr = (r + (r2 - r) * m) * f, cg = (g + (g2 - g) * m) * f, cb = (b + (b2 - b) * m) * f;
          sparks.add(px, py, pz, cr, cg, cb);
          if (j === 0 && i % 2 === 0) reflect(camera, px, py, pz, cr * .22, cg * .22, cb * .22, k * 200 + i + Math.floor(t * 12) * .37);
        }
      });
    });
    sparks.end(); mirror.end(); glow.end(); halo.end();
    // 齐放时照亮地平线的云气，暗场时退回夜色。
    flash = 1 - Math.exp(-flash * .16);
    night.forEach(([value, base], i) => value.copy(base).multiplyScalar(1 + flash * [1.5, 1.7, .7][i]));
    return { flash, sparks: sparks.n, mirror: mirror.n };
  };
  return shells.length;
}

const palette = {
  // 线性空间颜色，叠加后仍要看得出色相，所以比屏幕取色更饱和。
  gold: [1, .42, .08], white: [1, .8, .55], red: [1, .05, .04], blue: [.08, .3, 1], teal: [.04, .8, .55], violet: [.48, .12, 1], pink: [1, .12, .36], green: [.1, .9, .16],
};

// 音乐重拍（零点为 0 秒）：第二乐段、停顿、总爆发、收尾长和弦。
export const beats = { rise: 15, hush: 20.2, burst: 22.5, chord: 27.3 };

// 零点为 0 秒：开场齐放 → 冷色错落 → 贴海扇面 → 暖色加密 → 停一拍 → 总爆发 → 金色垂柳和天幕 2027。
export function buildSchedule(barges) {
  let seed = 20270101;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const shells = [], pick = list => list[Math.floor(random() * list.length)];
  const middle = barges.reduce((sum, b) => sum + b[0], 0) / barges.length;
  const add = (burstAt, { kind, colors, color, tip, x, z, height, radius, count, life, climb = .95 + random() * .3, width = 620, dim }) => {
    const barge = pick(barges), center = x ?? barge[0] + (random() - .5) * width;
    const shell = { at: burstAt - climb, climb, life: life ?? 2 + random() * .7, kind: kind ?? pick(['peony', 'peony', 'peony', 'crackle', 'crackle', 'ring']),
      color: palette[color ?? pick(colors ?? Object.keys(palette))], tip: tip && palette[tip],
      from: [center * .9 + barge[0] * .1, 4, barge[2]], burst: [center, height ?? 250 + random() * 290, z ?? barge[2] + (random() - .5) * 220],
      radius: radius ?? 90 + random() * 70, count: count ?? 120, dim };
    if (shell.kind === 'ring') Object.assign(shell, { radius: 62, count: 44, life: 1.5 });
    shells.push(shell);
  };
  // 齐放：左右对称，由中间向两侧点开。
  const row = (at, half, gap, spec) => { for (let i = -half; i <= half; i++) add(at + Math.abs(i) * (spec.step ?? .1), { ...spec, color: spec.pair[Math.abs(i) % 2], x: middle + i * gap, height: spec.height + (half - Math.abs(i)) * (spec.arch ?? 0) }); };
  const fill = (from, to, gap, spec) => { for (let at = from; at < to; at += gap * (.7 + random() * .6)) add(at, { ...spec, tip: random() < (spec.gilded ?? .4) ? 'gold' : undefined }); };
  // 三条驳船同时甩出彗星扇面，sweep 不为零时从一侧扫到另一侧。
  const fan = (at, colors, sweep = 0, power = 640) => barges.forEach((barge, b) => {
    for (let i = -4; i <= 4; i++) {
      const angle = i * .19, delay = (i * Math.sign(sweep) + 4) * Math.abs(sweep);
      shells.push({ kind: 'comet', at: at + delay, climb: 0, life: 1.7, color: palette[colors[(i + 4 + b) % colors.length]], from: [barge[0], 4, barge[2]], burst: [barge[0], 200, barge[2]],
        speed: [Math.sin(angle) * power, Math.cos(angle) * power, 0], radius: 40, count: 1, lead: i === -4 });
    }
  });
  const { rise, hush, burst, chord } = beats;

  row(.05, 3, 230, { kind: 'peony', pair: ['gold', 'white'], height: 330, arch: 45, radius: 125, count: 130 });
  fill(.75, 5.2, .11, {});
  row(5.2, 2, 290, { kind: 'willow', pair: ['gold', 'gold'], height: 470, radius: 190, count: 150, life: 4.2, step: .12 });
  fill(5.6, 9.6, .09, { radius: 135, count: 140, colors: ['blue', 'violet', 'teal', 'white'], gilded: .1 });

  for (const [i, at] of [9.7, 10.6, 11.5, 12.4, 13.3].entries()) fan(at, i % 2 ? ['teal', 'white'] : ['gold', 'pink'], (i % 2 ? -1 : 1) * .05);
  fill(9.8, 14.2, .13, { colors: ['pink', 'violet', 'gold', 'teal'] });

  row(rise, 4, 220, { kind: 'peony', pair: ['red', 'gold'], tip: 'gold', height: 350, arch: 34, radius: 145, count: 150, step: .07 });
  fan(rise, ['gold', 'white']);
  fill(rise + .5, hush - .7, .075, { colors: ['red', 'gold', 'white', 'pink', 'green'], width: 800 });
  fan(16.8, ['gold', 'red'], .04); fan(18.5, ['white', 'gold'], -.04);
  row(hush - 1.1, 2, 330, { kind: 'willow', pair: ['gold', 'white'], tip: 'gold', height: 500, radius: 200, count: 150, life: 3.1, step: .1 });

  // 停一拍：只剩一整排尾焰升空，重拍上同时炸开。
  for (let i = -5; i <= 5; i++) add(burst + Math.abs(i) * .012, { kind: 'peony', color: i % 2 ? 'gold' : 'white', tip: 'gold', x: middle + i * 190, height: 390 + (i % 2 ? 0 : 110), radius: 185, count: 210, life: 2.9, climb: 1.35 });
  fan(burst, ['gold', 'white'], 0, 760);
  fill(burst + .35, chord - .1, .042, { width: 1050, count: 130, gilded: .5 });
  for (let i = 0; i < 5; i++) fan(burst + .9 + i * .8, i % 2 ? ['red', 'gold'] : ['white', 'teal'], (i % 2 ? -1 : 1) * .03, 760);
  row(burst + 1.6, 3, 300, { kind: 'peony', pair: ['red', 'violet'], tip: 'gold', height: 430, arch: 30, radius: 180, count: 190, step: .06 });
  row(burst + 3.2, 3, 290, { kind: 'crackle', pair: ['gold', 'pink'], tip: 'white', height: 420, arch: 40, radius: 190, count: 190, step: .05 });

  // 收尾长和弦：金色垂柳铺满天幕，2027 在正中亮起。
  row(chord, 5, 210, { kind: 'willow', pair: ['gold', 'white'], tip: 'gold', height: 450, arch: 22, radius: 215, count: 170, life: 5.2, step: .05, z: -1200, dim: .5 });
  shells.push({ kind: 'text', text: '2027', at: chord - 1.1, climb: 1.1, life: 7.4, color: [1, .74, .36], from: [middle, 4, -1330], burst: [middle - 60, 372, -1500], radius: 440, count: 0 });
  row(chord + 1.5, 4, 270, { kind: 'willow', pair: ['gold', 'gold'], height: 540, radius: 210, count: 150, life: 5, step: .09, z: -1150, dim: .5 });
  fan(chord, ['gold', 'white'], 0, 700); fan(chord + 1.5, ['gold', 'gold'], .05, 620);
  return shells.sort((a, b) => a.at - b.at);
}
