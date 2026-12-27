// 小游戏共用的写实夜城部件：夜空、楼面、路灯和车。全部自带光照与调色，不依赖游戏场景里的灯。
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, ClampToEdgeWrapping, Color, CylinderGeometry, DataTexture, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4,
  Mesh, PlaneGeometry, Quaternion, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3, Vector4,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bitmaps } from '../../../world/bitmap.js';

export const COMMON = `
  float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + 1.), f.x), f.y); }
  float cloud1(vec2 p) { return noise1(p) * .5 + noise1(p * 2.03 + 7.) * .26 + noise1(p * 4.1 + 3.) * .15 + noise1(p * 8.3) * .09; }
  // 胶片曲线：高光缓慢收住，暗部不死黑
  vec3 film(vec3 c) { c *= .92; return clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); }
  uniform vec3 uHaze; uniform float uHazeNear, uHazeFar;
  vec3 hazed(vec3 c, float away) { float t = clamp((away - uHazeNear) / (uHazeFar - uHazeNear), 0., 1.); return mix(c, uHaze, t * t * (3. - 2. * t) * .94); }
`;

/** 一个游戏里所有部件共用的参数。metre 是一个场景单位代表的米数。 */
export function createMood({ metre = 1, haze = '#2a2438', near = 40, far = 220, bounce = '#c98b52', glow = 1, pave = 1 }) {
  return {
    uMetre: { value: metre }, uHaze: { value: new Color(haze) }, uHazeNear: { value: near }, uHazeFar: { value: far }, uBounce: { value: new Color(bounce) },
    uTime: { value: 0 }, uPulse: { value: 0 }, uGlow: { value: glow }, uSnow: { value: 0 }, uPaveTone: { value: pave }, uLamps: { value: null }, uSources: { value: null }, uArea: { value: new Vector4(0, 0, 1, 1) },
  };
}

