import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { batch, cube, instance, lit, surface } from '../market-scene.js';
import { lang, t } from '../../world/i18n-city.js';
import '../market-copy.js';
import { canvasTexture, localizedCanvasTexture } from '../scene-kit.js';

function addSteam(scene, sources, reduced) {
  const positions = [], phases = [];
  for (const [i, source] of sources.entries()) for (let j = 0; j < 6; j++) {
    positions.push(...source);
    phases.push(j / 6, i * 1.7 + j * 2.4);
  }
  const shape = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    .setAttribute('phase', new THREE.Float32BufferAttribute(phases, 2));
  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { time, tint: { value: new THREE.Color('#cbbeb3') } },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec2 phase;
      varying float alpha;
      void main() {
        float age = fract(time * .31 + phase.x);
        float curl = age * sin(phase.y + age * 3.);
        vec3 p = position + vec3(.27 * curl, age * 1.45, age * .14 * cos(phase.y));
        vec4 view = modelViewMatrix * vec4(p, 1.);
        alpha = smoothstep(0., .18, age) * (1. - smoothstep(.33, 1., age));
        alpha *= exp(-.0008 * view.z * view.z);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((205. + 245. * age) / -view.z, 2., 40.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float alpha;
      void main() {
        vec2 p = gl_PointCoord - .5;
        p.x += .10 * sin(p.y * 8.);
        float soft = 1. - smoothstep(.02, .25, dot(p, p));
        gl_FragColor = vec4(tint, soft * soft * alpha * .22);
      }`,
  });
  const steam = new THREE.Points(shape, material);
  steam.name = 'bazaar-steam';
  steam.frustumCulled = false;
  scene.add(steam);
  return seconds => { if (!reduced) time.value = seconds; };
}

export function addFoodCounters(scene, cooks, reduced) {
  const cabinets = batch(scene, cube, surface('#fff'), 84);
  const metal = batch(scene, new THREE.CylinderGeometry(1, 1, 1, 12), surface('#fff', { metalness: .3 }), 24);
  const bands = batch(scene, new THREE.TorusGeometry(1, .065, 5, 16).rotateX(-Math.PI / 2), surface('#fff'), 12);
  const wokProfile = [[.11, .01], [.19, .05], [.27, .12], [.34, .22], [.32, .22], [.25, .12], [.17, .06], [0, .06]];
  const woks = batch(scene, new THREE.LatheGeometry(wokProfile.map(p => new THREE.Vector2(...p)), 16),
    surface('#343c40', { metalness: .44, roughness: .47 }), 2);
  const sources = [];
  for (const [i, [x, , z]] of cooks.entries()) {
    const side = Math.sign(x), counter = x - side * .66;
    const box = (dx, y, dz, w, h, d, tint, tilt = 0) =>
      instance(cabinets, cabinets.count, counter + dx, y, z + dz, w, h, d, tint, 0, tilt);
    box(0, .49, 0, .57, .94, 1.48, '#674837');
    box(0, .98, 0, .77, .11, 1.64, '#a47a57');
    for (const dz of [-.50, 0, .50]) {
      box(-side * .29, .53, dz, .035, .63, .43, '#815849');
      box(-side * .315, .71, dz, .04, .036, .22, '#ad8960');
    }
    const stoveZ = z + .22;
    box(0, 1.09, .22, .60, .11, .84, '#4e4d4d');
    box(-side * .307, 1.09, .50, .037, .066, .06, '#bd845d');
    if (i % 3 === 0) {
      instance(woks, woks.count, counter, 1.15, stoveZ);
      instance(bands, bands.count, counter, 1.37, stoveZ, .328, .4, .328, '#778080');
      instance(metal, metal.count, counter, 1.257, stoveZ, .213, .024, .213, '#735741');
      for (const dz of [-.38, .38]) box(0, 1.335, .22 + dz, .12, .045, .17, '#434647');
      sources.push([counter, 1.36, stoveZ]);
    } else if (i % 3 === 1) {
      for (let j = 0; j < 3; j++) {
        const y = 1.20 + j * .11;
        instance(metal, metal.count, counter, y, stoveZ, .278, .106, .278, j === 0 ? '#98704a' : '#b28a53');
        instance(bands, bands.count, counter, y - .036, stoveZ, .268, .28, .268, '#d0ac72');
      }
      instance(metal, metal.count, counter, 1.493, stoveZ, .29, .045, .29, '#c0965d');
      box(0, 1.544, .22, .16, .065, .061, '#8d673f');
      sources.push([counter, 1.49, stoveZ]);
    } else {
      box(0, 1.18, .22, .54, .075, .71, '#584443');
      for (const dx of [-.21, .21]) box(dx, 1.265, .22, .05, .10, .70, '#777373');
      for (let j = 0; j < 6; j++) {
        const dz = -.043 + j * .103;
        box(0, 1.325, dz, .53, .016, .022, '#c3a26a');
        for (const dx of [-.10, .01, .12]) box(dx, 1.347, dz, .09, .06, .064, j % 2 ? '#a96136' : '#78483a', j * .09);
      }
      sources.push([counter, 1.34, stoveZ]);
    }
    box(0, 1.053, -.50, .47, .032, .37, '#655957');
    for (let j = 0; j < 2; j++) instance(metal, metal.count, counter + (j - .5) * .20, 1.115,
      z - .50, .085, .09, .085, i % 2 ? '#74928d' : '#a88462');
  }
  return addSteam(scene, sources, reduced);
}

export function addStreetProps(scene) {
  const boxes = batch(scene, cube, surface('#fff'), 360);
  const discs = batch(scene, new THREE.CylinderGeometry(1, 1, 1, 16), surface('#fff', { metalness: .24 }), 10);
  const shades = batch(scene, cube, lit('#dc9f64'), 2);
  const box = (...args) => instance(boxes, boxes.count, ...args);
  const disc = (...args) => instance(discs, discs.count, ...args);

  // 桌凳靠店面排列，留出摊牌下方和街心的通道。
  for (const [x, z, tint] of [[-5.84, 3.0, '#915454'], [5.83, 4.0, '#477d79'], [-5.87, -9.1, '#477d79'], [5.84, -5.7, '#915454']]) {
    box(x, .64, z, .81, .074, .83, '#9a785c');
    box(x, .54, z, .68, .13, .70, '#644c42');
    for (const dx of [-.31, .31]) for (const dz of [-.32, .32]) box(x + dx, .29, z + dz, .055, .52, .055, '#6c5852');
    for (const dz of [-.78, .78]) {
      box(x, .36, z + dz, .39, .077, .39, tint);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        box(x + sx * .148, .184, z + dz + sz * .148, .065, .33, .065, tint, 0, sx * .08);
      }
    }
  }
  // 备货架贴着店面，米袋与食材箱照亮店门之间的低处。
  for (const [x, z, tint] of [[-5.77, .2, '#704939'], [5.69, 1.2, '#62654f'], [-5.8, -6.3, '#714c44'], [5.72, -8.05, '#63524b']]) {
    box(x, .44, z, .79, .12, 1.55, '#916647');
    for (const dz of [-.62, .62]) box(x, .24, z + dz, .65, .36, .11, '#503936');
    for (const [i, dz] of [-.47, .012, .49].entries()) {
      const height = i === 1 ? .49 : .37;
      box(x, .50 + height / 2, z + dz, .64, height, .43, tint);
      for (const offset of [-.13, .13]) {
        box(x + offset, .514 + height, z + dz, .046, .04, .43, '#ae8160');
      }
      box(x, .62, z + dz + .219, .33, .097, .014, '#b59a71');
    }
    box(x, .18, z - .84, .56, .31, .38, '#8d765f', .16);
  }
  for (const [x, z] of [[-.36, 7.8], [2.03, -.8], [-1.85, -13.5]]) {
    disc(x, .045, z, .38, .037, .38, '#555459');
    disc(x, .066, z, .33, .015, .33, '#3f3d43');
    for (let i = -2; i <= 2; i++) box(x, .075, z + i * .111, .48 - Math.abs(i) * .069, .009, .034, '#6e6565', .15);
  }

  // 石座灯柱分列牌坊内侧，暖色灯罩沿用街上灯笼的色温。
  for (const side of [-1, 1]) {
    const x = side * 3.64, z = -25.65;
    box(x, .14, z, .72, .21, .72, '#5b5053');
    box(x, .35, z, .57, .23, .57, '#706164');
    box(x, .80, z, .31, .68, .31, '#67575a');
    box(x, 1.16, z, .54, .12, .54, '#76584e');
    instance(shades, shades.count, x, 1.41, z, .37, .41, .37);
    for (const dx of [-.21, .21]) for (const dz of [-.21, .21]) {
      box(x + dx, 1.41, z + dz, .05, .43, .05, '#573f39');
    }
    box(x, 1.65, z, .61, .11, .61, '#654c47');
    box(x, 1.75, z, .43, .10, .43, '#765954');
    disc(x, 1.85, z, .103, .11, .103, '#77564a');
  }
  addWallDetails(scene, box);
}

function addWallDetails(scene, box) {
  const fans = batch(scene, new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2), surface('#fff'), 8);
  const wires = [];
  for (const side of [-1, 1]) for (const [i, z] of [4.2, -4.2, -13.8, -22.6].entries()) {
    const x = side * 6.25, y = 2.9 + i % 2 * .45, unitZ = z + .94;
    box(x, y, unitZ, .54, .54, .94, '#8a8177');
    box(x, y - .32, unitZ, .65, .12, .97, '#5a5153');
    instance(fans, fans.count, x - side * .28, y, unitZ - .12, .028, .196, .196, '#55545a');
    for (let j = -2; j <= 2; j++) box(x - side * .305, y + j * .067, unitZ - .12,
      .025, .018, .35 - .037 * Math.abs(j), '#96918b');
    box(side * 6.45, y + .35, unitZ + .35, .09, .33, .05, '#938479');

    const deck = side * 5.99, ropeZ = z - 1.36, ropeY = y + 1.93;
    const sag = u => ropeY - .20 * 4 * u * (1 - u);
    for (const dz of [-1.48, 1.48]) box(side * 6.25, ropeY, ropeZ + dz, .54, .06, .08, '#735d57');
    for (let j = 0; j < 8; j++) wires.push(deck, sag(j / 8), ropeZ - 1.48 + j * .37,
      deck, sag((j + 1) / 8), ropeZ - 1.48 + (j + 1) * .37);
    for (const [u, w, h, tint] of [[.23, .49, .54, '#775966'], [.53, .53, .40, '#a08875'], [.78, .37, .57, '#607d79']]) {
      const at = ropeZ - 1.48 + u * 2.96;
      box(deck, sag(u) - h / 2, at, .025, h, w, tint, .43 * side);
      box(deck - side * .014, sag(u) - h + .047, at, .018, .043, w, '#999083', .43 * side);
    }
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute(wires, 3)), new THREE.LineBasicMaterial({ color: '#99847a' })));

  for (const [key, tint, locations] of [
    ['bazaarLateBites', '#69413b', [[-1, 4.4], [1, -13.9]]],
    ['bazaarSweetSoup', '#3d6261', [[1, 4.65], [-1, -14.3]]],
    ['bazaarBbq', '#6c4b37', [[-1, -3.3], [1, -4.6]]],
  ]) {
    const texture = localizedCanvasTexture(256, 512, (ctx, w, h) => {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b18b66';
      ctx.lineWidth = 6;
      ctx.strokeRect(16, 16, w - 32, h - 32);
      ctx.fillStyle = '#e4c49c';
      const zh = lang() === 'zh';
      const label = t(key);
      const lines = zh ? [...label] : label.split(' ');
      ctx.font = `700 ${zh ? 160 : 72}px system-ui, "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, i) => {
        const y = h / 2 + (i - (lines.length - 1) / 2) * (zh ? 212 : 90);
        ctx.fillText(line, w / 2, y, w - 52);
      });
    });
    const faces = batch(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture }), locations.length);
    for (const [side, z] of locations) {
      const x = side * 5.67, y = 3.65, yaw = -side * .34;
      box(x, y, z, .69, 1.56, .12, '#463735', yaw);
      box(side * 6.06, y + .62, z, .86, .10, .11, '#634943');
      instance(faces, faces.count, x - side * .023, y, z + .065, .67, 1.52, 1, undefined, yaw);
    }
  }
}

