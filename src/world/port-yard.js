import * as THREE from 'three';
import { rng, glowTex } from './kit.js';
import { openBox } from './static-batch.js';
import { LAYOUT } from './catalog.js';
import { distToLine, PORT } from './world.js';
import { inSite } from './site-footprint.js';
import { along } from './road-topology.js';

const lampGrid = { x: PORT.x0 + 26, z: PORT.z0 + 40, spacing: 52, height: 34 };
const lampColumns = Math.ceil((PORT.x1 - lampGrid.x) / lampGrid.spacing);
const lampRows = Math.ceil((PORT.z1 - lampGrid.z) / lampGrid.spacing);
const yardBase = .4;
const laneCenters = [PORT.z0 + 100, PORT.z0 + 220];
const breakwater = { a: [PORT.x1 - 20, PORT.z0 + 6], b: [1345, -1150], width: 8, top: 2.7 };
const dockApronPlan = ([x, z]) => ({ x, from: z + 17, to: laneCenters[1] - 6.5, width: 25 });
const [workshopX, workshopZ] = LAYOUT.find(place => place.id === 'workshop').pos;

function containerMaterial(low) {
  const material = new THREE.MeshStandardMaterial({ roughness: .76, metalness: .15 });
  material.customProgramCacheKey = () => 'port-container:' + low;
  // 冷色漫反射底光保留背光箱面的颜色，箱顶多接收一点天光。
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vBox, vBoxNormal, vYard; varying float vTier;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vBox = position;
        vBoxNormal = normal;
        vTier = position.y * instanceMatrix[1].y / 2.6;
        vYard = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
      `);
    shader.fragmentShader = `
      varying vec3 vBox, vBoxNormal, vYard;
      varying float vTier;
      float boxLine(float d, float width, float aa) {
        return (1. - smoothstep(max(0., width - aa), width + aa, d)) * min(1., width / aa);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float roof = step(.5, vBoxNormal.y);
        float end = step(.5, abs(vBoxNormal.x));
        float side = mix(vBox.x, vBox.z, end);
        float edge = mix(6., 1.45, end) - abs(side);
        float faceAA = max(.012, fwidth(side) * .5);
        float tierAA = max(.009, fwidth(vTier) * .5);
        float floorY = fract(vTier);
        float tierEdge = min(floorY, 1. - floorY);
        float seam = boxLine(tierEdge, .024, tierAA);
        float rail = boxLine(abs(tierEdge - .06), .023, tierAA);
        float post = boxLine(edge, .15, faceAA);
        float roofEdge = min(6. - abs(vBox.x), 1.45 - abs(vBox.z));
        float rim = boxLine(roofEdge, .10, max(.012, fwidth(roofEdge) * .5));
        float paint = mix(1. - .26 * seam - .08 * rail - .10 * post, 1. - .10 * rim, roof);
        ${low ? '' : `
          float ridge = side * 2.5;
          float corrugation = sin(ridge * 6.28318) * (1. - smoothstep(.18, .50, fwidth(ridge)));
          float panel = smoothstep(.19, .31, edge) * smoothstep(.065, .11, tierEdge);
          float rod = boxLine(abs(abs(side) - .40), .048, faceAA) +
            boxLine(abs(abs(side) - 1.02), .042, faceAA);
          float split = boxLine(abs(side), .038, faceAA);
          float door = (-.07 - .23 * split + .13 * rod) * panel;
          paint += mix(.13 * corrugation * panel, door, end) * (1. - roof);
        `}
        diffuseColor.rgb *= paint;
      `).replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec2 firstLamp = vec2(${lampGrid.x}., ${lampGrid.z}.);
        vec2 cell = round((vYard.xz - firstLamp) / ${lampGrid.spacing}.);
        vec2 lampXZ = firstLamp + ${lampGrid.spacing}. * clamp(cell, vec2(0.),
          vec2(${lampColumns - 1}., ${lampRows - 1}.));
        vec2 offset = lampXZ - vYard.xz;
        vec3 lampDir = vec3(offset.x, ${lampGrid.height}. - vYard.y, offset.y);
        float falloff = 1. - smoothstep(3., 38., length(offset));
        float facing = max(0., dot(vBoxNormal, normalize(lampDir)));
        float skyFacing = 1. + .16 * roof - .08 * end;
        reflectedLight.directDiffuse += diffuseColor.rgb *
          (vec3(.42, .44, .48) * skyFacing + vec3(.66, .52, .39) * falloff * (.18 + .82 * facing));
      `);
  };
  return material;
}