/** 夜空：城市灯光托亮的云层、月亮和少量星。始终跟随镜头。 */
export function createSky(mood, { moon = [-.42, .34, -1], cloud = 1 } = {}) {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: true,
    uniforms: { ...mood, uMoon: { value: new Vector3(...moon).normalize() }, uCloud: { value: cloud } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `${COMMON} varying vec3 vDir; uniform vec3 uMoon; uniform float uCloud, uTime;
      void main() {
        vec3 d = normalize(vDir); float up = max(d.y, 0.);
        vec3 c = mix(uHaze, mix(vec3(.030, .038, .082), vec3(.007, .011, .030), smoothstep(.12, .7, up)), smoothstep(0., .30, up));
        c += vec3(.24, .115, .045) * exp(-up * 11.) * .55;
        vec2 roof = d.xz / (up + .16);
        float puff = cloud1(roof * .85 + vec2(uTime * .006, 0.)), thick = smoothstep(.42, .78, puff) * smoothstep(.01, .14, up) * uCloud;
        float to = max(dot(d, uMoon), 0.);
        // 云底被城市照成暖灰，靠近月亮的边缘发亮
        vec3 lit = mix(vec3(.105, .072, .072), vec3(.030, .034, .060), smoothstep(.05, .5, up)) + vec3(.20, .22, .27) * pow(to, 14.) * (1. - thick * .6);
        float star = step(.9975, hash1(floor(d.xy / (abs(d.z) + .3) * 210.))) * smoothstep(.12, .4, up);
        c += star * vec3(.5, .56, .7) * (1. - thick);
        float disc = smoothstep(.99955, .99972, to), sea = .72 + .4 * cloud1((d.xy - uMoon.xy) * 90.);
        c += vec3(1.1, 1.04, .92) * disc * sea * (1. - thick * .75) + vec3(.16, .17, .21) * pow(to, 220.) + vec3(.05, .055, .075) * pow(to, 24.);
        c = mix(c, lit, thick * .8);
        c += (hash1(gl_FragCoord.xy) - .5) * .004;
        gl_FragColor = vec4(film(c), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(10, 32, 20), material);
  mesh.name = 'night-sky'; mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

// 0–60 的亮度转半精度，太暗的归零。three 自带的转换表会被并进城市首包，这里不用它。
const wide = new Float32Array(1), bits = new Uint32Array(wide.buffer);
export function toHalf(value) { wide[0] = Math.min(value, 60); return wide[0] < 6.2e-5 ? 0 : (bits[0] >> 13) - 0x1c000; }

/** 灯光烘成两张小图：照度（柔和的光斑）和光源本身（供湿地面反射）。lights: [x, z, 高, 颜色, 强度]，单位为场景单位。 */
export function bakeLights(mood, lights, area, size = 256) {
  const [x0, z0, w, d] = area, pool = new Float32Array(size * size * 4), source = new Float32Array(size * size * 4), color = new Color(), { value: metre } = mood.uMetre;
  for (const [x, z, high, tint, power, wide = 1] of lights) {
    color.set(tint);
    const h = high * metre;
    for (const [data, reach] of [[pool, h * 4.5 / metre], [source, 1.8 * wide / metre]]) {
      const i0 = Math.max(0, Math.floor((x - reach - x0) / w * size)), i1 = Math.min(size - 1, Math.ceil((x + reach - x0) / w * size));
      const j0 = Math.max(0, Math.floor((z - reach - z0) / d * size)), j1 = Math.min(size - 1, Math.ceil((z + reach - z0) / d * size));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const far = Math.hypot(x0 + (i + .5) / size * w - x, z0 + (j + .5) / size * d - z) * metre, edge = Math.max(0, 1 - far / (reach * metre));
        const amount = power * (data === pool ? h ** 3 / (h * h + far * far) ** 1.5 * Math.min(1, edge * 2.5) : edge * edge), at = (j * size + i) * 4;
        data[at] += color.r * amount; data[at + 1] += color.g * amount; data[at + 2] += color.b * amount;
      }
    }
  }
  const pack = data => {
    const half = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i++) half[i] = toHalf(data[i]);
    const texture = new DataTexture(half, size, size, RGBAFormat, HalfFloatType);
    Object.assign(texture, { minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, needsUpdate: true });
    return texture;
  };
  mood.uLamps.value = pack(pool); mood.uSources.value = pack(source);
  mood.uArea.value.set(x0, z0, 1 / w, 1 / d);
  return () => { mood.uLamps.value?.dispose(); mood.uSources.value?.dispose(); };
}

// 楼的部件种类
export const HOME = 0, OFFICE = 1, PLAIN = 2, METAL = 3, NEON = 4;

const facadeVertex = `
  attribute vec3 aSize; attribute vec4 aLook; attribute vec3 aTint; uniform float uMetre;
  varying vec3 vAt, vN, vTint; varying vec2 vFace, vPane; flat varying vec3 vSize; flat varying vec4 vLook; flat varying float vWide, vSide;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
    vAt = world.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / (aSize * aSize)));
    bool across = abs(normal.x) > .5;
    vSize = aSize * uMetre; vLook = aLook; vTint = aTint; vWide = (across ? vSize.z : vSize.x);
    vSide = normal.z > .5 ? 0. : normal.x > .5 ? 1. : normal.z < -.5 ? 2. : 3.;
    vFace = abs(normal.y) > .5 ? (position.xz + .5) * vSize.xz : vec2(((across ? -position.z * sign(normal.x) : position.x * sign(normal.z)) + .5) * vWide, world.y * uMetre);
    vPane = vec2((across ? -position.z * sign(normal.x) : position.x * sign(normal.z)) + .5, position.y + .5);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const facadeFragment = `${COMMON}
  uniform float uMetre, uPulse, uGlow, uSnow, uFade; uniform vec3 uBounce; uniform sampler2D uLamps; uniform vec4 uArea;
  varying vec3 vAt, vN, vTint; varying vec2 vFace, vPane; flat varying vec3 vSize; flat varying vec4 vLook; flat varying float vWide, vSide;
  float pane(vec2 cell, vec2 half_, vec2 soft) { vec2 d = smoothstep(half_ + soft, half_ - soft, abs(cell - .5)); return d.x * d.y; }
  vec3 roomAt(vec2 at, vec3 size, vec3 ray, out int side) {
    vec3 inv = 1. / max(abs(ray), vec3(1e-4)), edge = vec3(ray.x > 0. ? size.x - at.x : at.x, ray.y > 0. ? size.y - at.y : at.y, size.z) * inv;
    float reach = min(edge.x, min(edge.y, edge.z)); side = reach == edge.z ? 0 : reach == edge.x ? 1 : ray.y > 0. ? 2 : 3;
    return vec3(at, 0.) + ray * reach;
  }
  vec3 homeAt(vec2 cell, vec3 size, vec3 ray, float roll) {
    int side; vec3 hit = roomAt(cell * size.xy, size, ray, side); vec2 q = hit.xy / size.xy; vec3 from = hit - vec3(size.x * .5, size.y * .82, size.z * .5);
    vec3 paint = mix(vec3(.62, .54, .44), vec3(.50, .56, .58), fract(roll * 7.3)), c = paint * (side == 0 ? 1. : side == 1 ? .72 : side == 2 ? 1.15 : .34);
    if (side == 0) {
      c = mix(c, vec3(.16, .12, .10) + .3 * fract(roll * vec3(3.1, 5.7, 7.9)), step(abs(q.x - .34 - .3 * fract(roll * 5.1)), .13) * step(abs(q.y - .6), .13));
      c = mix(c, vec3(.17, .11, .07), step(q.y, .30 + .12 * fract(roll * 9.7)) * step(abs(q.x - .5), .36));
    }
    if (side == 2) c += 2.2 * exp(-length((hit.xz - size.xz * .5) * 1.7));
    return c * (.35 + 1.25 * exp(-dot(from, from) * .22));
  }
  vec3 deskAt(vec2 cell, vec3 size, vec3 ray, float roll) {
    int side; vec3 hit = roomAt(cell * size.xy, size, ray, side); vec2 q = hit.xy / size.xy;
    vec3 c = vec3(.60, .60, .58) * (side == 0 ? .85 : side == 1 ? .66 : side == 2 ? .75 : .22);
    if (side == 2) c += 2.6 * step(abs(fract(hit.x / 1.5) - .5), .12) * step(abs(fract(hit.z / 2.4) - .5), .36);
    if (side < 2) { float run = side == 0 ? hit.x : hit.z; c = mix(c, vec3(.10, .11, .13), step(q.y, .30) * step(.18, fract(run / 1.7 + roll))); c += vec3(.25, .45, .7) * step(abs(q.y - .42), .055) * step(abs(fract(run / 1.7 + roll) - .6), .17); c *= .8 + .2 * step(.04, fract(run / 3.4)); }
    return c * mix(1.1, .55, hit.z / size.z);
  }
  void main() {
    int kind = int(vLook.x + .5); float seed = vLook.y, away = distance(cameraPosition, vAt);
    vec3 look = vAt - cameraPosition, side3 = vec3(vN.z, 0., -vN.x), ray = normalize(vec3(dot(look, side3), look.y, max(.02, -dot(look, vN))) );
    vec2 near2 = (vAt.xz + vN.xz * 1.4 / uMetre - uArea.xy) * uArea.zw; float high = vAt.y * uMetre;
    vec3 street = texture2D(uLamps, near2).rgb;
    vec3 light = uBounce * .20 * exp(-high * .045) + street * .42 * exp(-high * .16) + vec3(.030, .034, .052) * (.6 + .4 * vN.y) + vec3(.050, .058, .080) * max(dot(vN, normalize(vec3(-.4, .55, .5))), 0.);
    vec3 color, glow = vec3(0.);
    if (kind == ${NEON}) {
      // 灯箱：深色底、发光边框和成行的字块
      vec2 real = vec2(vWide, max(vSize.y, .01)), at = vPane * real, rim = min(at, real - at); float unit = min(real.x, real.y) * .62, edge = 1. - smoothstep(.05, .09, abs(min(rim.x, rim.y) - .10));
      vec2 grid = (at - .5 * real) / unit + .5 * step(.5, fract(floor(max(real.x, real.y) / unit) * .5)) * vec2(step(real.y, real.x), step(real.x, real.y)), id = floor(grid + .5), g = fract(grid + .5);
      float inside_ = step(.16, min(rim.x, rim.y)), stroke = 0.;
      for (int i = 0; i < 4; i++) { float r = hash1(id * 3.1 + float(i) * 7.3 + seed), a = .22 + .56 * hash1(id + float(i) * 2.7); vec2 d = r < .5 ? vec2(abs(g.x - .5) - .30, abs(g.y - a) - .035) : vec2(abs(g.x - a) - .035, abs(g.y - .5) - .32); stroke = max(stroke, 1. - smoothstep(0., .03, max(d.x, d.y))); }
      glow = (vTint * (.16 + 1.5 * edge) + mix(vTint, vec3(1.), .62) * stroke * inside_ * 1.9) * (1. + .35 * uPulse) * uGlow; color = vec3(0.);
    } else if (vN.y > .5) {
      // 屋面：卷材接缝、积灰、水渍和女儿墙
      vec2 p = vAt.xz * uMetre; float dirt = cloud1(p * .35 + seed), fine = cloud1(p * 3.1), seam = 1. - smoothstep(.02, .06, abs(fract(p.x / 1.9 + seed) - .5) * 1.9);
      color = mix(vec3(.050, .052, .058), vec3(.105, .100, .096), dirt * .8 + fine * .3) * (1. - .35 * seam);
      float pool = smoothstep(.60, .68, cloud1(p * .22 + seed * 3.)); color = mix(color, vec3(.022, .026, .036), pool * .7);
      vec2 rim = min(vFace, vSize.xz - vFace); float lip = 1. - smoothstep(.24, .30, min(rim.x, rim.y));
      if (kind < ${METAL}) color = mix(color, vTint * .30 + .05, lip);
      color = mix(color, vec3(.44, .49, .58), uSnow * smoothstep(.30, .55, dirt + .2 * fine));
      color *= light * 3.2 + street * .10 + vec3(.05, .055, .075);
      glow = vec3(.05, .055, .08) * pool * (1. - uSnow);
    } else if (kind == ${METAL}) {
      // 屋顶机组：百叶和螺栓边框
      float slat = .55 + .45 * smoothstep(.2, .8, abs(fract(vFace.y / .16) - .5) * 2.);
      color = vec3(.20, .21, .23) * slat * (.7 + .5 * noise1(vFace * 2.)) * (light * 2.4 + .03);
    } else {
      vec2 grime = vFace * vec2(.6, .16); float stain = cloud1(grime + seed), grain = noise1(vFace * 7.);
      vec3 wall = vTint * (.72 + .42 * stain) * (.92 + .16 * grain), body = wall * light * 1.25;
      float first = 4.2, top = high - vFace.y + vSize.y; bool shops = vLook.z > .5;
      color = body;
      if (kind == ${PLAIN}) {
        color = body * (1. - .3 * (1. - smoothstep(.01, .04, abs(fract(vFace.x / 3.) - .5))));
        // 标了泛光的构件由脚下的投光灯照亮
        if (vLook.w > .5) color += wall * vec3(1., .70, .42) * (1.5 * exp(-max(high, 0.) * .075) + .22) * (.55 + .45 * abs(vN.z));
      }
      else if (shops && vFace.y < first) {
        // 首层店铺：有纵深的亮店、招牌灯带和雨棚
        float count = max(1., floor(vWide / 5.2 + .5)), at = vFace.x / vWide * count, roll = hash1(vec2(floor(at) + vSide * 7., seed)); vec2 cell = vec2(fract(at), vFace.y / first), soft = fwidth(vec2(at, cell.y)) * .5 + .008;
        vec3 tint = roll < .55 ? vec3(1., .80, .56) : roll < .78 ? vec3(.86, .94, 1.) : roll < .9 ? vec3(1., .62, .52) : vec3(.56, .95, .90);
        float open = pane(vec2(cell.x, cell.y * 1.32 - .02), vec2(.44, .46), soft) * step(.10, roll);
        int side; vec3 size = vec3(vWide / count, first, 6.), hit = roomAt(cell * size.xy, size, ray, side); vec2 q = hit.xy / size.xy;
        vec3 inside = mix(vec3(.55, .47, .38), vec3(.5, .52, .54), fract(roll * 5.)) * (side == 0 ? .95 : side == 1 ? .68 : side == 2 ? .8 : .26);
        if (side < 2) {
          // 后墙和侧墙的货架：层板灯、成排的货和下方的柜子
          float run = side == 0 ? hit.x : hit.z, row = q.y * 5.5; vec2 item = vec2(floor(run / .34), floor(row)); float stock = step(.3, q.y) * step(q.y, .86);
          inside = mix(inside, .12 + .75 * fract(hash1(item + floor(at)) * vec3(3.7, 7.1, 11.3)), stock * step(fract(row), .62) * step(.12, fract(run / .34)) * .7);
          inside = mix(inside, tint * 1.4, stock * step(.90, fract(row))); inside = mix(inside, vec3(.10, .08, .07), step(q.y, .24));
        }
        if (side == 2) inside += tint * 3. * step(abs(abs(q.x - .5) - .2), .03);
        float bar = max(1. - smoothstep(.006, .006 + soft.x, abs(cell.x - .36)), 1. - smoothstep(.006, .006 + soft.x, abs(cell.x - .64)));
        inside = mix(inside * tint * mix(1.1, .6, hit.z / size.z), vec3(.012), bar * .9);
        color = body * .5; glow = inside * open * .9;
        vec3 sign_ = roll < .3 ? vec3(1., .52, .22) : roll < .55 ? vec3(.30, .86, 1.) : roll < .8 ? vec3(1., .82, .55) : vec3(1., .32, .46);
        glow += sign_ * 1.5 * pane(vec2(cell.x, (cell.y - .885) * 6. + .5), vec2(.27, .20), soft * vec2(1., 6.)) * step(.10, roll);
      } else {
        bool office = kind == ${OFFICE}; vec2 unit = office ? vec2(2.4, 3.9) : vec2(3.1, 3.2);
        float from = shops ? first : 0., tall = max(top - from - .7, 1.), floors = max(1., floor(tall / unit.y + .5)), bays = max(1., floor(vWide / unit.x + .5));
        vec2 grid = vec2(vFace.x / vWide * bays, (vFace.y - from) / tall * floors), id = floor(grid), cell = fract(grid), soft = fwidth(grid) * .5 + .004, opening = office ? vec2(.465, .42) : vLook.w > .5 ? vec2(.40, .36) : vec2(.27, .31);
        float glass = grid.y > floors ? 0. : pane(cell, opening, soft), suite = office ? 4. : 1., roll = hash1(vec2(floor(id.x / suite) + vSide * 17., id.y + floor(seed * 91.)));
        float wing = hash1(vec2(id.y * 1.9, seed * 37. + vSide)), chance = (office ? .34 : .36) * (.35 + 1.3 * wing) * (.5 + hash1(vec2(floor(id.x / 3.) + vSide * 7., id.y + seed * 17.)));
        float dim = .30 + 1.05 * pow(hash1(vec2(roll * 91., seed)), 2.); vec3 warm = hash1(vec2(roll * 37., 3.7)) < (office ? .35 : .74) ? vec3(1., .72, .43) : vec3(.88, .94, 1.);
        vec3 room = vec3(vWide / bays * suite, tall / floors, office ? 9. : 4.6); vec2 spot = vec2((mod(id.x, suite) + cell.x) / suite, cell.y), inner = (cell - .5) / opening;
        // 玻璃映出天空和对面街道的暖光
        float fresnel = .04 + .5 * pow(1. - ray.z, 4.);
        vec3 mirror = mix(uHaze * 1.1 + uBounce * .10 * exp(-high * .05), vec3(.02, .026, .05), clamp(ray.y * -1.2 + .5, 0., 1.)) * (.5 + 1.4 * fresnel) + vec3(.004, .006, .010);
        vec3 view = mirror * (.7 + .6 * noise1(vec2(id * 3.1) + seed));
        if (roll < chance) {
          vec3 deep = (office ? deskAt(spot, room, ray, roll) : homeAt(spot, room, ray, roll + seed)) * warm * dim;
          vec3 flat_ = vec3(.44, .38, .31) * (.65 + .6 * cell.y) * warm * dim; float fine = 1. - smoothstep(.05, .22, max(soft.x, soft.y));
          vec3 lit = mix(flat_, deep, fine);
          if (!office) { float drawn = fract(roll * 41.7), cover = drawn < .22 ? 0. : drawn > .84 ? 1. : .30 + .25 * drawn, cloth = smoothstep(1. - cover - .03, 1. - cover + .03, abs(inner.x)); lit = mix(lit, warm * dim * vec3(.46, .39, .31) * (.72 + .28 * sin(inner.x * 34. + seed)), cloth * fine); }
          else { float blind = hash1(vec2(id.x * 1.7 + vSide, id.y + seed)); lit = mix(lit, flat_ * .8 * (.8 + .2 * step(.5, fract(cell.y * 26.))), step(1. - blind * .9, cell.y * .55 + .5) * step(.55, blind) * fine); }
          view = lit * (1.12 + .55 * uPulse) * uGlow + mirror * .4;
        }
        float frame = max(smoothstep(.90 - soft.x * 2., .94, abs(inner.x)), smoothstep(.92 - soft.y * 2., .95, abs(inner.y)));
        if (!office) frame = max(frame, 1. - smoothstep(.03, .05 + soft.x * 3., abs(inner.x)));
        view = mix(view, body * .4 + .003, frame * (1. - smoothstep(.12, .4, soft.x)));
        // 楼层线脚与窗洞阴影
        float ledge = smoothstep(.06, .035, cell.y) - .7 * smoothstep(.90, .985, cell.y), crisp = 1. - smoothstep(.02, .2, soft.y);
        color = body * (1. + .6 * ledge * crisp) * (office ? .55 : 1.);
        color = mix(color, vec3(0.), glass); glow = view * glass;
        // 首层上沿的洗墙灯
        if (shops) color += wall * vec3(1., .66, .38) * exp(-(vFace.y - from) * .36) * (.55 + .45 * cos(vFace.x * 1.745)) * .55 * (1. - glass);
      }
    }
    vec3 c = hazed(color + glow, away);
    c += (hash1(gl_FragCoord.xy) - .5) * .003;
    gl_FragColor = vec4(film(c), uFade);
    #include <colorspace_fragment>
  }`;

