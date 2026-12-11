import * as THREE from 'three';
import { createVenueLod } from './lod.js';
import { LAMP_GLSL, LAMP_U } from './facade.js';
import { HFOG_GLSL, fogDensity } from './atmos.js';
import { LAYOUT } from './catalog.js';
import { ZONES, zoneOf } from './world.js';
import { sitePoint, siteUV, SITE_ROAD_WIDTH } from './site-footprint.js';

// 用场所现有外观的地面投影规划用地。数值为城区轴向的西、北、东、南边界，以及面向南侧的门前落点。
const plans = {
  fx: [-48, -32, 49, 69, 0, 35],
  mint: [-63, -43, 61, 56, 9, 14],
  vault: [-32, -32, 33, 44, 0, 22],
  gold: [-44, -36, 24, 41, -13, 22],
  exchange: [-42, -32, 41, 49, 7, 37],
  lending: [-35, -31, 37, 43, 0, 24],
  workshop: [-38, -28, 39, 49, 0, 30],
  launchpad: [-44, -32, 41, 46, 7.6, 6],
  bazaar: [-62, -44, 62, 62, 0, 30],
  vending: [-31, -44, 32, 47, 0, 25],
  keys: [-27, -25, 27, 36, 0, 11],
  gallery: [-34, -33, 36, 49, 0, 30],
  arcade: [-35, -30, 37, 47, 0, 20.4],
  clock: [-60, -60, 60, 59, 0, 46],
  post: [-36, -32, 38, 47, 0, 20],
  apartments: [-32, -28, 32, 38, 0, 15],
  council: [-38, -37, 40, 54, 0, 31],
  agents: [-37, -31, 38, 49, 0, 24],
  cinema: [-41, -37, 43, 50, 0, 31],
  newsstand: [-22, -21, 22, 30, 0, 9],
};
// 延伸前庭的开敞视线，街对面的道路继续连通。
const viewEnds = { fx: 218, exchange: 128, gold: 134, vault: 121, gallery: 77 };

export const SITE_WALK_Y = .69;
const fxPosition = LAYOUT.find(place => place.id === 'fx').pos;

export function planVenueSites() {
  return LAYOUT.filter(place => place.clear).map(place => {
    const [x, z] = place.pos;
    const zone = zoneOf(x, z);
    const angle = zone === 'port' ? 0 : (ZONES[zone] ?? ZONES.city).ang;
    const [left, back, right, front, doorX, doorZ] = plans[place.id];
    const site = { id: place.id, district: place.district, x, z, angle, cos: Math.cos(angle), sin: Math.sin(angle),
      left, back, right, front, viewEnd: viewEnds[place.id] };
    const alignFront = place.id === 'exchange' || place.id === 'fx';
    if (alignFront) site.exteriorYaw = -angle;
    // 两处金融广场之间共用一条街，路面两侧分别贴着各自的路缘。
    if (place.id === 'exchange') site.right = siteUV(site, ...fxPosition)[0] + plans.fx[0] - SITE_ROAD_WIDTH;
    const door = alignFront ? sitePoint(site, doorX, doorZ) : [x + doorX, z + doorZ];
    const [doorU] = siteUV(site, ...door);
    site.entry = [door, sitePoint(site, doorU, front - 1.8), sitePoint(site, doorU, front + .15)];
    site.entryWidth = place.id === 'mint' ? 13 : place.id === 'fx' ? 42 : Math.min(18, (site.right - left) * .27);
    site.walks = siteWalks(site);
    site.kind = place.id === 'mint' || place.id === 'workshop' ? 'yard' :
      place.id === 'launchpad' ? 'launch' : place.id === 'newsstand' ? 'kiosk' : place.district;
    return site;
  });
}

