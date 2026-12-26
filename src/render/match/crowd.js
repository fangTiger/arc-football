// 满座看台：真人观众预先渲染成图块，每人一张朝向镜头的小图，一次绘制画完整座球场。
import { InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial, Mesh, Color, Vector2 } from 'three';
import { TEAM } from '../../config.js';
import { rng } from '../textures.js';

export const ROW_D = .8, ROW_H = .45, ROWS = 20, BASE = 1.2;
const GAP = .56, TALL = 1.5 * 176 / 112;
const COLUMNS = 20, POSES = 6;
/** 四面看台：长度、中心、朝向、上座率。近侧在转播机位身后，只坐一半。 */
export const STANDS = [
  { len: 150, x: 0, z: -45, yaw: 0, full: .965, side: 0 },
  { len: 150, x: 0, z: 45, yaw: Math.PI, full: .4, side: 0 },
  { len: 96, x: -66, z: 0, yaw: Math.PI / 2, full: .965, side: -1 },
  { len: 96, x: 66, z: 0, yaw: -Math.PI / 2, full: .965, side: 1 },
];

/** 看台第 row 排两端各延长多少米（负数为缩短），让相邻两面沿对角线相接，四角不留空。 */
export function cornerReach({ len, x }, row) {
  const back = row * ROW_D;
  // 长边前沿在 z=±45，端线看台前沿在 x=±66
  return (x === 0 ? 66 : 45) + back - len / 2;
}

/** 每排的座位：世界坐标、朝向和球迷属于哪一边（-1 青队，1 橙队，0 混坐）。 */
export function seatPlan(roll = rng(4207)) {
  const seats = [];
  for (const stand of STANDS) {
    const c = Math.cos(stand.yaw), s = Math.sin(stand.yaw);
    for (let row = 0; row < ROWS; row++) {
      const half = stand.len / 2 + cornerReach(stand, row), count = Math.floor(half * 2 / GAP), y = BASE + (row + 1) * ROW_H;
      for (let i = 0; i < count; i++) {
        const across = (i + .5) * GAP - half;
        // 每隔一段留出过道
        const aisle = Math.abs(((across + 300) % 15) - 7.5) < .62;
        if (roll() > stand.full || aisle) { roll(); continue; }
        const lx = across + (roll() - .5) * .12, lz = -.42 - row * ROW_D;
        seats.push({ x: stand.x + c * lx + s * lz, y, z: stand.z - s * lx + c * lz, side: stand.side, row, across });
      }
    }
  }
  return seats;
}

const vertexShader = `
  attribute vec3 aSeat; attribute vec4 aFan; attribute vec3 aShirt;
  uniform float uTime, uExcite; uniform vec2 uSides;
  varying vec2 vUv; varying vec3 vShirt; varying float vTint, vLight, vHigh;
  void main() {
    float roll = aFan.y, side = aFan.z;
    float mood = uExcite * (side < -.5 ? uSides.x : side > .5 ? uSides.y : 1.);
    // 起立有先后，情绪退去后陆续坐下
    float up = step(roll * .8 + .06, mood);
    float beat = uTime * (1.7 + roll * .9) + roll * 40.;
    float clap = step(.80 - mood * .3, fract(roll * 7.31 + floor(uTime * .07 + roll * 9.) * .377));
    float pose = up > .5 ? 4. + step(.5, fract(beat)) : clap > .5 ? 2. + step(.5, fract(beat * 1.9)) : step(.5, fract(roll * 13.7 + floor(uTime * .11 + roll * 5.) * .43));
    vec2 at = uv;
    if (aFan.w > .5) at.x = 1. - at.x;
    vUv = vec2((aFan.x + at.x) / ${COLUMNS}., 1. - (pose + 1. - at.y) / ${POSES}.);
    vHigh = uv.y;
    float hop = up * abs(sin(beat * 3.1416)) * .16;
    vec3 toEye = cameraPosition - aSeat; toEye.y = 0.;
    vec3 look = normalize(toEye), across = vec3(look.z, 0., -look.x);
    float big = .97 + fract(roll * 3.3) * .1;
    vec3 place = aSeat + across * position.x * big + vec3(0., position.y * big + hop - .07, 0.) + look * .1;
    vShirt = aShirt; vTint = aShirt.x + aShirt.y + aShirt.z > .001 ? 1. : 0.;
    // 前排受灯塔直射，越靠后越暗；每人略有明暗差
    vLight = mix(1.05, .62, clamp((aSeat.y - 1.6) / 9., 0., 1.)) * (.82 + fract(roll * 17.) * .3);
    gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
  }`;