/** 楼体零件清单。各游戏往里加盒子，最后一次成形。 */
export function createParts() {
  const list = [];
  const add = (kind, x, y, z, w, h, d, { tint = '#8d8478', seed = 0, shops = false, wide = false, yaw = 0 } = {}) => list.push({ kind, x, y, z, w, h, d, tint, seed, shops, wide, yaw });
  return {
    list, add,
    /** 一栋楼：主体、退台、女儿墙和屋顶设备。y 为底面高度。 */
    tower(x, z, w, h, d, random, { kind = random() < .45 ? OFFICE : HOME, tint, yaw = 0, shops = true, metre = 1, base = 0 } = {}) {
      const paint = tint ?? (kind === OFFICE ? ['#59636f', '#4d5661', '#6a6f78'] : ['#a08c76', '#8b7466', '#94979a', '#77675c', '#a59a88', '#6d5a50'])[Math.floor(random() * (kind === OFFICE ? 3 : 6))];
      const seed = random(), step = h * metre > 24 && random() < .62, low = step ? h * (.58 + random() * .2) : h, look = { tint: paint, seed, yaw, wide: random() < .5 };
      const c = Math.cos(yaw), s = Math.sin(yaw), put = (part, px, y, pz, pw, ph, pd, more) => add(part, x + c * px + s * pz, base + y + ph / 2, z - s * px + c * pz, pw, ph, pd, { ...look, ...more });
      put(kind, 0, 0, 0, w, low, d, { shops });
      const tw = step ? w * .72 : w, td = step ? d * .74 : d, u = 1 / metre;
      if (step) put(kind, 0, low, 0, tw, h - low, td);
      // 屋顶机组、楼梯间和水箱
      put(PLAIN, tw * .18, h, -td * .16, tw * .30, 2.6 * u, td * .30, { wide: false });
      for (let i = 0; i < 3; i++) put(METAL, (random() - .5) * tw * .62, h, (random() - .3) * td * .6, (1 + random() * 1.6) * u, (.8 + random() * .7) * u, (1 + random() * 1.4) * u);
      return { top: h, seed };
    },
    build(mood, { fade } = {}) {
      const box = new BoxGeometry(), geometry = box.clone(), n = list.length, size = new Float32Array(n * 3), look = new Float32Array(n * 4), tint = new Float32Array(n * 3);
      const material = new ShaderMaterial({ uniforms: { ...mood, uFade: { value: 1 } }, vertexShader: facadeVertex, fragmentShader: facadeFragment });
      const mesh = new InstancedMesh(geometry, material, n), place = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), grow = new Vector3(), color = new Color();
      box.dispose();
      for (const [i, p] of list.entries()) {
        mesh.setMatrixAt(i, place.compose(at.set(p.x, p.y, p.z), turn.setFromAxisAngle(up, p.yaw), grow.set(p.w, p.h, p.d)));
        size.set([p.w, p.h, p.d], i * 3); look.set([p.kind, p.seed, p.shops ? 1 : 0, p.wide ? 1 : 0], i * 4); color.set(p.tint).toArray(tint, i * 3);
      }
      geometry.setAttribute('aSize', new InstancedBufferAttribute(size, 3)); geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 4)); geometry.setAttribute('aTint', new InstancedBufferAttribute(tint, 3));
      mesh.name = 'night-buildings'; mesh.frustumCulled = false; mesh.computeBoundingBox?.();
      if (fade) mesh.userData.setFade = faded => { material.uniforms.uFade.value = faded ? .13 : 1; material.transparent = faded; material.depthWrite = !faded; material.needsUpdate = true; };
      return mesh;
    },
  };
}

