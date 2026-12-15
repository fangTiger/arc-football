import * as THREE from 'three';
import { batch, hash, instance } from '../../venue/market-scene.js';
import { rng } from '../../world/kit.js';
import { PARK } from '../../world/world.js';
import { parkFigures } from './park-figures.js';
import { SKATER_LIMIT } from './park-state.js';

export const PARK_RINK_CENTER = [PARK.cx + 2, PARK.cz - 28];
const halfWidth = 42, halfDepth = 23, iceHeight = .77, tau = Math.PI * 2;
const strokes = [
  [[.2, 0], [.8, 0], [1, .17], [1, .83], [.8, 1], [.2, 1], [0, .83], [0, .17], [.2, 0]],
  [[.1, .24], [.5, 0], [.5, 1]],
  [[0, .17], [.2, 0], [.8, 0], [1, .18], [1, .38], [0, .86], [0, 1], [1, 1]],
  [[0, 0], [.83, 0], [1, .15], [1, .34], [.76, .48], [.36, .48], [.83, .48], [1, .65], [1, .84], [.8, 1], [0, 1]],
  [[.74, 1], [.74, 0], [0, .62], [1, .62]],
  [[1, 0], [0, 0], [0, .46], [.78, .46], [1, .65], [1, .83], [.79, 1], [0, 1]],
  [[.9, 0], [.24, 0], [0, .29], [0, .83], [.19, 1], [.8, 1], [1, .82], [1, .63], [.79, .49], [0, .49]],
  [[0, 0], [1, 0], [.35, 1]],
  [[.2, .49], [0, .32], [0, .13], [.19, 0], [.8, 0], [1, .13], [1, .32], [.8, .49], [.2, .49], [0, .66], [0, .83], [.18, 1], [.82, 1], [1, .83], [1, .66], [.8, .49]],
  [[1, .49], [.21, .49], [0, .33], [0, .17], [.2, 0], [.79, 0], [1, .16], [1, .71], [.75, 1], [.13, 1]],
];

function etchedHeight(group) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(new Float32Array(4 * 15 * 6), 3);
  geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const marks = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: '#cce6f2', transparent: true, opacity: .69, depthWrite: false,
  }));
  marks.frustumCulled = false;
  group.add(marks);
  let prior, startedAt = -Infinity, count = 0;
  return (digits, now) => {
    if (digits !== prior) {
      prior = digits;
      startedAt = now;
      count = 0;
      for (const [index, char] of [...(digits ?? '')].entries()) {
        const path = strokes[Number(char)];
        for (let i = 1; i < path.length; i++) {
          for (const [x, z] of [path[i - 1], path[i]]) position.setXYZ(count++, -8.1 + index * 4.5 + x * 2.75, iceHeight + .026, 5 + z * 4.2);
        }
      }
      position.needsUpdate = true;
    }
    const visible = Math.floor(count / 2 * Math.min(1, (now - startedAt) / 2300)) * 2;
    geometry.setDrawRange(0, count ? visible : 0);
  };
}

