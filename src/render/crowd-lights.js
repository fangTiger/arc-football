// 看台闪光：每一笔读到的转账点亮一个座位（400 槽环形缓冲，加法混合 + 泛光），支持屏幕空间拾取
import * as THREE from 'three';
import { TEAM, CROWD_LIGHTS_MAX, CROWD_LIGHT_LIFE, ZERO } from '../config.js';
import { teamOfAddr } from '../match/rules.js';

export function createCrowdLights(scene, allSeats) {
  // 只用镜头看得到的三面看台（近侧看台在转播机位身后，闪光会拍不到）
  const seats = allSeats.filter((p) => p.z < 40);
  const M = CROWD_LIGHTS_MAX;
  const pos = new Float32Array(M * 3), col = new Float32Array(M * 3), birth = new Float32Array(M).fill(-1e4), size = new Float32Array(M);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('birth', new THREE.BufferAttribute(birth, 1));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const U = { uTime: { value: 0 }, uLife: { value: CROWD_LIGHT_LIFE }, uScale: { value: innerHeight / 2 }, uHover: { value: -1 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float birth; attribute float size; uniform float uTime; uniform float uLife; uniform float uScale; uniform float uHover;
      varying vec3 vc; varying float va;
      void main(){ float age=uTime-birth; float life=clamp(1.-age/uLife,0.,1.);
        float pop=exp(-age*2.)*3.; float hov=float(gl_VertexID)==uHover?1.:0.;
        va=(0.25+life*life*0.85+pop)*step(0.,age)*step(age,uLife); vc=color;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_PointSize=(size*(1.+pop*.6)+hov*1.2)*uScale/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vc; varying float va;
      void main(){ vec2 d=gl_PointCoord-.5; float r=length(d); if(r>.5) discard;
        float core=smoothstep(.5,0.,r); float a=pow(core,1.6)*0.9+smoothstep(.1,0.,r)*1.8;
        gl_FragColor=vec4(vc*a*va*1.6,1.); }`,
  }));
  pts.frustumCulled = false; scene.add(pts);
  addEventListener('resize', () => { U.uScale.value = innerHeight / 2; });

  const evs = new Array(M).fill(null);
  let head = 0, live = 0;
  const c = new THREE.Color();

  function add(ev, t) {
    const k = head; head = (head + 1) % M;
    if (!evs[k]) live++;
    const seat = seats[(parseInt(ev.hash.slice(-8), 16) + ev.idx * 7919) % seats.length];
    pos.set([seat.x, seat.y + 1.25, seat.z], k * 3);
    const team = ev.from === ZERO ? null : teamOfAddr(ev.from);
    c.set(team === null ? '#ffe9a8' : TEAM[team].color);
    if (ev.onPitch) c.lerp(new THREE.Color('#ffffff'), 0.35);
    col.set([c.r * 2.2, c.g * 2.2, c.b * 2.2], k * 3);
    birth[k] = t; size[k] = THREE.MathUtils.clamp(2.2 + Math.log10(ev.amount + 1) * 0.7, 2.2, 6); // 闪光是主角：要在转播视角下清楚可见
    evs[k] = { ...ev, lightSlot: k };
    for (const a of ['position', 'color', 'birth', 'size']) geo.attributes[a].needsUpdate = true;
  }

  const v = new THREE.Vector3();
  /** 屏幕坐标拾取：返回 14px 内最近的一个仍亮着的转账 */
  function pick(px, py, camera, t, radius = 14) {
    let best = null, bd = radius * radius;
    for (let k = 0; k < M; k++) {
      if (!evs[k] || t - birth[k] > CROWD_LIGHT_LIFE) continue;
      v.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]).project(camera);
      if (v.z > 1) continue;
      const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight, d = (sx - px) ** 2 + (sy - py) ** 2;
      if (d < bd) { bd = d; best = evs[k]; }
    }
    return best;
  }

  return {
    add, pick,
    hover(slot) { U.uHover.value = slot ?? -1; },
    update(t) { U.uTime.value = t; },
    count(t) { let n = 0; for (let k = 0; k < M; k++) if (evs[k] && t - birth[k] <= CROWD_LIGHT_LIFE) n++; return n; },
    get total() { return live; },
  };
}
