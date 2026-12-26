import * as THREE from 'three';
import { rng } from './kit.js';

const coats = ['#577d8c', '#b36b52', '#678475', '#8f6278', '#6c6280', '#c1a58a', '#ab9b73'];
const skins = ['#bf8a6b', '#dabb94', '#986842', '#dfac92', '#8b5e4f'];
const trousers = ['#393d50', '#334953', '#46404a', '#51443c'];
const hair = ['#28212d', '#3f2d2c', '#302d30', '#6c4c39'];

export function walkingAreas({ roads, places, marketRoad, crossing, plazaTrees, distToLine, onLand, clearance }) {
  const groundRoads = roads.filter(road => !road.y && road.name !== 'bridge').map(road => ({
    road, pts: road.pts,
  }));
  const patches = [];
  const random = rng(7309);

  function patch(x, z, reach, populate, platform) {
    const street = groundRoads.filter(({ road, pts }) => distToLine(pts, x, z) < reach + road.w);
    const safe = (px, pz, crossing = false) => (platform ? platform(px, pz) : onLand(px, pz, 2))
      && clearance(px, pz) > .65
      && !street.some(({ road, pts }) => !(crossing && road === marketRoad)
        && distToLine(pts, px, pz) < road.w * .5 + .62);
    const people = [];
    function add(x, z, dx, dz, options = {}) {
      const { y = .42, phase = random(), yaw = random() * 6.283, speed = .80 + random() * .44, avoid = () => false, crossing } = options;
      const length = Math.hypot(dx, dz);
      const checks = Math.max(1, Math.ceil(length / .6));
      for (let i = 0; i <= checks; i++) {
        const px = x + dx * i / checks, pz = z + dz * i / checks;
        if (!safe(px, pz, crossing) || avoid(px, pz)) return false;
      }
      const pick = colors => new THREE.Color(colors[Math.floor(random() * colors.length)]);
      people.push({ x, y, z, dx, dz, length, phase, yaw, crossing,
        speed, size: .87 + random() * .21,
        coat: pick(coats), skin: pick(skins), trousers: pick(trousers), hair: pick(hair) });
      return true;
    }
    const paving = populate(add, safe);
    if (people.length) patches.push({ x, z, people, paving });
  }

  if (marketRoad && crossing) {
    const { x: crossX, z: crossZ, tx, tz, fraction, spacing } = crossing;
    const half = marketRoad.w * .5;
    const center = z => crossX + (z - crossZ) * tx / tz;
    patch(995, 320, 145, add => {
      for (const side of [-1, 1]) {
        const avoid = (px, pz) => {
          const row = Math.round((pz - 226.5) / 26);
          const treeSide = -((Math.round((219 + row * 26) / 26) % 2) * 2 - 1);
          const along = (pz - crossZ) / tz - 8.3;
          const joint = Math.abs(along - Math.round(along / spacing) * spacing);
          return pz < 218 || pz > 433 || joint < 7.55 || (side === treeSide && Math.abs(pz - 226.5 - row * 26) < 1.55
            && Math.abs(px - center(pz)) < half + 2.65);
        };
        for (let z = 221; z < 427; z += 4.2 + random() * 2.6) {
          const x = center(z) + side * (half + 2.9);
          const phase = random();
          if (random() < .38) {
            add(x + side * .67, z, 0, 0, { yaw: side * 1.2, avoid });
            add(x + side * .36, z + 1.1, 0, 0, { yaw: Math.PI + side * 1.2, avoid });
          } else {
            const length = 3.6 + random() * 5.5;
            const dx = tx * length, dz = tz * length;
            const walk = { phase, speed: .89 + random() * .25, avoid };
            if (add(x, z, dx, dz, walk)) add(x + side * .76, z + .69, dx, dz, walk);
            else add(x, z, 0, 0, { avoid });
          }
        }
      }
      const reach = half + 1.82;
      const roadY = .56 + marketRoad.cls * .04;
      if (fraction > 0 && fraction < 1) for (const offset of [-.58, .58]) {
        add(crossX - tz * reach + tx * offset, crossZ + tx * reach + tz * offset,
          tz * reach * 2, -tx * reach * 2, { phase: 0, crossing: { ...crossing, reach, half, roadY } });
      }
    });
  }

  patch(0, 0, 175, add => {
    const avoid = (x, z) => plazaTrees.some(([tx, , tz]) => Math.hypot(x - tx, z - tz) < 1.7);
    // 主轴铺装位于环路内侧，南侧避开两处水景。
    for (const side of [-1, 1]) for (const shoulder of [-1, 1]) {
      add(side * 128, shoulder * 2.6, side * 30, 0, { y: .57, avoid });
      add(side * 133, shoulder * 4.1, side * 25, 0, { y: .57, avoid });
      add(shoulder * 2.2, side * 88, 0, side * 35, { y: .57, avoid });
      add(shoulder * 4, side * 113, 0, 0, { y: .57, yaw: -side * .65, avoid });
    }
  });

  for (const place of Object.values(places)) {
    // 放映厅已有贴合台阶和门前灯池的人群。
    if (place.site) {
      const { site } = place;
      patch(site.x, site.z, Math.max(site.right - site.left, site.front - site.back), add => {
        for (const [x, z, dx, dz, y] of site.walks) add(x, z, dx, dz, { y });
      });
      continue;
    }
    if ((!place.clear && !place.frontage) || !place.hub || place.id === 'cinema') continue;
    const [x, z] = place.pos;
    const front = place.frontage ?? Math.max(place.hub.z + 4.1, place.clear * .52);
    const lighthouse = place.id === 'lighthouse';
    const platform = lighthouse ? (px, pz) => Math.hypot(px - x, pz - z) < 15.7 : null;
    const sizes = lighthouse ? [[12, 5]] : [[34, 16], [24, 12], [16, 8], [10, 5]];
    patch(x, z, front + 42, (add, safe) => {
      // 先确定一整块避开车道、建筑和水面的铺装，再在铺装内安排停留与行走。
      for (const offset of [0, 4, 8]) for (const [w, d] of sizes) {
        const centerZ = z + front + offset + d / 2;
        let clear = true;
        for (let i = 0; i <= Math.ceil(w); i++) for (let j = 0; j <= Math.ceil(d); j++) {
          if (!safe(x - w / 2 + i / Math.ceil(w) * w, centerZ - d / 2 + j / Math.ceil(d) * d)) clear = false;
        }
        if (!clear) continue;
        const y = lighthouse ? .12 : .444;
        const walk = w * .47, pair = { y, phase: .36, speed: .93 };
        add(x - walk / 2, centerZ + d * .17, walk, 0, pair);
        add(x - walk / 2 + .8, centerZ + d * .31, walk, 0, pair);
        for (const side of [-1, 1]) {
          add(x + side * w * .29, centerZ - d * .15, 0, 0, { y, yaw: side * .65 });
          add(x + side * w * .35, centerZ - d * .025, 0, 0, { y, yaw: Math.PI + side * .65 });
        }
        if (w >= 20) add(x - w * .24, centerZ + d * .32, 0, -d * .49, { y });
        return { x, z: centerZ, y, w, d };
      }
    }, platform);
  }
  return patches;
}

