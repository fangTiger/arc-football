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
  const sparks = layer(90_000, 13), mirror = layer(60_000, 13), glow = layer(400, 380), halo = layer(4, 52);
  const ball = find(o => o.geometry?.type === 'IcosahedronGeometry' && o.geometry.parameters.radius === 3.6)?.[1];
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const directions = shells.map((shell, k) => Array.from({ length: shell.count }, (_, i) => {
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
    // 降球加一圈暖光，零点后熄掉。
    if (ball && t < .4) { const e = ball.matrixWorld.elements, f = .5 + .15 * Math.cos(t * Math.PI * 2); const d = [camera[0] - e[12], camera[1] - e[13], camera[2] - e[14]], k = 6 / Math.hypot(...d); halo.add(e[12] + d[0] * k, e[13] + d[1] * k, e[14] + d[2] * k, f, f * .5, f * .16); }
    shells.forEach((shell, k) => {
      const e = t - shell.at;
      if (e < 0 || e > shell.climb + shell.life) return;
      const [x, y, z] = shell.burst, [r, g, b] = shell.color, [r2, g2, b2] = shell.tip ?? shell.color;
      if (e < shell.climb) {
        for (let i = 0; i < 14; i++) {
          const u = (e - i * .016) / shell.climb;
          if (u < 0) break;
          const h = 1 - (1 - u) ** 2, f = (1 - i / 14) * .8;
          sparks.add(shell.from[0] + (x - shell.from[0]) * u, shell.from[1] + (y - shell.from[1]) * h, shell.from[2] + (z - shell.from[2]) * u, f, f * .72, f * .4);
        }
        return;
      }
      const s = e - shell.climb, willow = shell.kind === 'willow';
      if (s < .5) { const f = (1 - s / .5) ** 2 * .22; glow.add(x, y, z, r * f, g * f, b * f); }
      const trail = willow ? 12 : 7, step = willow ? .055 : .035;
      directions[k].forEach(([dx, dy, dz], i) => {
        for (let j = 0; j < trail; j++) {
          const q = s - j * step;
          if (q < 0) break;
          const spread = shell.radius * (1 - Math.exp(-q * (willow ? 1.7 : 2.6))), drop = (willow ? 20 : 13) * q * q;
          const fade = Math.max(0, 1 - s / (shell.life * (.78 + .22 * hash(k, i)))) ** .8 * (1 - j / trail) ** 1.5;
          if (fade < .015) break;
          const twinkle = shell.kind === 'crackle' && s > shell.life * .35 ? (hash(i, Math.floor(s * 24)) > .55 ? 1.9 : .15) : 1;
          const m = Math.min(1, s / shell.life * 1.7), f = fade * twinkle * 1.15;
          const px = x + dx * spread, py = y + dy * spread - drop, pz = z + dz * spread;
          if (py < 2) break;
          const cr = (r + (r2 - r) * m) * f, cg = (g + (g2 - g) * m) * f, cb = (b + (b2 - b) * m) * f;
          sparks.add(px, py, pz, cr, cg, cb);
          if (j === 0 && i % 2 === 0) reflect(camera, px, py, pz, cr * .22, cg * .22, cb * .22, k * 200 + i + Math.floor(t * 12) * .37);
        }
      });
    });
    sparks.end(); mirror.end(); glow.end(); halo.end();
    return { sparks: sparks.n, mirror: mirror.n };
  };
  return shells.length;
}

const palette = {
  // 线性空间颜色，叠加后仍要看得出色相，所以比屏幕取色更饱和。
  gold: [1, .42, .08], white: [1, .8, .55], red: [1, .05, .04], blue: [.08, .3, 1], teal: [.04, .8, .55], violet: [.48, .12, 1], pink: [1, .12, .36], green: [.1, .9, .16],
};

// 零点为 0 秒：开场齐放、中段错落、尾声金色垂柳加满天齐放。
export function buildSchedule(barges) {
  let seed = 20270101;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const shells = [], names = Object.keys(palette);
  const add = (burstAt, { kind, color, tip, x, height, radius, count, life }) => {
    const barge = barges[Math.floor(random() * barges.length)], climb = .95 + random() * .3;
    const center = x ?? barge[0] + (random() - .5) * 620;
    shells.push({ at: burstAt - climb, climb, life: life ?? 2 + random() * .7, kind: kind ?? ['peony', 'peony', 'peony', 'crackle', 'crackle', 'ring'][Math.floor(random() * 6)],
      color: palette[color ?? names[Math.floor(random() * names.length)]], tip: tip && palette[tip],
      from: [center * .9 + barge[0] * .1, 4, barge[2]], burst: [center, height ?? 250 + random() * 290, barge[2] + (random() - .5) * 220],
      radius: radius ?? 90 + random() * 70, count: count ?? 120 });
    const shell = shells.at(-1);
    if (shell.kind === 'ring') Object.assign(shell, { radius: 62, count: 44, life: 1.5 });
  };
  const middle = barges.reduce((sum, b) => sum + b[0], 0) / barges.length;
  for (let i = -3; i <= 3; i++) add(.05 + Math.abs(i) * .1, { kind: 'peony', color: i % 2 ? 'white' : 'gold', x: middle + i * 230, height: 330 + (3 - Math.abs(i)) * 45, radius: 125, count: 130 });
  for (let at = .75; at < 6.2; at += .08 + random() * .07) add(at, { tip: random() > .6 ? 'gold' : undefined });
  for (let i = -2; i <= 2; i++) add(5.2 + Math.abs(i) * .12, { kind: 'willow', color: 'gold', x: middle + i * 290, height: 470, radius: 190, count: 150, life: 4.2 });
  for (let at = 6.2; at < 12.2; at += .07 + random() * .06) add(at, { tip: random() > .5 ? 'gold' : undefined });
  for (let i = -3; i <= 3; i++) add(8.1 + Math.abs(i) * .09, { kind: 'willow', color: i % 2 ? 'gold' : 'white', tip: 'gold', x: middle + i * 240, height: 440 + (i % 2 ? 0 : 70), radius: 200, count: 150, life: 4.6 });
  return shells.sort((a, b) => a.at - b.at);
}