export function addPuddles(scene, reflect) {
  const { texture } = canvasTexture(256, 128, (ctx, w, h) => {
    // 与售货机巷一样，用不规则水边和细横纹承接一层磨碎的倒影。
    const random = rng(8243);
    ctx.beginPath();
    for (let i = 0; i < 52; i++) {
      const angle = i * Math.PI / 26, r = .78 + .08 * Math.cos(angle * 5) + .11 * random();
      ctx.lineTo(w / 2 + r * w / 2 * Math.cos(angle), h / 2 + r * h / 2 * Math.sin(angle));
    }
    ctx.closePath();
    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, '#201b29db');
    sheen.addColorStop(.44, '#514255cb');
    sheen.addColorStop(.63, '#2f2639df');
    sheen.addColorStop(1, '#1d1a26c9');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.strokeStyle = '#ac8a8d70';
    ctx.stroke();
    ctx.clip();
    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = i % 3 ? '#21192958' : '#b197a34d';
      ctx.fillRect(random() * w, random() * h, 8 + random() * 42, .7 + random() * 1.2);
    }
    // 拉碎橙色灯影，水面边缘和石板仍然暗下来。
    for (let i = 0; i < 18; i++) {
      const u = (i - 8.5) / 9, taper = 1 - u * u;
      const span = (15 + random() * 56) * taper;
      const x = w * .48 + u * 12 + (random() - .5) * 19;
      ctx.fillStyle = 'rgba(230,143,91,' + taper * (.12 + random() * .28) + ')';
      ctx.fillRect(x - span / 2, h * (.49 + u * .32), span, 1 + random() * 2);
    }
  });
  const sheets = batch(scene, new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), 5);
  sheets.renderOrder = 1;
  for (const [x, z, w, d] of [[-2.45, 7.35, 1.80, 1.9], [1.90, 5.2, 1.6, 2.3], [-.7, -.48, 1.27, 2.31],
    [2.70, -7.3, 1.45, 2.72], [-2.69, -15, 1.54, 2.3]]) {
    instance(sheets, sheets.count, x, .043, z, w, 1, d);
    reflect(x - .13, z + .06, w * .42, d * .83);
    reflect(x + .19, z - .12, w * .28, d * .69);
  }
}