export function walkingPose(person, time) {
  const { length, phase, speed, crossing } = person;
  let travel = length ? (phase * 2 + time * speed / length) % 2 : 0;
  let y = person.y;
  let moving = Boolean(length);
  if (crossing) {
    const lap = Math.floor(time / crossing.period);
    const fraction = THREE.MathUtils.clamp((time % crossing.period - crossing.start) / crossing.duration, 0, 1);
    travel = lap % 2 === 0 ? fraction : 1 + fraction;
    moving = fraction > 0 && fraction < 1;
    const edge = (1 - 2 * Math.min(fraction, 1 - fraction)) * crossing.reach;
    y = THREE.MathUtils.lerp(crossing.roadY, y,
      THREE.MathUtils.smoothstep(edge, crossing.half + .32, crossing.reach));
  }
  const progress = 1 - Math.abs(1 - travel);
  const yaw = length ? Math.atan2(person.dx, person.dz) + (travel > 1 ? Math.PI : 0) : person.yaw;
  return { x: person.x + progress * person.dx, y, z: person.z + progress * person.dz, yaw, moving };
}

export function buildPedestrians(input) {
  const group = new THREE.Group();
  group.name = 'city-pedestrians';
  const patches = walkingAreas(input);
  const capacity = patches.reduce((total, patch) => total + patch.people.length, 0);
  const material = new THREE.MeshBasicMaterial();
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float vFigureLight;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 n = normalize(mat3(instanceMatrix) * normal);
      vFigureLight = .48 + .36 * max(0., n.y) + .16 * max(0., dot(n, vec3(-.7,.15,.69)));
    `);
    shader.fragmentShader = 'varying float vFigureLight;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb *= vFigureLight;
    `);
  };
  function batch(geometry, parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity * parts);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  const cubes = batch(new THREE.BoxGeometry(), 7);
  const heads = batch(new THREE.SphereGeometry(.5, 7, 5), 2);
  // 漫游会接管这批行人，换成写实人物；taken 为真时不再绘制方块身体。
  const crowd = group.userData.crowd = { bodies: [cubes, heads],
    people: () => nearby.flatMap(({ people }) => people), pose: person => walkingPose(person, crowd.time) };
  const paved = patches.filter(patch => patch.paving).length;
  const pavement = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vTile;
        void main() {
          vTile = uv;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 vTile;
        void main() {
          vec2 uv = vTile;
          vec2 edge = min(uv, 1. - uv);
          vec2 tile = uv * vec2(18., 9.);
          tile.x += mod(floor(tile.y), 2.) * .5;
          vec2 joint = abs(fract(tile) - .5);
          float mortar = smoothstep(.46, .50, max(joint.x, joint.y)) * (1. - smoothstep(.035,.12,fwidth(tile.x)));
          vec2 fromDoor = (uv - vec2(.5, .74)) * vec2(1.45, 1.14);
          float light = exp(-dot(fromDoor, fromDoor) * 13.);
          float rim = smoothstep(.018, .035, min(edge.x, edge.y));
          vec3 stone = mix(vec3(.046,.041,.047), vec3(.125,.100,.081), light);
          gl_FragColor = vec4(stone * (mix(.76,1.,rim) - mortar * .24),1.);
        }`,
    }), paved);
  pavement.name = 'venue-warm-paving';
  pavement.frustumCulled = false;
  pavement.raycast = () => {};
  pavement.count = 0;
  group.add(pavement);
  const transform = new THREE.Object3D();
  const pavingMatrix = new THREE.Matrix4();
  let nearby = [];

  function update(time) {
    cubes.count = heads.count = 0;
    crowd.time = time;
    if (crowd.taken) return;
    for (const { people } of nearby) for (const person of people) {
      const { phase, speed, size, coat, skin, trousers, hair } = person;
      const { x, y, z, yaw, moving } = walkingPose(person, time);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const step = moving ? Math.sin(time * 6.4 * speed + phase * 7) : 0;
      const bob = Math.abs(step) * .031;
      const sway = Math.sin(time * 1.5 + phase * 7) * .023;
      function part(mesh, across, up, forward, w, h, d, tint, pitch = 0) {
        transform.position.set(x + (across * cos + forward * sin) * size, y + up * size,
          z + (forward * cos - across * sin) * size);
        transform.scale.set(w * size, h * size, d * size);
        transform.rotation.set(pitch, yaw + (mesh === heads ? sway : 0), 0, 'YXZ');
        transform.updateMatrix();
        mesh.setMatrixAt(mesh.count, transform.matrix);
        mesh.setColorAt(mesh.count++, tint);
      }
      part(cubes, 0, 1.12 + bob, 0, .43, .56, .25, coat);
      part(heads, sway, 1.58 + bob, .018, .27, .31, .26, skin);
      part(heads, sway, 1.665 + bob, -.027, .28, .19, .259, hair);
      for (const side of [-1, 1]) {
        const swing = step * side;
        part(cubes, side * .115, .43 + bob, swing * .12, .135, .73, .15, trousers, -swing * .30);
        part(cubes, side * .11, .064 + Math.max(0, swing) * .07, swing * .22 + .052, .15, .12, .29, trousers);
        part(cubes, side * .248, 1.09 + bob, -swing * .10, .113, .47, .127, coat, swing * .51);
      }
    }
    for (const mesh of [cubes, heads]) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  return {
    group, update,
    updateView(position, radius) {
      nearby = patches.filter(({ x, z }) => Math.hypot(position.x - x, position.y, position.z - z) < radius);
      pavement.count = 0;
      for (const { paving } of nearby) if (paving) {
        const { x, y, z, w, d } = paving;
        pavement.setMatrixAt(pavement.count++, pavingMatrix.makeScale(w, 1, d).setPosition(x, y, z));
      }
      if (pavement.count) pavement.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of group.children) { mesh.dispose(); mesh.geometry.dispose(); }
      pavement.material.dispose();
      material.dispose();
    },
  };
}
