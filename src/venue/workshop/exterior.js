import * as THREE from 'three';
import { box, neon, panel, signTex } from '../../world/kit.js';

export function buildWorkshop(quality) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#6c625a', emissive: '#4e4440', emissiveIntensity: .62 });
  const dark = new THREE.MeshStandardMaterial({ color: '#504b47', emissive: '#343038' });
  const amber = neon('#e5a357', .66);
  const glass = neon('#dfc7a4', .81);
  const trim = (material, w, h, d, x, y, z) => {
    const part = box(w, h, d, material, x, y, z);
    group.add(part);
    return part;
  };
  trim(dark, 55, .65, 45, 0, 0, 2.5);
  trim(steel, 52, 13, 36, 0, .65, -1.5);
  trim(dark, 53, .55, 37, 0, 13.65, -1.5);

  // 三跨北向采光锯齿，坡板封住折角，竖面是一排连续天窗。
  for (const x of [-17.4, 0, 17.4]) {
    const roof = trim(steel, 18.9, .63, 37.8, x, 16.35, -1.5);
    roof.rotation.z = .32;
    trim(dark, 1.28, 6.14, 37.0, x + 8.45, 14.08, -1.5);
    trim(glass, .18, 4.49, 34.8, x + 9.11, 14.72, -1.5);
    const end = new THREE.BufferGeometry();
    end.setAttribute('position', new THREE.Float32BufferAttribute([
      x - 9, 14, 16.84, x + 8.75, 14, 16.84, x + 8.75, 19.74, 16.84,
      x - 9, 14, -19.84, x + 8.75, 19.74, -19.84, x + 8.75, 14, -19.84,
    ], 3));
    end.computeVertexNormals();
    group.add(new THREE.Mesh(end, dark));
    if (quality !== 'low') for (const z of [-15, -8, -1, 6, 13]) {
      trim(steel, .23, 4.7, .38, x + 9.23, 14.62, z);
    }
  }
  // 装卸侧用卷帘、门吊与停车线引导视线到入口。
  for (const x of [-13, 12]) {
    trim(dark, 17.5, 9.7, .46, x, .68, 16.72);
    trim(steel, 15.6, 8.9, .2, x, .8, 17.04);
    for (let y = 1; y < 9.6; y += quality === 'low' ? 1.6 : .64) trim(dark, 15.6, .08, .14, x, y, 17.19);
    trim(glass, 13.4, .16, .32, x, 10.19, 17.21);
    trim(amber, .2, .03, 6, x - 9, .65, 21);
  }
  for (const x of [1.5, 23.5]) trim(dark, .65, 11.2, .75, x, .65, 23.6);
  trim(amber, 23.9, 1.03, 1.22, 12.5, 11.88, 23.6);
  trim(dark, 2.9, .65, 1.25, 9.5, 11.19, 23.61);
  trim(dark, .09, 3.05, .09, 9.5, 8.16, 23.61);
  trim(amber, .87, .37, .51, 9.5, 7.95, 23.61);
  const sign = panel(signTex([
    { text: '开发者工坊', font: '750 80px system-ui, "PingFang SC", sans-serif', color: '#bafcf0' },
    { text: 'DEV WORKSHOP', font: '680 40px system-ui, sans-serif', color: '#ffcd83' },
  ], { w: 512, h: 176, bg: '#132629', border: '#69b4aa', glow: 7 }), 20, 6.88, 1.13);
  sign.position.set(-12.7, 13.93, 18.05);
  group.add(sign);
  return { group, anchor: new THREE.Vector3(0, 21.5, 3), hub: new THREE.Vector3(0, 6, 20) };
}