function siteWalks(site) {
  const [u, v] = siteUV(site, ...site.entry[0]);
  const { entryWidth, front, left, right, back } = site;
  const walks = [];
  function walk(u0, v0, u1, v1) {
    const [x, z] = sitePoint(site, u0, v0), [ex, ez] = sitePoint(site, u1, v1);
    walks.push([x, z, ex - x, ez - z, SITE_WALK_Y]);
  }
  // 门禁车道留给车辆，行人沿边缘步行；其他场所沿门前步道结伴。
  for (const side of [-1, 1]) {
    const at = u + side * (entryWidth / 2 - 1.15);
    if (site.id !== 'mint') walk(at, v + 1.8, at, front - 4.2);
    const edge = side < 0 ? left : right;
    const limit = edge - side * 3.3;
    for (const offset of [1.15, 2.2]) {
      walk(u + side * (entryWidth / 2 + 2.3), front - offset, limit, front - offset);
    }
    walk(edge - side * 1.4, back + 3.1, edge - side * 1.4, front - 4.2);
  }
  return walks;
}

// 同一套地面着色采样城市灯光。接缝按距离淡出，防止在总览中形成闪烁。
const surface = new THREE.ShaderMaterial({
  fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  uniforms: { ...LAMP_U, uCityFog: fogDensity },
  vertexColors: true,
  vertexShader: `
    attribute vec3 aFinish;
    varying vec3 vTint, vFinish, vWorld;
    varying vec2 vTile;
    varying float vFog;
    ${HFOG_GLSL}
    void main() {
      vTint = color;
      vFinish = aFinish;
      vTile = position.xz;
      vWorld = (modelMatrix * vec4(position, 1.)).xyz;
      vFog = hFogT(vWorld);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }`,
  fragmentShader: `
    varying vec3 vTint, vFinish, vWorld;
    varying vec2 vTile;
    varying float vFog;
    ${LAMP_GLSL}
    void main() {
      vec2 tile = vTile / vFinish.xy;
      tile.x += .5 * mod(floor(tile.y), 2.);
      vec2 aa = fwidth(vTile / vFinish.xy);
      float joint = smoothstep(.46, .497, max(abs(fract(tile.x) - .5), abs(fract(tile.y) - .5)));
      float grain = fract(sin(dot(floor(tile), vec2(19.13, 73.9))) * 1472.17) - .5;
      float detail = (1. - smoothstep(.06, .35, max(aa.x, aa.y))) * abs(vFinish.z);
      float grass = .5 + .26 * sin(vTile.x * 4.7 + sin(vTile.y * 3.9)) * cos(vTile.y * 4.4);
      float pattern = vFinish.z < 0. ? grass - .5 : grain * .25 - joint * .25;
      vec3 wash = lampAt(vWorld.xz) * mix(.32, .59, clamp(vTint.r * 4., 0., 1.));
      vec3 tint = vTint * (.48 + detail * pattern);
      gl_FragColor = vec4((tint + wash * (.58 + tint * 2.)) * vFog, 1.);
    }`,
});

