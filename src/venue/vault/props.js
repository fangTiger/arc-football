import * as THREE from 'three';
import { batch, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { t } from '../../world/i18n-city.js';

function boxes(root, material, items) {
  const pieces = batch(root, new THREE.BoxGeometry(), material, items.length);
  items.forEach(([x, y, z, w, h, d], i) => instance(pieces, i, x, y, z, w, h, d));
}

export function addVaultSecurity(scene, m) {
  const centers = [[-4.75, 5.34, -.40], [9.15, 6.25, -.54]];
  const mounts = batch(scene, new THREE.BoxGeometry(), m.frame, centers.length * 2);
  const cameraCase = surface('#61747a', { roughness: .57, metalness: .24 });
  const housings = batch(scene, new THREE.BoxGeometry(), cameraCase, centers.length * 2);
  const lensGeometry = new THREE.CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI / 2);
  const lenses = batch(scene, lensGeometry, m.dark, centers.length);
  const glass = batch(scene, lensGeometry.clone(), surface('#537b89', { metalness: .35, roughness: .24 }), centers.length);
  for (const [i, [x, y, yaw]] of centers.entries()) {
    instance(mounts, 2 * i, x, y + .11, -6.11, .24, .35, .12);
    instance(mounts, 2 * i + 1, x, y + .085, -5.85, .105, .12, .48);
    const mount = x - .07;
    const shellZ = -5.55;
    const front = d => [mount + Math.sin(yaw) * d, y, shellZ + Math.cos(yaw) * d];
    instance(housings, 2 * i, mount, y, shellZ, .35, .26, .64, undefined, yaw);
    const [hx, , hz] = front(.065);
    instance(housings, 2 * i + 1, hx, y + .145, hz, .39, .045, .75, undefined, yaw);
    const [lx, ly, lz] = front(.345);
    instance(lenses, i, lx, ly, lz, .23, .20, .07, undefined, yaw);
    const [gx, gy, gz] = front(.386);
    instance(glass, i, gx, gy, gz, .135, .135, .025, undefined, yaw);
  }

  const x = 6.32, y = 5.55;
  const plaque = surface('#927043', { roughness: .60, metalness: .36 });
  mesh(scene, new THREE.BoxGeometry(), plaque, x, y, -6.11, 1.87, .80, .15);
  const hours = sign(scene, 1.77, .71, x, y, -6.03, {
    fill: '#7b5c3c', ink: '#f9e4bd', border: '#caaa74', size: 85, aspectCorrect: true,
  });
  hours.face.name = 'vault-hours';
  return () => hours.paint(t('vaultHours'), '00:00 – 24:00');
}

export function addVaultCounterProps(scene, m, windows) {
  const counter = 1.175;
  const x = 6.72, z = -3.24;
  boxes(scene, m.dark, [
    ...windows.map(windowX => [windowX, 3.72, -3.75, .81, .36, .22]),
    [x, counter + .035, z, .78, .07, .48],
    [x, counter + .255, z - .183, .76, .40, .105],
  ]);
  boxes(scene, m.frame, [
    [x - .343, counter + .22, z, .08, .44, .47],
    [x + .343, counter + .22, z, .08, .44, .47],
    [x, counter + .46, z, .78, .10, .49],
  ]);
  boxes(scene, lit('#849bb4'), [[x, counter + .399, z + .204, .60, .023, .071]]);
  boxes(scene, surface('#68768e', { emissive: '#473b62', emissiveIntensity: .20 }),
    [[x, counter + .079, z + .06, .53, .019, .29]]);
  for (const [index, windowX] of windows.entries()) {
    const screen = sign(scene, .72, .28, windowX, 3.72, -3.635, {
      fill: '#15262a', ink: '#a7e3d5', border: '#48666b', size: 165, aspectCorrect: true,
    });
    screen.paint(String(index + 1).padStart(2, '0'));
  }
}

export function addVaultCart(scene, m) {
  const cart = new THREE.Group();
  cart.name = 'vault-cart';
  cart.position.set(-5.08, .013, -2.09);
  cart.rotation.y = -.40;
  scene.add(cart);

  const enamel = surface('#697d77', { metalness: .36, roughness: .54 });
  boxes(cart, enamel, [
    [0, .27, 0, .83, .10, 1.28],
    [0, .34, -.613, .83, .075, .052],
    [0, .34, .613, .83, .075, .052],
    [-.389, .34, 0, .052, .075, 1.23],
    [.389, .34, 0, .052, .075, 1.23],
  ]);
  boxes(cart, m.steel, [
    [-.34, .65, -.52, .055, .69, .060],
    [.34, .65, -.52, .055, .69, .060],
    [0, .995, -.52, .73, .063, .068],
  ]);
  boxes(cart, m.dark, [[0, .995, -.52, .48, .084, .086]]);

  const wheels = batch(cart, new THREE.CylinderGeometry(.117, .117, .068, 12).rotateZ(Math.PI / 2), m.dark, 4);
  const hubs = batch(cart, new THREE.CylinderGeometry(.052, .052, .077, 8).rotateZ(Math.PI / 2), m.steel, 4);
  const forks = batch(cart, new THREE.BoxGeometry(), m.steel, 4);
  for (const [i, x] of [-.34, .34].entries()) for (const [j, z] of [-.47, .47].entries()) {
    const index = i * 2 + j;
    instance(wheels, index, x, .118, z);
    instance(hubs, index, x, .118, z);
    instance(forks, index, x, .206, z, .085, .084, .09);
  }
}