function iceSurface(group) {
  const foundation = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.023, .56, 96),
    new THREE.MeshBasicMaterial({ color: '#4a514f' }));
  foundation.scale.set(halfWidth, 1, halfDepth);
  foundation.position.y = iceHeight - .32;
  group.add(foundation);
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 vIce;
      void main() {
        vIce = 2. * uv - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vIce;
      void main() {
        vec2 p = vIce;
        float edge = length(p);
        float ribbon = exp(-8. * abs(p.x + .31 * p.y + .26));
        float grain = fract(sin(dot(floor(p * vec2(610., 375.)), vec2(73.2, 11.5))) * 43758.54);
        float mist = sin(p.x * 14. + cos(p.y * 15.)) * sin(p.y * 13. - p.x * 20.);
        vec3 color = mix(vec3(.027, .084, .12), vec3(.21, .38, .47), .36 * ribbon + .28 * smoothstep(.34, 1., edge));
        color += (grain - .5) * .021 + mist * .012;
        color = mix(color, vec3(.37, .47, .52), smoothstep(.95 + mist * .012, 1., edge) * .76);
        float amber = exp(-9. * abs(p.y + .78)) * (.35 + .25 * cos(p.x * 28.));
        color += vec3(.13, .07, .018) * amber;
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  ice.name = 'xmas-rink-ice';
  ice.position.y = iceHeight;
  ice.scale.set(halfWidth, 1, halfDepth);
  group.add(ice);

  const positions = [], random = rng(6727);
  for (let i = 0; i < 144; i++) {
    const angle = random() * tau, radius = .38 + random() * .54, len = .006 + random() * .046;
    for (const a of [angle, angle + len]) {
      positions.push(Math.cos(a) * radius * halfWidth, iceHeight + .01, Math.sin(a) * radius * halfDepth);
    }
  }
  const scratches = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  group.add(new THREE.LineSegments(scratches, new THREE.LineBasicMaterial({
    color: '#a1bed0', transparent: true, opacity: .23, depthWrite: false,
  })));
}

function rinkRail(group) {
  const rim = new THREE.Mesh(new THREE.RingGeometry(.979, 1.048, 96).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#879fae' }));
  rim.position.y = iceHeight - .017;
  rim.scale.set(halfWidth, 1, halfDepth);
  group.add(rim);
  const rail = batch(group, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 300);
  const bulbs = batch(group, new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: '#ffd49c', toneMapped: false }), 144);
  const posts = 54;
  const edge = angle => [Math.cos(angle) * (halfWidth + 1.24), Math.sin(angle) * (halfDepth + .96)];
  for (let i = 0; i < posts; i++) {
    // 南侧留一个上冰口。
    if (i >= 12 && i <= 14) continue;
    const a = i / posts * tau, b = (i + 1) / posts * tau;
    const [x, z] = edge(a), [tx, tz] = edge(b);
    instance(rail, rail.count, x, 1.39, z, .41, 1.76, .42, '#665347');
    instance(rail, rail.count, x, 2.32, z, .52, .18, .52, '#adbfcc');
    if (i === 11) continue;
    const yaw = Math.atan2(z - tz, tx - x), length = Math.hypot(tx - x, tz - z);
    for (const y of [1.06, 1.92]) {
      instance(rail, rail.count, (x + tx) / 2, y, (z + tz) / 2, length, .19, .17, '#725847', yaw);
    }
    if (i % 2 === 0) for (const t of [.24, .53, .79]) {
      instance(bulbs, bulbs.count, THREE.MathUtils.lerp(x, tx, t), 1.9 - .26 * Math.sin(t * Math.PI),
        THREE.MathUtils.lerp(z, tz, t), .105, .15, .105);
    }
  }
}

export function buildRink(group, reduced = false) {
  iceSurface(group);
  rinkRail(group);
  const write = etchedHeight(group);
  const figures = parkFigures(group, SKATER_LIMIT);
  const tracks = new Map();
  let lastFrame, entrants = 0;
  return {
    track(skaters) {
      const present = new Set(skaters.map(row => row.address));
      for (const address of tracks.keys()) if (!present.has(address)) tracks.delete(address);
      entrants = 0;
      for (const { address, spinning } of skaters) {
        let actor = tracks.get(address);
        if (!actor) {
          const seed = hash(address);
          actor = { phase: seed / 0x100000000 * tau, lane: .68 + (seed % 31) * .008, turn: 0 };
          tracks.set(address, actor);
          entrants++;
        }
        actor.spinning = spinning;
      }
      return entrants;
    },
    update(now, digits) {
      write(digits, now);
      const dt = lastFrame == null || reduced ? 0 : Math.min(.06, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      figures.clear();
      for (const [address, actor] of tracks) {
        if (actor.spinning) actor.turn = THREE.MathUtils.euclideanModulo(actor.turn + dt * 3.9 + Math.PI, tau) - Math.PI;
        else {
          actor.phase += dt * (.112 + (1 - actor.lane) * .17);
          actor.turn *= Math.max(0, 1 - dt * 5);
        }
        const { phase, lane, turn } = actor;
        const yaw = Math.atan2(-halfWidth * Math.sin(phase), halfDepth * Math.cos(phase)) + turn;
        const stride = reduced || actor.spinning ? 0 : Math.sin(now * .005 + phase * 2.4);
        figures.add({ x: Math.cos(phase) * lane * halfWidth, y: iceHeight + .028,
          z: Math.sin(phase) * lane * halfDepth, yaw, step: stride }, address);
      }
    },
    clear() { tracks.clear(); },
  };
}
