import * as THREE from 'three';
import { canvas, glowTex, rng, tex } from './kit.js';
import { ZONES, zoneOf } from './world.js';

const signs = [
  ['酒樓', '#ff947c', '#4c1b2f', '#ffd3bb'],
  ['茶餐廳', '#f8b24e', '#4e3024', '#ffe8ac'],
  ['找換', '#83edd6', '#153943', '#b2e5e2'],
  ['冰室', '#779cf0', '#1b284b', '#ceddff'],
  ['食店', '#d4d07d', '#393d24', '#f8e9ab'],
  ['當舖', '#ef83c5', '#43254b', '#ffd0e4'],
];

// 用网格 UV 取图集切片，招牌正反面各自朝向行人。
function signAtlas() {
  const cell = 160, height = 320;
  const [image, ctx] = canvas(signs.length * cell, height * 2);
  for (const [i, [word, edge, background, text]] of signs.entries()) {
    for (const horizontal of [false, true]) {
      ctx.save();
      ctx.translate(i * cell, horizontal ? height : 0);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, cell, height);
      ctx.strokeStyle = edge;
      ctx.shadowColor = edge;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3;
      ctx.strokeRect(9, 10, cell - 18, height - 20);
      ctx.lineWidth = 1;
      ctx.strokeRect(16, 18, cell - 32, height - 36);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = text;
      for (const [j, glyph] of [...word].entries()) {
        const delta = j - (word.length - 1) / 2;
        ctx.save();
        if (horizontal) {
          ctx.translate(cell / 2 + delta * 39, height / 2);
          ctx.scale(.46, 3.05);
          ctx.font = '600 83px "PingFang TC", "Heiti TC", sans-serif';
          ctx.fillText(glyph, 0, 0);
        } else {
          ctx.font = '700 79px "PingFang TC", "Heiti TC", sans-serif';
          ctx.fillText(glyph, cell / 2, height / 2 + delta * 82, 100);
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }
  return tex(image);
}

export function residentialStyle(lot) {
  const zone = zoneOf(lot.x, lot.z);
  if (zone === 'mkt' && lot.h >= 12) return 8;
  if (zone === 'civ' && lot.h >= 18 && lot.style === 0) return 9;
  return lot.style;
}

function instances(geometry, specs, material = new THREE.MeshBasicMaterial()) {
  geometry.clearGroups();
  const mesh = new THREE.InstancedMesh(geometry, material, specs.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color(), scale = new THREE.Vector3();
  for (const [i, [x, y, z, w, h, d, angle, tint]] of specs.entries()) {
    matrix.makeRotationY(angle).scale(scale.set(w, h, d)).setPosition(x, y, z);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(tint));
  }
  return mesh;
}

function marketVehiclePose(road, time, side, initialZ, speed) {
  const a = road.pts[0], b = road.pts.at(-1);
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const margin = 12;
  const s0 = (initialZ - a[1]) * length / dz;
  const along = THREE.MathUtils.euclideanModulo(s0 - margin + time * speed * side, length - 2 * margin) + margin;
  const lane = side * Math.min(2, road.w * .245);
  return { x: a[0] + (dx * along + dz * lane) / length, z: a[1] + (dz * along - dx * lane) / length,
    yaw: Math.atan2(dx, dz) + (side < 0 ? Math.PI : 0) };
}

function wheelMeshes(group, wheels, arches, tint) {
  const tire = new THREE.CylinderGeometry(.5, .5, 1, 12).rotateZ(Math.PI / 2);
  const arch = new THREE.CylinderGeometry(.5, .5, 1, 12, 1, false, Math.PI, Math.PI).rotateZ(-Math.PI / 2);
  group.add(instances(tire, wheels), instances(arch, arches.map(spec => [...spec, 0, tint])));
}

function roof(group, w, h, depth, y, tint) {
  const form = new THREE.CylinderGeometry(.5, .5, 1, 10, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
  group.add(instances(form, [[0, y, 0, w, h, depth, 0, tint]]));
}

function buildBus() {
  const bus = new THREE.Group();
  bus.name = 'market-double-decker';
  const parts = [], wheels = [], arches = [];
  const put = (x, y, z, w, h, d, color) => parts.push([x, y, z, w, h, d, 0, color]);
  put(0, 1.20, 0, 2.54, .60, 10.65, '#93464b');
  put(0, .76, 0, 2.53, .30, 5.13, '#8c4549');
  for (const z of [-4.56, 4.55]) put(0, .76, z, 2.53, .30, 1.35, '#8c4549');
  put(0, 2.78, 0, 2.48, 2.82, 10.39, '#928a76');
  roof(bus, 2.48, .54, 10.40, 4.13, '#b2a38d');
  put(0, 2.51, 0, 2.56, .26, 10.68, '#a15555');
  put(0, .63, 5.38, 2.46, .32, .24, '#3f3539');
  put(0, 3.88, 5.22, 1.06, .22, .04, '#33312c');
  for (const side of [-1, 1]) {
    const x = side * 1.25;
    for (const y of [1.91, 3.37]) {
      put(x, y, -.12, .055, .97, 9.69, '#202c35');
      for (let i = 0; i < 7; i++) {
        const tint = (i + (y > 2 ? 2 : 0)) % 3 ? '#62625c' : '#988875';
        put(x * 1.027, y + .04, -4.26 + i * 1.37, .02, .73, 1.22, tint);
        put(x * 1.036, y + .47, -4.26 + i * 1.37, .02, .053, 1.12, '#aca08b');
      }
    }
    for (const wz of [-3.30, 3.24]) {
      arches.push([side * 1.25, .53, wz, .20, 1.27, 1.38]);
      wheels.push([side * 1.22, .53, wz, .40, 1.03, 1.03, 0, '#272630']);
      put(side * 1.37, .53, wz, .045, .28, .28, '#635954');
    }
    put(side * .9, .91, 5.51, .31, .18, .04, '#ffdfae');
    put(side * 1.13, .91, 5.50, .12, .17, .04, '#d59956');
    put(side * .89, .91, -5.36, .25, .19, .045, '#a5504d');
    put(side * 1.40, 2.4, 5.16, .22, .29, .22, '#584449');
    put(side * .56, 1.90, 5.24, 1.01, .97, .1, '#45515b');
    put(side * .56, 3.34, 5.24, 1.01, .91, .1, '#77736a');
    put(side * .54, 3.32, -5.23, .96, .82, .1, '#5b5d57');
  }
  // 双扇车门、轮眉和窗间条给近景提供车辆尺度。
  for (const z of [1.35, 2.02]) {
    put(-1.303, 1.32, z, .035, 1.94, .63, '#3b3d3e');
    put(-1.327, 1.63, z, .026, 1.16, .48, '#687574');
  }
  bus.add(instances(new THREE.BoxGeometry(), parts));
  wheelMeshes(bus, wheels, arches, '#513236');
  return bus;
}

function buildTaxi() {
  const taxi = new THREE.Group();
  taxi.name = 'market-red-taxi';
  const parts = [], wheels = [], arches = [];
  const put = (x, y, z, w, h, d, color) => parts.push([x, y, z, w, h, d, 0, color]);
  put(0, .73, 0, 1.81, .53, 4.38, '#b53340');
  put(0, .44, 0, 1.75, .24, 2.31, '#892f39');
  put(0, 1.26, -.17, 1.56, .58, 2.52, '#43495b');
  put(0, 1.59, -.18, 1.54, .13, 2.09, '#b8b8b6');
  roof(taxi, 1.52, .36, 2.05, 1.62, '#c3c1bb');
  put(0, 1.83, -.12, .79, .17, .30, '#ffd397');
  put(0, .5, 2.23, 1.67, .15, .19, '#807074');
  put(0, .59, 2.33, .78, .18, .04, '#372830');
  put(0, .58, -2.23, 1.43, .12, .1, '#667078');
  for (const side of [-1, 1]) {
    const x = side * .79;
    for (const z of [-1.47, 1.40]) {
      arches.push([side * .863, .36, z, .14, .84, .93]);
      wheels.push([side * .845, .36, z, .20, .68, .68, 0, '#262431']);
      put(side * .952, .36, z, .036, .25, .25, '#9c8f8c');
    }
    for (const z of [-1.34, -.40, .66, 1.03]) put(x, 1.23, z, .055, .49, .061, '#a5a0a1');
    put(x * 1.02, 1.45, -.18, .07, .05, 2.44, '#94949a');
    put(x * 1.16, .98, .78, .20, .15, .24, '#9f4247');
    put(side * .63, .81, 2.213, .43, .20, .05, '#ffe2b5');
    put(side * .64, .79, -2.21, .39, .18, .05, '#e95b5e');
  }
  taxi.add(instances(new THREE.BoxGeometry(), parts));
  wheelMeshes(taxi, wheels, arches, '#66313b');
  return taxi;
}

function streetDetails(group, road, lots, r) {
  const detail = [], pools = [], { ang, c, sp } = ZONES.mkt;
  const angle = -ang, ca = Math.cos(angle), sa = Math.sin(angle);
  const [start] = road.pts;
  const centerX = z => start[0] + (z - start[1]) * sa / ca;
  const put = (x, y, z, w, h, d, tint) => detail.push([x, y, z, w, h, d, angle, tint]);
  const warm = new THREE.Color('#e7a95e').multiplyScalar(.32);
  const cool = new THREE.Color('#9caac9').multiplyScalar(.24);
  for (let z = 219; z < 432; z += 26) {
    const x = centerX(z);
    put(x, .465, z, road.w, .025, 26.5, '#353740');
    put(x, .505, z + 5, .11, .026, 7.2, '#77716c');
    for (const side of [-1, 1]) {
      const o = side * (road.w / 2 + .65);
      put(x + o * ca, .66, z - o * sa, 1.30, .26, 26.3, '#51494a');
      put(x + (o - side * .57) * ca, .81, z - (o - side * .57) * sa, .12, .14, 26.28, '#72635b');
    }
    const side = (Math.round(z / 26) % 2) * 2 - 1;
    const px = x + road.w * .50 * side;
    put(px, 3.02, z, .12, 5.26, .12, '#5b5155');
    put(px - side * .72, 5.58, z, 1.5, .11, .14, '#645652');
    put(px - side * 1.28, 5.50, z, .52, .09, .30, '#e4b77f');
    pools.push([px - side * 1.42, .849, z, 12, 1, 14.5, angle, side < 0 ? warm : cool]);
  }
  for (const block of [2, 3, 4]) {
    const z = c[1] + block * sp * ca - sp * sa + 6;
    if (z > 433) continue;
    for (let k = -3; k <= 3; k++) {
      const o = k * 1.03;
      put(centerX(z) + o * ca, .511, z - o * sa, .53, .025, 3.4, '#8e8277');
    }
  }
  for (const lot of lots) {
    const side = Math.sign(lot.x - centerX(lot.z));
    const edgeX = lot.x - side * lot.w * .5 * ca, edgeZ = lot.z + side * lot.w * .5 * sa;
    const exterior = (u, y, v, w, h, d, color) =>
      put(edgeX - side * u * ca + v * sa, y, edgeZ + side * u * sa + v * ca, w, h, d, color);
    const length = Math.min(14, lot.d * .84);
    exterior(1.21, 3.82, 0, 2.42, .35, length, '#70605c');
    exterior(2.41, 3.92, 0, .14, .26, length + .12, '#8b7668');
    for (let v = -length * .5 + .38; v < length * .5; v += 2.75) {
      exterior(2.17, 2.08, v, .27, 3.54, .23, '#6e615b');
      exterior(.19, 2.2, v + .74, .17, 2.40, 1.25, r() < .42 ? '#a17e56' : '#574c53');
    }
    for (let y = 6.5; y < Math.min(lot.h - 1, 17); y += 3.1) {
      const v = (r() - .5) * length * .55;
      exterior(.64, y, v, 1.3, .20, length * .61, '#736462');
      exterior(1.27, y + .71, v, .08, .10, length * .61, '#a39889');
      for (let i = -2; i <= 2; i++) exterior(1.27, y + .40, v + i * length * .13, .045, .66, .056, '#82726a');
      exterior(.25, y + .89, v - .9, .51, .54, .76, '#a3a09b');
      for (let i = -1; i <= 1; i++) exterior(.518, y + .89 + i * .10, v - .9, .024, .027, .51, '#585357');
      if (r() < .69) {
        exterior(.83, y + 1.73, v + .5, 1.45, .052, .052, '#80726c');
        exterior(1.04, y + 1.38, v + .46, .57, .59, .047, r() < .5 ? '#aa7679' : '#9298aa');
        exterior(.76, y + 1.31, v + .66, .41, .69, .047, '#d1bca4');
      }
    }
  }
  const hardware = instances(new THREE.BoxGeometry(), detail);
  hardware.name = 'market-arcades-and-street';
  const poolGeo = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1 });
  group.add(hardware, instances(poolGeo, pools, poolMat));
}

export function buildStreetStyle(scene, roads, lots, quality) {
  const r = rng(603), mounts = [], panels = [], hosts = new Set(), arcadeLots = [];
  const signTime = { value: 0 };
  const { ang, c, sp } = ZONES.mkt;
  const sin = Math.sin(ang), cos = Math.cos(ang);
  const streets = roads.filter(road => road.zone === 'mkt' && road.axis === 0 && road.pts.length >= 7);
  const marketLots = lots.filter(lot => residentialStyle(lot) === 8 && Math.abs(lot.rot + ang) < .01);
  for (const road of streets) {
    const [a, b] = [road.pts[0], road.pts.at(-1)];
    const tangent = [-sin, cos];
    for (const lot of marketLots) {
      if (hosts.has(lot)) continue;
      const across = (lot.x - a[0]) * cos + (lot.z - a[1]) * sin;
      const along = (lot.x - a[0]) * tangent[0] + (lot.z - a[1]) * tangent[1];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const block = ((lot.z - c[1]) * cos - (lot.x - c[0]) * sin) / sp;
      const gap = Math.abs(across) - lot.w / 2 - road.w / 2;
      if (gap < .1 || gap > 8.5 || along < 6 || along > length - 6 || Math.abs(block - Math.round(block)) < .13) continue;
      // 市集主街的灯箱稍密，其余街道只留零星几个。
      const mainStreet = road.line === 1 && lot.z > 235 && lot.z < 445;
      if (!mainStreet && r() > (quality === 'low' ? .09 : .21)) continue;
      const side = Math.sign(across);
      const edgeX = lot.x - side * lot.w / 2 * cos, edgeZ = lot.z - side * lot.w / 2 * sin;
      const addSign = (y, w, h, offset, layout) => {
        const reach = gap + road.w * (.14 + r() * .12);
        const shift = reach + w * .12;
        const x = edgeX - side * shift * cos + tangent[0] * offset;
        const z = edgeZ - side * shift * sin + tangent[1] * offset;
        const tile = Math.floor(r() * signs.length);
        const gain = .55 + r() * .38;
        panels.push([x, y, z, w, h, tile, layout, gain, r()]);
        mounts.push([x + side * shift * cos * .5, y + h * .31, z + side * shift * sin * .5, shift, .12, .13, -ang, '#635052']);
        mounts.push([x, y, z, w + .19, h + .18, .22, -ang, '#392c41']);
      };
      const w = 1.37 + r() * 1.22;
      addSign(Math.min(lot.h - 3, 7.2 + r() * 6.2), w, w * (2.35 + r() * .54), 0, 0);
      if (mainStreet) arcadeLots.push(lot);
      if (r() < (mainStreet ? .87 : .30)) addSign(5.45 + r() * 2.1, 2.6 + r() * 2.35, .82 + r() * .77, (r() - .5) * lot.d * .70, 1);
      hosts.add(lot);
    }
  }
  const hardware = instances(new THREE.BoxGeometry(), mounts);
  hardware.name = 'market-sign-mounts';
  scene.add(hardware);
  if (panels.length) {
    const geometry = new THREE.PlaneGeometry();
    const mat = new THREE.MeshBasicMaterial({ map: signAtlas() });
    const faces = new THREE.InstancedMesh(geometry, mat, panels.length * 2);
    faces.name = 'market-signs';
    const tiles = new THREE.InstancedBufferAttribute(new Float32Array(panels.length * 8), 4);
    geometry.setAttribute('signData', tiles);
    const matrix = new THREE.Matrix4();
    panels.forEach(([x, y, z, w, h, tile, layout, gain, phase], i) => {
      [-1, 1].forEach((side, j) => {
        const angle = -ang + (side < 0 ? Math.PI : 0);
        matrix.makeRotationY(angle).scale(new THREE.Vector3(w, h, 1))
          .setPosition(x - side * sin * .12, y, z + side * cos * .12);
        faces.setMatrixAt(i * 2 + j, matrix);
        tiles.setXYZW(i * 2 + j, tile, layout, gain, phase);
      });
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uSignTime = signTime;
      shader.vertexShader = 'attribute vec4 signData; varying vec4 vSign; varying vec2 vSignUv;\n'
        + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
          vSign = signData; vSignUv = vMapUv;
          vMapUv = vec2((signData.x + mix(.022, .978, vMapUv.x)) / ${signs.length}.0,
            (1. - signData.y + mix(.012, .988, vMapUv.y)) * .5);`);
      shader.fragmentShader = 'uniform float uSignTime; varying vec4 vSign; varying vec2 vSignUv;\n'
        + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float swing = sin(uSignTime * 4.6 + vSign.w * 29.);
          float flicker = 1. - step(.78, vSign.w) * .24 * smoothstep(.85, 1., swing);
          vec2 edge = min(vSignUv, 1. - vSignUv);
          float border = 1. - smoothstep(.06, .16, min(edge.x, edge.y));
          float bulbs = smoothstep(.57, .87, sin((vSignUv.x + vSignUv.y) * 42. - uSignTime * 6. + vSign.w * 18.));
          diffuseColor.rgb *= vSign.z * flicker * (1. + step(.64, vSign.w) * border * bulbs * .20);`);
    };
    scene.add(faces);
  }
  const road = streets.find(item => item.line === 1 && item.pts[0][1] < 220 && item.pts.at(-1)[1] > 432);
  const local = new THREE.Group();
  local.name = 'market-near-street';
  const traffic = [];
  if (road) {
    traffic.push([buildBus(), 1, 350, 4.0], [buildTaxi(), -1, 386, 5.6]);
    local.add(...traffic.map(([vehicle]) => vehicle));
    if (quality !== 'low') streetDetails(local, road, arcadeLots, r);
    scene.add(local);
  }
  function update(time, reduced) {
    signTime.value = reduced ? 0 : time % 1000;
    if (!local.visible) return;
    for (const [vehicle, side, z0, speed] of traffic) {
      const pose = marketVehiclePose(road, time, side, z0, speed);
      vehicle.position.set(pose.x, .56, pose.z);
      vehicle.rotation.y = pose.yaw;
    }
  }
  update(0, false);
  return { hosts, update, updateView(position) {
    local.visible = Math.hypot(position.x - 995, position.z - 320, position.y) < 670;
  } };
}