const fragmentShader = `
  uniform sampler2D map, mask; uniform float uGain;
  varying vec2 vUv; varying vec3 vShirt; varying float vTint, vLight, vHigh;
  void main() {
    vec4 look = texture2D(map, vUv);
    float edge = clamp((look.a - .5) / max(fwidth(look.a), .0001) + .5, 0., 1.);
    if (edge < .06) discard;
    float shirt = texture2D(mask, vUv).r * vTint;
    float tone = dot(look.rgb, vec3(.3, .59, .11));
    vec3 colour = mix(look.rgb, vShirt * (.35 + tone * 5.), shirt);
    // 腿部被前排挡住光线
    colour *= vLight * mix(.45, 1., smoothstep(.05, .4, vHigh)) * uGain;
    gl_FragColor = vec4(colour, edge);
    #include <colorspace_fragment>
  }`;

export function createStandCrowd(scene, { map, mask }) {
  const seats = seatPlan(), roll = rng(88), plane = new PlaneGeometry(1.5, TALL).translate(0, TALL / 2, 0), geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  for (const name of ['position', 'uv']) geometry.setAttribute(name, plane.attributes[name]);
  const place = new Float32Array(seats.length * 3), fan = new Float32Array(seats.length * 4), shirt = new Float32Array(seats.length * 3), color = new Color();
  const fans = [[TEAM[0].color, TEAM[0].accent], [TEAM[1].color, TEAM[1].accent]];
  for (const [i, seat] of seats.entries()) {
    place.set([seat.x, seat.y, seat.z], i * 3);
    fan.set([Math.floor(roll() * COLUMNS), roll(), seat.side, roll() < .5 ? 1 : 0], i * 4);
    const wearing = roll(), side = seat.side || (roll() < .5 ? -1 : 1), [main, accent] = fans[side < 0 ? 0 : 1];
    // 两端是死忠球迷，多数穿队色；长边混坐，穿队色的较少
    const share = seat.side ? .62 : .24;
    if (wearing < share) color.set(wearing < share * .82 ? main : accent).multiplyScalar(.72 + roll() * .4).toArray(shirt, i * 3);
    else if (wearing > .9) color.set(['#e9ebee', '#9fb0c6', '#b4392f', '#d8b63c', '#4a6fae'][Math.floor(roll() * 5)]).multiplyScalar(.75).toArray(shirt, i * 3);
  }
  geometry.setAttribute('aSeat', new InstancedBufferAttribute(place, 3));
  geometry.setAttribute('aFan', new InstancedBufferAttribute(fan, 4));
  geometry.setAttribute('aShirt', new InstancedBufferAttribute(shirt, 3));
  geometry.instanceCount = seats.length;
  const uniforms = { map: { value: map }, mask: { value: mask }, uTime: { value: 0 }, uExcite: { value: 0 }, uSides: { value: new Vector2(1, 1) }, uGain: { value: 1 } };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, alphaToCoverage: true, side: 2 });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'match-crowd'; mesh.frustumCulled = false; mesh.raycast = () => {};
  scene.add(mesh);
  return {
    mesh, uniforms, count: seats.length,
    /** 进球方的死忠全力欢呼，对方看台只有零星起立。 */
    favour(team) { uniforms.uSides.value.set(team === 0 ? 1.1 : .16, team === 1 ? 1.1 : .16); },
    update(time, excite) { uniforms.uTime.value = time; uniforms.uExcite.value = excite; },
    dispose() { mesh.removeFromParent(); geometry.dispose(); plane.dispose(); material.dispose(); },
  };
}