const streetMaterial = new THREE.MeshStandardMaterial({ roughness: .82, metalness: .08 });
streetMaterial.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.39, .34, .28);
  `);
};

const fixtures = {
  block: new THREE.BoxGeometry(),
  round: new THREE.CylinderGeometry(.5, .5, 1, 10),
  leaf: new THREE.SphereGeometry(.5, 8, 5),
  light: new THREE.BoxGeometry(),
};
const fixtureLight = new THREE.MeshBasicMaterial();
const palette = {
  finance: ['#746c61', '#aea294', '#666764', 2.8, 1.4],
  market: ['#5d3e36', '#85807c', '#624c43', 1.18, .56],
  civic: ['#5c5749', '#a29a84', '#727567', 2.2, 1.1],
  yard: ['#4b4d50', '#757878', '#4a493f', 7, 5],
  launch: ['#50525b', '#998b74', '#4f4c50', 4.5, 3.4],
  kiosk: ['#685c50', '#aba194', '#6a654f', 1.5, .75],
};

function drawSite(group, site, lamps, low) {
  const { left, right, back, front, id, kind, entryWidth } = site;
  const [base, walk, inset, tileX, tileZ] = palette[kind];
  const [u, v] = siteUV(site, ...site.entry[0]);
  const gateLeft = u - entryWidth / 2, gateRight = u + entryWidth / 2;
  const positions = [], colors = [], pattern = [], indices = [];
  const parts = { block: [], round: [], leaf: [], light: [] };
  const shade = new THREE.Color();
  const put = (type, tint, x, y, z, w, h, d, angle = 0) => parts[type].push([tint, x, y, z, w, h, d, angle]);
  const block = (...args) => put('block', ...args);
  const light = (x, y, z, power = .7, size = 3.5) => {
    const [wx, wz] = sitePoint(site, x, z);
    shade.set('#ffd1a3').multiplyScalar(power);
    lamps.push(wx, y, wz, shade.r, shade.g, shade.b, size);
  };
  function quad(points, tint, tileW = tileX, tileD = tileZ, texture = 1) {
    const i = positions.length / 3;
    shade.set(tint);
    for (const p of points) {
      positions.push(...p);
      colors.push(shade.r, shade.g, shade.b);
      pattern.push(tileW, tileD, texture);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function paving(x0, z0, x1, z1, y, tint, w, d, texture) {
    if (x1 - x0 < .05 || z1 - z0 < .05) return;
    quad([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], tint, w, d, texture);
  }
  function edge(x0, z0, x1, z1) {
    const y = SITE_WALK_Y + .1;
    quad([[x0, .43, z0], [x0, y, z0], [x1, y, z1], [x1, .43, z1]], '#5b5550', 4, 2, 0);
  }

  // 铺装铺到路缘，四边留出人行道。门前铺装与环路边缘的人行道同高。
  if (id === 'clock') {
    // 草坪包住原有圆形石铺和发光刻度，中央留给钟楼自身的广场。
    const corners = [[left, back], [right, back], [right, front], [left, front]];
    const tau = Math.PI * 2;
    const angles = [...Array.from({ length: 96 }, (_, i) => i * tau / 96),
      ...corners.map(([x, z]) => (Math.atan2(z, x) + tau) % tau), tau].sort((a, b) => a - b);
    const sample = angle => {
      const x = Math.cos(angle), z = Math.sin(angle);
      const outer = Math.min((x < 0 ? left : right) / x, (z < 0 ? back : front) / z);
      return [[x * 46.08, .445, z * 46.08], [x * outer, .445, z * outer]];
    };
    for (let i = 1; i < angles.length; i++) {
      const [a, b] = sample(angles[i - 1]), [c, d] = sample(angles[i]);
      quad([a, b, d, c], '#465439', 1.8, 1.5, -.55);
    }
  } else {
    paving(left, back, right, front, .425, base, tileX, tileZ, kind === 'yard' || kind === 'launch' ? .48 : 1);
    if (kind === 'civic') {
      paving(left + 3, back + 3, gateLeft - .35, front - 3.25, .445, '#465439', 1.8, 1.5, -.55);
      paving(gateRight + .35, back + 3, right - 3, front - 3.25, .445, '#465439', 1.8, 1.5, -.55);
    }
  }
  paving(left, back, right, back + 2.7, SITE_WALK_Y, walk, 3.3, 1.15);
  paving(left, front - 3.25, right, front, SITE_WALK_Y, walk, 3.3, 1.15);
  paving(left, back + 2.7, left + 2.7, front - 3.25, SITE_WALK_Y, walk, 1.15, 3.3);
  paving(right - 2.7, back + 2.7, right, front - 3.25, SITE_WALK_Y, walk, 1.15, 3.3);
  for (const [a, b] of [[left, gateLeft], [gateRight, right]]) {
    paving(a, front - .22, b, front, SITE_WALK_Y + .1, '#9a8c79', 2.8, 1, .55);
    edge(a, front, b, front);
  }
  paving(left, back, right, back + .22, SITE_WALK_Y + .1, '#9a8c79', 2.8, 1, .55);
  paving(left, back + .22, left + .22, front - .22, SITE_WALK_Y + .1, '#9a8c79', 1, 2.8, .55);
  paving(right - .22, back + .22, right, front - .22, SITE_WALK_Y + .1, '#9a8c79', 1, 2.8, .55);
  edge(right, back, left, back);
  edge(left, back, left, front);
  edge(right, front, right, back);

  paving(gateLeft, v + (id === 'clock' ? .35 : -.6), gateRight, front - 3.25, SITE_WALK_Y, kind === 'yard' ? '#66615a' : walk, 2.1, 1.1);
  for (const x of [gateLeft, gateRight - .28]) {
    paving(x, v + .5, x + .28, front - 3.25, SITE_WALK_Y + .013, '#a48c68', 4, 1, .6);
  }
  const porch = Math.max(v + 4, front - 10.5);
  paving(left + 2.7, porch, gateLeft, front - 3.25, .56, inset);
  paving(gateRight, porch, right - 2.7, front - 3.25, .56, inset);

  function lamp(x, z, h = 6) {
    put('round', '#403932', x, .67 + h / 2, z, .18, h, .18);
    block('#403932', x, h + .67, z, .65, .15, .63);
    put('light', '#e5b681', x, h + .56, z, .47, .12, .44);
    light(x, h + .46, z, .8, 3.2);
  }
  function tree(x, z, height, crown) {
    block('#746456', x, .78, z, 2.7, .43, 2.7);
    block('#333d30', x, 1.015, z, 2.25, .06, 2.25);
    put('round', '#534438', x, 1 + height * .26, z, .32, height * .56, .32);
    put('leaf', '#3d4a34', x, 1 + height * .70, z, crown, height * .76, crown * .85);
    if (!low) put('leaf', '#4b533c', x + crown * .21, 1 + height * .78, z - .42, crown * .55, height * .55, crown * .65);
  }
  function bench(x, z, angle) {
    const accent = kind === 'market' ? '#99705a' : '#88765d';
    block(accent, x, 1.12, z, 2.65, .17, .62, angle);
    block('#3d3837', x, .88, z, 1.93, .55, .18, angle);
  }
  function bed(x, z, w, d) {
    block('#827367', x, .79, z, w, .46, d);
    block(kind === 'market' ? '#5d483f' : '#3c4836', x, 1.06, z, w - .31, .3, d - .31);
    if (!low && kind === 'market') for (let i = -1; i <= 1; i++) {
      put('leaf', '#825650', x + i * w * .24, 1.32, z, .6, .35, .55);
    }
  }
  const trim = 5.25;
  const isYard = kind === 'yard';
  for (const side of [-1, 1]) {
    const x = side < 0 ? left + trim : right - trim;
    lamp(x, front - 4.2, isYard ? 7 : 5.7);
    lamp(x, back + 4.2, isYard ? 7 : 5.7);
    if (isYard) continue;
    if (kind !== 'launch') {
      const stop = kind === 'kiosk' ? 1 : kind === 'civic' ? 4 : 3;
      for (let i = 0; i < stop; i++) {
        const z = back + 9 + i * (front - back - 21) / Math.max(1, stop - 1);
        tree(x, z, kind === 'kiosk' ? 3.4 : 5.2 + i * .45, kind === 'civic' ? 4.7 : 3.45);
      }
    }
    const margin = side < 0 ? gateLeft - left : right - gateRight;
    const center = side < 0 ? left + margin * .51 : right - margin * .51;
    if (margin > 10) {
      const end = front - 8;
      bed(center, end, Math.min(13, margin - 9), kind === 'civic' ? 4.4 : 2.5);
      if (kind !== 'launch') bench(center, end - 3.3, Math.PI);
      else for (let j = 0; j < 3; j++) {
        paving(center - 4, end - 3.5 - j * 1.4, center + 4, end - 3.15 - j * 1.4, .57, '#99815a', 8, 1, 0);
      }
    }
    if (kind !== 'kiosk') {
      const x0 = side < 0 ? left + 8 : gateRight + 2;
      const x1 = side < 0 ? gateLeft - 2 : right - 8;
      paving(x0, back + 4, x1, back + 9, .55, kind === 'civic' ? '#556344' : inset);
    }
    for (let i = 0; i < (low ? 1 : 3); i++) {
      const bx = (side < 0 ? gateLeft : gateRight) + side * (.6 + i * 1.5);
      if (bx > left + 3 && bx < right - 3) {
        put('round', '#64574a', bx, 1.2, front - 3.65, .3, 1.02, .3);
        put('round', '#be9a68', bx, 1.52, front - 3.65, .31, .12, .31);
      }
    }
  }

  if (id === 'bazaar') {
    // 夜市前场的茶座与出摊空间，保留正门人流和两侧人行道。
    for (const side of [-1, 1]) {
      const center = u + side * 23, z = front - 17;
      paving(center - 8.2, z - 4.2, center + 8.2, z + 4.2, .56, '#695548', 1.2, .6, .8);
      for (const x of [center - 4.7, center + 4.7]) {
        put('round', '#77614c', x, 1.65, z, 2.65, .18, 2.65);
        put('round', '#4b4239', x, 1.07, z, .23, 1.08, .23);
        for (const dz of [-1.93, 1.93]) bench(x, z + dz, 0);
      }
    }
  }

  if (id === 'fx') {
    // 凸出的基座和宽阶之后，以低矮的花台和座椅衔接两翼及正门步道。
    for (const side of [-1, 1]) {
      const x = side * 33;
      paving(x - 9, v + 3, x + 9, front - 10.5, .55, inset);
      bed(x, v + 11, 12, 3.8);
      bench(x, v + 14.1, 0);
      lamp(side * 42, v + 17, 5.7);
    }
  }

  if (id === 'mint') {
    // 前场为门禁与装卸，设备留在烟囱后侧。两块作业面由入厂车道穿过。
    const fence = '#49423b', pier = '#786756';
    function fenceRun(ax, az, bx, bz) {
      const length = Math.hypot(bx - ax, bz - az), angle = -Math.atan2(bz - az, bx - ax);
      const count = Math.ceil(length / 3.15);
      block('#686055', (ax + bx) / 2, .82, (az + bz) / 2, length, .53, .48, angle);
      for (const y of [1.25, 2.78]) block(fence, (ax + bx) / 2, y, (az + bz) / 2, length, .13, .17, angle);
      for (let i = 0; i <= count; i++) {
        const t = i / count, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        block(i % 4 ? fence : pier, x, 1.77, z, i % 4 ? .17 : .51, 2.33, i % 4 ? .17 : .51);
        if (!low && i !== count) for (const step of [.25, .5, .75]) {
          block(fence, x + (bx - ax) * step / count, 1.88, z + (bz - az) * step / count, .072, 1.83, .072);
        }
      }
    }
    const gate = front - 5.5, rear = back + 3.55;
    paving(left + 5, 7, -31, 41, .474, '#5a5751', 5.4, 4, .35);
    paving(28, 7, right - 5, 39, .474, '#504f4b', 5.4, 4, .35);
    paving(left + 5, rear + 2, 6, -18, .474, '#504d46', 5.4, 4, .35);
    lamp(-34, 42, 8);
    lamp(47, 9, 8);
    fenceRun(left + 3.4, gate, gateLeft, gate);
    fenceRun(gateRight, gate, right - 3.4, gate);
    fenceRun(left + 3.4, rear, left + 3.4, gate);
    fenceRun(right - 3.4, rear, right - 3.4, gate);
    fenceRun(left + 3.4, rear, right - 3.4, rear);
    for (const x of [gateLeft, gateRight]) {
      block(pier, x, 2.22, gate, .84, 3.45, .84);
      put('light', '#f1c091', x, 4.02, gate, .55, .18, .49);
    }
    const gx = gateRight + 4.2, gz = gate - 4.2;
    block('#706157', gx, 2.22, gz, 5.7, 3.27, 5.9);
    block('#343638', gx, 3.93, gz, 6.4, .32, 6.6);
    put('light', '#b88c60', gx, 2.78, gz + 2.99, 4.12, 1.12, .05);
    put('light', '#ad875e', gx - 2.88, 2.78, gz, .05, 1.12, 3.96);
    light(gx, 4.1, gate, 1.25, 4.4);
    block('#aca195', gateLeft + 1.9, 1.58, gate - .8, 4.3, .14, .16);
    for (let i = 0; i < 4; i++) block('#8c5548', gateLeft + .42 + i * .9, 1.58, gate - .9, .37, .14, .11);

    const cargo = ['#5d4442', '#434d53', '#555a4d'];
    for (let row = 0; row < cargo.length; row++) {
      const x = -47, z = 12 + row * 7.2;
      block(cargo[row], x, 2.23, z, 13.5, 3.3, 4.15);
      for (const sign of [-1, 1]) for (let k = -5; k <= 5; k++) {
        block('#6b6261', x + k * 1.08, 2.22, z + sign * 2.1, .12, 3.07, .14);
      }
      pavementStripe(x - 7.5, z - 2.85, x + 7.5, z - 2.65);
      block('#80664c', x + 10, 1.04, z, 3.55, 1, 2.8);
      block('#625449', x + 10, 1.76, z, 2.6, .44, 2);
    }
    function pavementStripe(x0, z0, x1, z1) {
      paving(x0, z0, x1, z1, .57, '#9c7c50', 6, 1, 0);
    }
    const tx = 37, tz = 21;
    block('#343838', tx, 1.29, tz, 3.15, .54, 14.6);
    block('#515959', tx, 2.91, tz - 2.6, 3.15, 2.9, 8.7);
    block('#80736a', tx, 2.64, tz + 4, 3.05, 2.65, 3.1);
    block('#39454d', tx, 3.15, tz + 5.58, 2.7, .78, .06);
    for (const side of [-1, 1]) for (const z of [-5.2, -3.8, 4]) {
      put('round', '#2b2a2b', tx + side * 1.52, 1.17, tz + z, 1.32, .46, 1.32, Math.PI / 2);
    }
    for (const z of [8, 38]) pavementStripe(33.6, z, 40.4, z + .19);

    for (const x of [-39, -24, -9]) {
      put('round', '#77716a', x, 4, -27, 8.4, 6.8, 8.4);
      put('round', '#9a8162', x, 7.51, -27, 8.5, .3, 8.5);
      put('round', '#4b4b48', x, 8.2, -27, 1.35, 1.2, 1.35);
      put('round', '#736557', x - 4, 3.4, -20, .68, 5.4, .68);
      block('#736557', x, 5.9, -20, 8.5, .72, .72);
      light(x, 6.3, -22, .54, 2.2);
    }
  } else if (id === 'workshop') {
    for (const side of [-1, 1]) {
      const x = side * 26;
      for (const z of [32, 40]) {
        block('#6e5951', x, 1.1, z, 5.2, .9, 4.05);
        block('#80725a', x, 1.71, z, 4.1, .35, 3.6);
      }
      paving(x - 4, 26, x + 4, 26.24, .61, '#a38357', 8, 1, 0);
    }
  }

  const geometry = new THREE.BufferGeometry().setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFinish', new THREE.Float32BufferAttribute(pattern, 3));
  const ground = new THREE.Mesh(geometry, surface);
  ground.name = 'site-paving-' + id;
  ground.userData.lodKeep = true;
  ground.raycast = () => {};
  group.add(ground);

  const detail = new THREE.Group();
  detail.name = 'site-furniture-' + id;
  detail.userData.exteriorDetail = true;
  group.add(detail);
  const pose = new THREE.Object3D();
  for (const [type, specs] of Object.entries(parts)) {
    if (!specs.length) continue;
    const mesh = new THREE.InstancedMesh(fixtures[type], type === 'light' ? fixtureLight : streetMaterial, specs.length);
    for (const [i, [tint, x, y, z, w, h, d, angle]] of specs.entries()) {
      pose.position.set(x, y, z);
      pose.rotation.set(0, type === 'round' ? 0 : angle, type === 'round' ? angle : 0);
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, shade.set(tint));
    }
    mesh.raycast = () => {};
    detail.add(mesh);
  }
}

export function buildVenueSite(scene, site, lamps, { quality = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'site-' + site.id;
  group.position.set(site.x, 0, site.z);
  group.rotation.y = -site.angle;
  drawSite(group, site, lamps, quality === 'low');
  scene.add(group);
  return createVenueLod(site.id, group);
}
