import * as THREE from 'three';

export const LANE_COLORS = ['#8bd8e7', '#b5a0ea', '#e89fbe', '#e6be86'];
export const laneX = lane => (lane - 1.5) * 2.45;
export const HIT_Z = 1;
export const SPEED = 26;

export function unitMesh(scene, geometry, color, x, y, z, w, h, d, options) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, ...options }));
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  scene.add(mesh);
  return mesh;
}

export function buildCityscape(scene, box, plane) {
  const buildingCount = 120;
  const bodies = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), buildingCount);
  const lights = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({
    color: '#f5d2c9', transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), buildingCount * 30);
  const roofs = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: '#a17ca4' }), buildingCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const towerColors = ['#191d35', '#202039', '#252442', '#272442', '#1e263d'];
  const windowColors = ['#ecc78c', '#a5c5e4', '#d9a3c5'];
  let lamps = 0;
  function instance(mesh, i, x, y, z, w, h, d) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < buildingCount; i++) {
    const far = i >= 72;
    const side = i % 2 ? 1 : -1;
    const x = far ? (i - 96) * 2.9 : side * (8 + (i * 31 % 21) * .69);
    const z = far ? -95 - (i * 29 % 24) : -7 - (i * 37 % 88);
    const w = 1.65 + (i * 13 % 11) * .21;
    const h = 3.6 + (i * 27 % 23) * .63;
    const d = 2.15 + i % 4 * .53;
    instance(bodies, i, x, h / 2 - .24, z, w, h, d);
    bodies.setColorAt(i, color.set(towerColors[i % towerColors.length]));
    instance(roofs, i, x, h - .18, z, w * .82, .09, d * .85);
    for (let row = 1; row < Math.min(11, h / .87); row++) {
      for (let col = -1; col <= 1; col++) {
        if ((i * 7 + row * 3 + col * 5) % 4 === 0) continue;
        instance(lights, lamps, x + col * w * .28, row * .81, z + d / 2 + .012, .11 + w * .036, .28, 1);
        lights.setColorAt(lamps++, color.set(windowColors[(i + row + col + 1) % windowColors.length]));
      }
    }
  }
  lights.count = lamps;
  scene.add(bodies, roofs, lights);
  return lights.material;
}

export function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  gradient.addColorStop(0, '#ffffffc0');
  gradient.addColorStop(.38, '#ffffff68');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 48, 48);
  return new THREE.CanvasTexture(canvas);
}

export function whaleSilhouette() {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 110;
  const whale = canvas.getContext('2d');
  whale.setTransform(31, 0, 0, -31, 145, 58);
  whale.fillStyle = '#d7dbef';
  whale.beginPath();
  whale.moveTo(-4, .15);
  whale.bezierCurveTo(-3.7, 1.8, -.9, 1.7, 1.3, .83);
  whale.quadraticCurveTo(2.8, .22, 3.25, .72);
  whale.quadraticCurveTo(3.5, 1.76, 4.74, 1.64);
  whale.quadraticCurveTo(4.54, .97, 3.99, .38);
  whale.quadraticCurveTo(4.76, .49, 5.1, -.28);
  whale.quadraticCurveTo(4.18, -.63, 3.33, -.14);
  whale.quadraticCurveTo(1.7, -.12, .7, -.53);
  whale.quadraticCurveTo(.03, -1.31, -.77, -1.37);
  whale.quadraticCurveTo(-.63, -.9, -.84, -.58);
  whale.bezierCurveTo(-2.17, -.87, -4.07, -.66, -4, .15);
  whale.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
