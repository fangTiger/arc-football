import { inSite } from './site-footprint.js';
import { snowGLSL, snowUniforms } from './snow-cover.js';
import * as THREE from 'three';
import { rng } from './kit.js';
import { PARKS, nearLine } from './world.js';

const plaza = [.12, -.24];
// 每条小径沿一个坐标轴展开，另一轴用二次曲线连接两端。
const walks = [
  { span: [-.85, .76], curve: [.23, .06, .53] },
  { span: [-.76, .72], curve: [-.42, .30, .67], across: true },
  { span: [-.75, plaza[0]], curve: [-.34, plaza[1], -.22] },
];
const walkSide = ([from, to, bend], t) => from + (to - from) * t + bend * t * (1 - t);

// 河西、金融区西南、港区接驳、市集东侧的空地。进场前检查现有楼和道路的净空。
const pavedLots = [
  [-2199, 181, 26, 23, .12], [-1241, 95, 34, 22, -.20],
  [721, -507, 21, 18, .12], [1495, -444, 22, 15, .03], [1437, 288, 21, 15, -.13],
];

function heightAt(park, x, z) {
  return .36 + (park.hill ?? 0) * Math.max(0, 1 - (x * x + z * z) / .82 ** 2) ** .84;
}

function parkSurface(quality) {
  const low = quality === 'low';
  // 灯光落在小径和广场上。池沿倒影被短波纹切开，向池心衰减。
  return `
    float walkDistance(vec2 p, vec2 size, vec2 span, vec3 curve) {
      float t = clamp((p.x - span.x) / (span.y - span.x), 0., 1.);
      vec2 center = vec2(mix(span.x, span.y, t), mix(curve.x, curve.y, t) + curve.z * t * (1. - t));
      return length((p - center) * size);
    }
    vec3 parkSurface(vec3 base, vec2 p, vec2 size, bool pond, vec3 lamp) {
      float radius = length(p);
      if (radius > 1.) return base;
      float angle = atan(p.y, p.x + .00001);
      float walkEdge = 1e3;
      ${walks.map(({ span, curve, across }) => `walkEdge = min(walkEdge, walkDistance(
        ${across ? 'p.yx, size.yx' : 'p, size'}, vec2(${span}), vec3(${curve})));`).join('\n')}
      float path = 1. - smoothstep(3.4, 7., walkEdge);
      vec2 court = p - vec2(${plaza.join(', ')});
      vec2 courtEdges = abs(court / vec2(.265, .21));
      float square = 1. - smoothstep(.88, 1., max(courtEdges.x, courtEdges.y));
      float paving = max(path, square);
      vec3 grass = mix(base, vec3(.008, .013, .010), .82);
      vec3 stone = vec3(.025, .022, .017);
      vec3 color = mix(grass, stone + lamp * mix(.55, .68, square), paving);
      if (pond) {
        vec2 pool = court / vec2(.215, .14);
        float edge = length(pool);
        vec3 reflection = vec3(.010, .022, .030);
        ${low ? '' : `
          float ripple = sin(pool.y * 24. + pool.x * 4.);
          float band = abs(fract(pool.x * 2.2 + .03 * ripple) - .5);
          reflection += vec3(.27, .13, .04) * exp(-18. * band - 3.8 * abs(pool.y + .68)) * (.7 + .3 * ripple);
        `}
        color = mix(color, mix(reflection, vec3(.07, .056, .039), smoothstep(.93, .99, edge)),
          1. - smoothstep(.99, 1.09, edge));
      }
      float verge = .87 + .070 * sin(3. * angle - .8) + .045 * cos(5. * angle + .4);
      float planted = 1. - smoothstep(verge - .12, verge, radius);
      if (uSnow > 0. || uWinterFrost > 0.) {
        float cover = (uSnow * .83 + uWinterFrost * .1) * snowPatch(p * size);
        if (pond) cover *= smoothstep(.24, .45, radius);
        color = mix(color, snowTint(lamp), cover * (1. - paving * .4));
      }
      return mix(base, color, max(planted, paving));
    }

    vec3 pavedSurface(vec3 base, vec2 p, vec2 size, float angle, float footprint, vec3 lamp) {
      float c = cos(angle), s = sin(angle);
      vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
      vec2 uv = abs(q) / size;
      float edge = max(uv.x, uv.y);
      if (edge >= 1.) return base;
      vec3 color = vec3(.027, .027, .025) + lamp * .21;
      ${low ? '' : `
        float curb = smoothstep(.88, .96, edge);
        float row = smoothstep(.49, .56, uv.y) * (1. - smoothstep(.92, .97, uv.y));
        float stripe = 1. - smoothstep(.018, .12 + min(.22, footprint / 9.6), abs(fract(q.x / 4.8 + .5) - .5));
        color += vec3(.026, .023, .016) * (curb + stripe * row);
        color *= .94 + .06 * cos(q.y * 1.35) * sin(q.x * .56);
      `}
      return mix(base, color, 1. - smoothstep(.95, 1., edge));
    }`;
}