function portPools(scene, lights, low) {
  const diameter = low ? 28 : 32;
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(diameter, diameter).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: glowTex(), color: new THREE.Color('#ffc897').multiplyScalar(.10),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }), lampColumns * lampRows);
  pools.name = 'portPool';
  const matrix = new THREE.Matrix4();
  let i = 0;
  for (let col = 0; col < lampColumns; col++) for (let row = 0; row < lampRows; row++) {
    const x = lampGrid.x + col * lampGrid.spacing, z = lampGrid.z + row * lampGrid.spacing;
    lights.push(x, lampGrid.height, z, 2.2, 1.2, .5, 8, x, lampGrid.height, z, .25, .14, .06, 30);
    pools.setMatrixAt(i++, matrix.makeTranslation(x, yardBase + .25, z));
  }
  scene.add(pools);
}

// 场桥零件和集卡零件各用一个实例批次，作为堆场背景挂在场景根节点。
function equipment(scene, low) {
  const cranes = [], trucks = [];
  const steel = '#8b7955', metal = '#4c515c', rubber = '#292d35';
  const gantrySites = [[714, laneCenters[0]], [828, laneCenters[0]], [973, laneCenters[0]], [1068, laneCenters[1]]];
  for (const [x, z] of low ? gantrySites.slice(0, 3) : gantrySites) {
    for (const dx of [-4.7, 4.7]) {
      for (const dz of [-9, 9]) {
        cranes.push([x + dx, 9, z + dz, 1.12, 18, 1.3, steel]);
        cranes.push([x + dx, .8, z + dz, 2.3, 1.6, 2.5, metal]);
      }
      cranes.push([x + dx, 18, z, 1.25, 2.05, 21, steel]);
    }
    cranes.push([x, 18.7, z + 3, 11, 1.2, 3.3, metal]);
    if (!low) {
      cranes.push([x + 3.2, 16.2, z + 3, 2.6, 2.7, 2.65, '#687981']);
      cranes.push([x, 14.1, z + 3, .18, 8, .18, metal]);
      cranes.push([x, 10.1, z + 3, 4.9, .44, 1.8, steel]);
    }
  }
  const truckSites = [[754, 0], [872, 0], [930, 0], [1016, 0], [942, 1], [999, 1], [1106, 1], [765, 1]];
  const cargo = ['#654548', '#3c6170', '#555a4e'];
  for (const [i, [x, lane]] of (low ? truckSites.slice(0, 4) : truckSites).entries()) {
    const z = laneCenters[lane] + (i % 2 ? 3.2 : -3.2), dir = i % 2 ? -1 : 1;
    trucks.push([x, .82, z, 12, .54, 2.24, metal]);
    trucks.push([x + dir * 5.1, 1.95, z, 2.7, 2.18, 2.52, i % 2 ? '#969286' : '#527978']);
    trucks.push([x - dir * 1.45, 2.02, z, 8.25, 1.96, 2.43, cargo[i % cargo.length]]);
    if (!low) {
      trucks.push([x + dir * 6.46, 2.42, z, .09, .63, 1.92, '#35455f']);
    }
    for (const ax of [-4.65, -3.35, 4.6]) for (const az of [-1.12, 1.12]) {
      trucks.push([x + dir * ax, .46, z + az, .92, .93, .38, rubber]);
    }
  }
  const geometry = openBox(), matrix = new THREE.Matrix4(), color = new THREE.Color();
  const material = new THREE.MeshStandardMaterial({ roughness: .82 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.23, .24, .27);
    `);
  };
  for (const [name, parts] of [['port-gantries', cranes], ['port-trucks', trucks]]) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    mesh.name = name;
    parts.forEach(([x, y, z, w, h, d, tint], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, yardBase + y, z));
      mesh.setColorAt(i, color.set(tint));
    });
    scene.add(mesh);
  }
}

function laneMarkings(scene, apron) {
  const width = PORT.x1 - PORT.x0 - 56, step = 17, dashes = Math.floor(width / step);
  const marks = [];
  if (apron) {
    const { x, from, to } = apron;
    for (const edge of [-11.5, 11.5]) marks.push([x + edge, (to + from) / 2, .18, to - from]);
    for (let z = from + 6; z < to - 5; z += 10) marks.push([x, z, .18, 4.5]);
  }
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#666069' }), laneCenters.length * (dashes + 2) + marks.length);
  mesh.name = 'port-lane-markings';
  const matrix = new THREE.Matrix4();
  let i = 0;
  for (const z of laneCenters) {
    for (const edge of [-7.9, 7.9]) {
      mesh.setMatrixAt(i++, matrix.makeScale(width, 1, .23).setPosition(PORT.x0 + 28 + width / 2, yardBase + .22, z + edge));
    }
    for (let j = 0; j < dashes; j++) {
      mesh.setMatrixAt(i++, matrix.makeScale(7, 1, .28).setPosition(PORT.x0 + 36 + step * j, yardBase + .22, z));
    }
  }
  for (const [x, z, w, d] of marks) {
    mesh.setMatrixAt(i, matrix.makeScale(w, 1, d).setPosition(x, .63, z));
    mesh.setColorAt(i++, new THREE.Color('#fae2bc'));
  }
  scene.add(mesh);
}

// 码头双塔之间保留车行通道，排队与通行线一直延伸到集卡道。
function dockApron(scene, { x, from, to, width }) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, to - from).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#373b42' }));
  floor.name = 'dock-apron';
  floor.position.set(x, .615, (from + to) / 2);
  scene.add(floor);

}

export function portRoamSurfaces(dock) {
  const { x, from, to, width } = dockApronPlan(dock);
  const { a, b, top } = breakwater;
  return [
    { name: 'dock-apron', site: 'dock', cls: 3, w: width, pts: [[x, from], [x, to], [x, laneCenters[1]]], y: [.235, .235, 0] },
    { name: 'breakwater', site: 'lighthouse', cls: 3, w: breakwater.width,
      pts: [a, along(a, b, .03), b], y: [0, top - .38, top - .38] },
  ];
}

export function portYard(scene, lights, dock, low, roads = [], workshop) {
  const apron = dock && dockApronPlan(dock);
  const r = rng(41), palette = ['#734045', '#365982', '#326356', '#888b8a', '#895337', '#454c58'].map(color => new THREE.Color(color));
  const boxes = [];
  for (let x = PORT.x0 + 30; x < PORT.x1 - 30; x += 15) for (let z = PORT.z0 + 70; z < PORT.z1 - 18; z += 3.2) {
    if (Math.floor((x - PORT.x0) / 75) % 2 === 1 && (x - PORT.x0) % 75 < 18) continue;
    if (laneCenters.some(center => Math.abs(z - center) < 20)) continue;
    const tiers = 1 + Math.floor(r() * 4);
    if (dock && Math.abs(x - dock[0]) < 44 && z > dock[1] - 9 && z < dock[1] + 22) continue;
    boxes.push([x, tiers, z]);
  }
  // 工坊前庭延伸到首条作业通道。按箱垛边缘留净距，保留其余箱垛的配色顺序。
  const yardRoads = roads.filter(road => road.zone === 'port' || road.site === 'workshop');
  const stacks = [];
  for (const [x, tiers, z] of boxes) {
    const tint = palette[Math.floor(r() * palette.length)];
    if (Math.abs(x - workshopX) < 28 + 6 && z > workshopZ + 13 - 1.45 && z < workshopZ + 42 + 1.45) continue;
    if (apron && Math.abs(x - apron.x) < 18.5 && z > apron.from - 1.45 && z < apron.to + 1.45) continue;
    if (workshop && inSite(workshop, x, z, 7)) continue;
    if (yardRoads.some(road => distToLine(road.pts, x, z) < road.w / 2 + 6.2)) continue;
    stacks.push([x, tiers, z, tint]);
  }
  const mesh = new THREE.InstancedMesh(openBox().translate(0, .5, 0).scale(12, 2.6, 2.9), containerMaterial(low), stacks.length);
  mesh.name = 'port-containers';
  const matrix = new THREE.Matrix4();
  stacks.forEach(([x, tiers, z, tint], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(1, tiers, 1).setPosition(x, yardBase, z));
    mesh.setColorAt(i, tint);
  });
  scene.add(mesh);
  if (apron) dockApron(scene, apron);
  portPools(scene, lights, low);
  equipment(scene, low);
  if (!low) laneMarkings(scene, apron);

  // 防波堤和堤上的灯沿用原有岸线。
  const { a, b, width, top } = breakwater, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const bw = new THREE.Mesh(new THREE.BoxGeometry(width, 3, 1), new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: .9 }));
  bw.scale.set(1, 1, length);
  bw.position.set((a[0] + b[0]) / 2, top - 1.5, (a[1] + b[1]) / 2);
  bw.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
  scene.add(bw);
  for (let t = 0; t <= 1; t += 24 / length) lights.push(a[0] + (b[0] - a[0]) * t, 6, a[1] + (b[1] - a[1]) * t, 1.4, .8, .4, 6);
  return stacks.length;
}
