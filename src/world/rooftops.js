import * as THREE from 'three';
import { rng } from './kit.js';
import { openBox } from './static-batch.js';
import { snowGLSL, snowUniforms } from './snow-cover.js';

export function addRoofBeacon(beacons, x, top, z) {
  beacons.push(x, top + 1.2, z, 1.3, .062, .028, 1.65);
}

// 设备和底座各用共享几何与实例色，入远景时逐渐与屋面暗部融合。
function batch(scene, name, geometry, entries, material) {
  if (!entries.length) {
    geometry.dispose();
    return;
  }
  const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
  const transform = new THREE.Object3D(), color = new THREE.Color();
  entries.forEach(([x, y, z, w, h, d, rot, tint], i) => {
    transform.position.set(x, y, z);
    transform.rotation.y = rot;
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    mesh.setColorAt(i, color.set(tint));
  });
  mesh.name = name;
  scene.add(mesh);
}

export function buildRooftops(scene, lots, lights, quality) {
  const low = quality === 'low', random = rng(61), boxes = [], tanks = [];
  const material = new THREE.MeshStandardMaterial({ roughness: .92, metalness: .05 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, snowUniforms());
    shader.fragmentShader = snowGLSL + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float top = max(0., (vec4(normal, 0.) * viewMatrix).y);
      vec3 ambientRoof = vColor * vec3(.31, .27, .23) * mix(.54, 1., top);
      float farRoof = smoothstep(950., 5000., length(vViewPosition));
      outgoingLight = mix(ambientRoof, vec3(.0058, .0046, .0037), farRoof * .84);
      if (uSnow > 0.) outgoingLight = mix(outgoingLight, snowTint(vec3(.04)), uSnow * smoothstep(.44, .96, top));
      #include <opaque_fragment>
    `);
  };

  let covered = 0;
  for (const b of lots) {
    const { x, z, w, d, h, rot } = b;
    if (covered >= (low ? 220 : 710)) break;
    if (h < (low ? 36 : 17) || Math.min(w, d) < 10 || Math.hypot(x, z) > 2500) continue;
    covered++;
    const c = Math.cos(rot), s = Math.sin(rot), kind = random();
    const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    const piece = (entries, u, v, y, width, height, depth, tint) => {
      const [px, pz] = at(u, v);
      entries.push([px, h + y, pz, width, height, depth, rot, tint]);
    };
    piece(boxes, -w * .21, -d * .16, 0, Math.min(9, w * .36), 2.4 + kind * 2.4,
      Math.min(7, d * .34), kind < .5 ? '#332b25' : '#40362d');
    if (low) continue;

    if (kind < .27) {
      const width = Math.min(5.5, w * .22, d * .22);
      piece(tanks, w * .18, d * .19, 0, width, 3.5, width, '#403831');
    } else {
      // 并排的低矮机组与楼梯间之间留出检修通道。
      for (const side of [-1, 1]) piece(boxes, w * .21, d * (.17 + side * .12), 0,
        Math.min(5.2, w * .24), 1.35, Math.min(3.6, d * .16), '#3c3630');
    }

    if (h > 34 && Math.min(w, d) > 21) {
      if (kind > .965) {
        // 灯圈在屋面另一侧，避开机房和机组。
        const radius = Math.min(w, d) * .16;
        piece(tanks, -w * .21, d * .24, 0, radius * 2, .3, radius * 2, '#302c27');
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4;
          const [px, pz] = at(-w * .21 + radius * Math.cos(angle), d * .24 + radius * Math.sin(angle));
          lights.push(px, h + .55, pz, .71, .39, .16, .92);
        }
      } else if (kind < .08) {
        for (const offset of [-.12, .03, .18]) piece(boxes, w * offset, d * .31, 0,
          w * .12, .64, d * .13, '#31342a');
      } else if (kind > .87 && kind < .94) {
        piece(boxes, w * .13, -d * .37, 0, w * .27, 2.5, 1.1, '#514032');
        for (const side of [-1, 1]) {
          const [px, pz] = at(w * (.13 + side * .07), -d * .37);
          lights.push(px, h + 2.56, pz, .62, .25, .075, 1.05);
        }
      }
    }
  }
  batch(scene, 'roof-equipment', openBox().translate(0, .5, 0), boxes, material);
  if (!low) {
    const round = new THREE.CylinderGeometry(.5, .5, 1, 8).translate(0, .5, 0);
    // 侧面和顶部保留，底部埋在楼面内。
    round.setIndex(Array.from(round.index.array.slice(0, 8 * 9)));
    round.clearGroups();
    batch(scene, 'roof-tanks-and-pads', round, tanks, material);
  }
  return boxes.length + tanks.length;
}