/** 路灯：锥形灯杆、弯臂和灯头。list: [x, z, yaw]，臂朝局部 +x。 */
export function createLampPosts(mood, list, { high = 7, arm = 1.6 } = {}) {
  const u = 1 / mood.uMetre.value, tag = (geometry, lit) => geometry.deleteAttribute('uv').setAttribute('aLit', new BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(lit), 1));
  const pole = new CylinderGeometry(.055 * u, .10 * u, high * u, 8).translate(0, high * u / 2, 0), foot = new CylinderGeometry(.15 * u, .18 * u, .5 * u, 8).translate(0, .25 * u, 0);
  const bar = new CylinderGeometry(.035 * u, .05 * u, arm * u, 6).rotateZ(Math.PI / 2 - .12).translate(arm * .5 * u, (high - .02) * u, 0), head = new BoxGeometry(.62 * u, .09 * u, .24 * u).translate((arm + .1) * u, (high + .06) * u, 0), lens = new BoxGeometry(.5 * u, .03 * u, .18 * u).translate((arm + .1) * u, high * u, 0);
  const parts = [...[pole, foot, bar, head].map(part => tag(part, 0)), tag(lens, 1)], geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const material = new ShaderMaterial({ uniforms: mood,
    vertexShader: 'attribute float aLit; varying float vLit; varying vec3 vN, vAt; void main() { vLit = aLit; vN = mat3(instanceMatrix) * normal; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${COMMON} varying float vLit; varying vec3 vN, vAt; uniform vec3 uBounce; void main() { vec3 c = vec3(.055, .058, .065) * (.25 + .5 * max(vN.y, 0.) + .35 * abs(vN.x)) + uBounce * .03; c = mix(c, vec3(4., 2.9, 1.8), vLit); gl_FragColor = vec4(film(hazed(c, distance(cameraPosition, vAt))), 1.);
      #include <colorspace_fragment>
    }` });
  const mesh = new InstancedMesh(geometry, material, list.length), place = new Matrix4();
  list.forEach(([x, z, yaw = 0, y = 0], i) => mesh.setMatrixAt(i, place.makeRotationY(yaw).setPosition(x, y, z)));
  mesh.name = 'night-lamps'; mesh.frustumCulled = false;
  return mesh;
}

/** 灯头、车灯和招牌的光晕：朝向镜头的加色小片。list: [x, y, z, 大小, 颜色, 强度]。 */
export function createGlare(mood, list) {
  const geometry = new PlaneGeometry(2, 2), n = list.length, spot = new Float32Array(n * 4), tint = new Float32Array(n * 3), color = new Color();
  list.forEach(([x, y, z, size, value, power = 1], i) => { spot.set([x, y, z, size], i * 4); color.set(value).multiplyScalar(power).toArray(tint, i * 3); });
  geometry.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4)); geometry.setAttribute('aTint', new InstancedBufferAttribute(tint, 3));
  const material = new ShaderMaterial({ uniforms: mood, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute vec4 aSpot; attribute vec3 aTint; varying vec2 vP; varying vec3 vTint; varying float vAway; void main() { vP = position.xy; vTint = aTint; vec4 v = viewMatrix * modelMatrix * vec4(aSpot.xyz, 1.); vAway = -v.z; v.xy += position.xy * aSpot.w; v.z += .4; gl_Position = projectionMatrix * v; }',
    fragmentShader: `${COMMON} varying vec2 vP; varying vec3 vTint; varying float vAway; uniform float uPulse;
      void main() { float r = length(vP); if (r > 1.) discard; float core = exp(-r * r * 60.) * 1.3 + exp(-r * 6.5) * .42; core *= 1. - smoothstep(.6, 1., r); float seen = 1. - clamp((vAway - uHazeNear) / (uHazeFar - uHazeNear), 0., 1.) * .75; gl_FragColor = vec4(vTint * core * seen * (1. + .3 * uPulse), 1.); }` });
  const mesh = new InstancedMesh(geometry, material, n), one = new Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, one);
  mesh.name = 'night-glare'; mesh.frustumCulled = false; mesh.renderOrder = 2;
  return mesh;
}

const PAINT = [[.30, .012, .016], [.55, .54, .5], [.012, .02, .05], [.16, .17, .18], [.34, .34, .35], [.05, .075, .06], [.62, .34, .03]];
/** 真实车模。list: [车型, x, z, yaw, 配色序号]；moving 为真时每帧由 place() 更新位置。 */
export function createCarRows(mood, { models, map, mask }, list, { scale = 1 / mood.uMetre.value } = {}) {
  const material = new ShaderMaterial({ uniforms: { ...mood, map: { value: map }, uMask: { value: mask } },
    vertexShader: 'attribute vec3 aPaint; varying vec3 vPaint, vN, vAt; varying vec2 vUv; void main() { vUv = uv; vPaint = aPaint; vN = normalize(mat3(instanceMatrix) * normal); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${COMMON} uniform sampler2D map, uMask, uLamps; uniform vec4 uArea; uniform vec3 uBounce; varying vec3 vPaint, vN, vAt; varying vec2 vUv;
      void main() {
        vec3 skin = texture2D(map, vUv).rgb, zone = texture2D(uMask, vUv).rgb, n = normalize(vN), e = normalize(cameraPosition - vAt), r = reflect(-e, n);
        float paint = zone.r, pane = smoothstep(.4, .6, zone.g), lamp = smoothstep(.4, .6, zone.b), shade = dot(skin, vec3(.333)), tail = smoothstep(.16, .32, skin.r - max(skin.g, skin.b) * 1.35) * (1. - lamp);
        vec3 body = mix(mix(skin * .55, vPaint * (.25 + .85 * shade), paint), vec3(.006, .008, .010), pane), pool = texture2D(uLamps, (vAt.xz - uArea.xy) * uArea.zw).rgb;
        vec3 light = uBounce * .22 + pool * (.35 + .55 * max(n.y, 0.)) + vec3(.05, .055, .08) * (.5 + .5 * n.y);
        float fresnel = .05 + .75 * pow(1. - max(dot(n, e), 0.), 4.), gloss = mix(.10, 1., max(paint, pane));
        // 漆面映出天空、地平线上的灯带和路灯
        vec3 env = mix(uHaze * 1.2 + uBounce * .3, vec3(.02, .026, .05), smoothstep(-.05, .5, r.y)) + (pool * .8 + uBounce * .2) * smoothstep(.75, .98, r.y) + uBounce * 1.4 * exp(-abs(r.y - .08) * 14.) * (.4 + noise1(r.xz * 9.));
        vec3 c = body * light * 2.2 + env * fresnel * gloss + lamp * (.08 + .75 * shade * shade) * vec3(3., 2.8, 2.4) + tail * vec3(1.9, .06, .03);
        gl_FragColor = vec4(film(hazed(c, distance(cameraPosition, vAt))), 1.);
        #include <colorspace_fragment>
      }` });
  const place = new Matrix4(), at = new Vector3(), turn = new Quaternion(), up = new Vector3(0, 1, 0), grow = new Vector3().setScalar(scale), slots = [];
  const meshes = [...new Set(list.map(([model]) => model))].map(name => {
    const rows = list.filter(([model]) => model === name), geometry = models.getObjectByName(name).geometry.clone(), mesh = new InstancedMesh(geometry, material, rows.length);
    geometry.setAttribute('aPaint', new InstancedBufferAttribute(new Float32Array(rows.flatMap(([, , , , i = 0]) => PAINT[i % PAINT.length])), 3));
    rows.forEach((row, i) => slots[list.indexOf(row)] = [mesh, i]);
    mesh.name = 'night-cars'; mesh.frustumCulled = false;
    return mesh;
  });
  function put(index, x, z, yaw) { const [mesh, i] = slots[index]; mesh.setMatrixAt(i, place.compose(at.set(x, 0, z), turn.setFromAxisAngle(up, yaw), grow)); mesh.instanceMatrix.needsUpdate = true; }
  list.forEach(([, x, z, yaw], i) => put(i, x, z, yaw));
  return { meshes, put };
}

/** 下载地面贴图。任何一张失败都会抛出，由调用方保留原画面。 */
export async function loadGround(base) {
  const made = [], load = async (name, color) => {
    const texture = await bitmaps.loadAsync(base + name + '.webp');
    texture.wrapS = texture.wrapT = RepeatWrapping; texture.anisotropy = 12;
    if (color) texture.colorSpace = SRGBColorSpace;
    made.push(texture);
    return texture;
  };
  const done = await Promise.allSettled([load('roam/asphalt_02_diff', true), load('roam/asphalt_02_nor'), load('street/pave-diff', true), load('street/pave-nor')]), dispose = () => { for (const texture of made) texture.dispose(); };
  const broken = done.find(({ status }) => status === 'rejected');
  if (broken) { dispose(); throw broken.reason; }
  const [road, roadNormal, pave, paveNormal] = done.map(({ value }) => value);
  return { uRoad: { value: road }, uRoadN: { value: roadNormal }, uPave: { value: pave }, uPaveN: { value: paveNormal }, dispose };
}