export function buildParkGround(scene, ground, { roads, clearance, clear, lamps, trees, quality }) {
  const low = quality === 'low', random = rng(488), tint = new THREE.Color();
  const light = (x, y, z, color, power, size) => {
    tint.set(color).multiplyScalar(power);
    lamps.push(x, y, z, tint.r, tint.g, tint.b, size);
  };
  const open = (x, z, pad) => clearance(x, z) > pad &&
    !clear.some(site => Array.isArray(site)
      ? Math.hypot(x - site[0], z - site[1]) < site[2] + pad : inSite(site, x, z, pad)) &&
    !roads.some(road => nearLine(road.pts, x, z, road.w / 2 + pad));

  const posts = [];
  for (const park of PARKS) {
    const { cx, cz, rx, rz, hill } = park;
    if (hill) {
      const segments = low ? 22 : 44;
      const geometry = new THREE.PlaneGeometry(rx * 2, rz * 2, segments, segments).rotateX(-Math.PI / 2);
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, heightAt(park, p.getX(i) / rx, p.getZ(i) / rz));
      const mesh = new THREE.Mesh(geometry, ground);
      mesh.position.set(cx, 0, cz);
      scene.add(mesh);
    }
    const lamp = (x, z, power = 1.08, size = 5.9) => {
      const wx = cx + x * rx, wz = cz + z * rz;
      if (!open(wx, wz, 3)) return;
      const y = heightAt(park, x, z);
      light(wx, y + 3, wz, '#ffca96', power, size);
      if (!low) posts.push([wx, y + 1.5, wz, .20, 3]);
    };
    for (const { span: [from, to], curve, across } of walks) {
      const count = Math.ceil((to - from) * (across ? rz : rx) / (low ? 42 : 20));
      for (let i = 0; i < count; i++) {
        const t = (i + .5) / count;
        const along = from + (to - from) * t, side = walkSide(curve, t) + .025;
        if (across) lamp(side, along);
        else lamp(along, side);
      }
    }
    for (const side of [-1, 1]) {
      for (const offset of low ? [0] : [-.17, 0, .17]) {
        lamp(plaza[0] + offset, plaza[1] + side * .174, 1.14, 6.2);
      }
    }
    for (let i = 0; i < (low ? 48 : hill ? 280 : 185); i++) {
      const x = random() * 1.85 - .925, z = random() * 1.85 - .925, r = Math.hypot(x, z);
      const wx = cx + x * rx, wz = cz + z * rz;
      if (r > .81 || walks.some(({ span: [from, to], curve, across }) => {
        const along = across ? z : x, side = across ? x : z;
        const t = (along - from) / (to - from);
        return t > 0 && t < 1 && Math.abs(side - walkSide(curve, t)) < .075;
      }) ||
          (Math.abs(x - plaza[0]) < .32 && Math.abs(z - plaza[1]) < .28) || !open(wx, wz, 8)) continue;
      const y = heightAt(park, x, z), size = 3.4 + random() * 5.6;
      trees.push([wx, y, wz, size]);
      if (!low) posts.push([wx, y + size * .46, wz, size * .085, size * .94]);
    }
  }

  if (posts.length) {
    // 园灯杆和树干共用一个实例批次。
    const geometry = new THREE.BoxGeometry();
    const material = new THREE.MeshBasicMaterial({ color: '#262b30' });
    const mesh = new THREE.InstancedMesh(geometry, material, posts.length);
    const matrix = new THREE.Matrix4();
    posts.forEach(([x, y, z, w, h], i) => mesh.setMatrixAt(i, matrix.makeScale(w, h, w).setPosition(x, y, z)));
    scene.add(mesh);
  }

  const paint = [];
  for (const [x, z, w, d, angle] of pavedLots) {
    if (!open(x, z, Math.hypot(w, d))) continue;
    paint.push(`col = pavedSurface(col, p - vec2(${x}., ${z}.), vec2(${w}., ${d}.), ${angle}, footprint, streetLamp);`);
    for (const side of low ? [1] : [-1, 1]) {
      light(x - side * d * Math.sin(angle) * .88, 6, z + side * d * Math.cos(angle) * .88, '#ffcf95', .76, 4.7);
    }
  }
  const parkPaint = PARKS.map(({ cx, cz, rx, rz, hill }) =>
    `col = parkSurface(col, (p - vec2(${cx}., ${cz}.)) / vec2(${rx}., ${rz}.), vec2(${rx}., ${rz}.), ${!hill}, streetLamp);`);
  Object.assign(ground.uniforms, snowUniforms());
  ground.fragmentShader = snowGLSL + parkSurface(quality) + ground.fragmentShader.replace(
    'float fine =', `float footprint = length(w);
    ${[...parkPaint, ...paint].join('\n')}
    float fine =`);
}
