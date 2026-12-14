import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR_COLORS } from './palette.js';
import { batch } from '../../venue/market-scene.js';

// 车头沿 +X。每款车的车轮、车身、骑手烘进一份带顶点色的几何体。
function vehicleGeometry(model, id) {
  const pieces = [];
  const shell = CAR_COLORS[id], trim = id ? shell : '#ffda77';
  const pale = id ? new T.Color(shell).lerp(new T.Color('#d7dfe5'), .32) : '#f8fff1';
  function part(geometry, color, x, y, z) {
    geometry.translate(x, y, z);
    const tint = new T.Color(color), data = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) tint.toArray(data, i);
    geometry.setAttribute('color', new T.BufferAttribute(data, 3));
    pieces.push(geometry);
  }
  const box = (x, y, z, w, h, d, color) => part(new T.BoxGeometry(w, h, d), color, x, y, z);
  function wheel(x, z, r = .30) {
    part(new T.CylinderGeometry(r, r, .22, 12).rotateX(Math.PI / 2), '#121b27', x, r, z);
    part(new T.CylinderGeometry(r * .55, r * .55, .226, 10).rotateX(Math.PI / 2), '#899aa4', x, r, z);
  }
  if (model < 2) {
    wheel(.71, 0);
    if (model === 0) wheel(-.66, 0);
    else for (const sign of [-1, 1]) wheel(-.67, sign * .47);
    box(0, .37, 0, 1.49, .2, .41, shell);
    box(.59, .68, 0, .22, .59, .38, shell);
    box(.54, .98, 0, .14, .09, .69, '#49535b');
    box(.72, .88, 0, .15, .17, .29, '#ffffbd');
    box(-.13, .58, 0, .65, .19, .46, '#2f444c');
    const width = model ? 1.03 : .61;
    box(-.74, .78, 0, .53, .57, width, trim);
    box(-.74, 1.08, 0, .56, .085, width + .04, pale);
    // 骑手有独立的肩臂、面罩及头盔；俯视角能看见他扶住车把。
    box(-.11, .86, 0, .38, .54, .52, shell);
    for (const side of [-1, 1]) box(.16, .86, side * .27, .49, .15, .14, shell);
    part(new T.SphereGeometry(.30, 12, 8), trim, -.005, 1.34, 0);
    box(.22, 1.31, 0, .16, .15, .43, '#26354b');
  } else {
    const length = model === 2 ? 2.5 : 3.3, width = model === 2 ? 1.12 : 1.33;
    for (const x of [-.32, .32]) for (const side of [-1, 1]) wheel(x * length, side * width * .46);
    box(0, .48, 0, length, .32, width, shell);
    box(length * .28, .89, 0, length * .39, .56, width * .94, shell);
    box(length * .38, 1.16, 0, length * .16, .11, width * .82, '#294d62');
    box(length * .18, 1.23, 0, length * .23, .13, width, pale);
    box(-length * .19, 1, 0, length * .59, .87, width, model === 2 ? shell : pale);
    for (const side of [-1, 1]) {
      box(length * .28, 1.02, side * width * .48, length * .29, .25, .027, '#294758');
      box(-length * .19, .99, side * width * .51, length * .56, .13, .034, trim);
      box(length * .51, .59, side * width * .31, .05, .12, .22, '#fff3aa');
    }
    box(-length * .19, 1.45, 0, length * .58, .08, width, model === 2 ? pale : shell);
    if (model === 3) {
      box(-length * .19, 1.51, 0, length * .43, .06, .27, trim);
      box(length * .18, 1.34, 0, .18, .14, .58, trim);
      box(-length * .48, 1.61, 0, .17, .15, width * 1.14, shell);
    }
  }
  const result = mergeGeometries(pieces);
  pieces.forEach(g => g.dispose());
  return result;
}

export function createFleet(scene) {
  const batches = new Map(), pose = new T.Object3D();
  return {
    begin() {
      for (const body of batches.values()) {
        body.count = 0;
        body.visible = false;
      }
    },
    draw(car, x, z, heading, time = 0, reduced = false, model = car.vehicle) {
      const key = model * CAR_COLORS.length + car.id;
      let body = batches.get(key);
      if (!body) {
        const finish = new T.MeshLambertMaterial({ vertexColors: true });
        body = batch(scene, vehicleGeometry(model, car.id), finish, 1);
        batches.set(key, body);
      }
      const flash = car.invulnerable ? reduced ? .34 : .35 + .32 * Math.cos(time * 19) : car.stun ? .36 : 0;
      body.material.emissive.setRGB(flash, flash * .88, flash * .6);
      const scale = (car.id ? .88 : 1.13) * 1.3;
      const tumble = car.crashed && !reduced ? Math.min(1, (2 - car.crashed) / .62) : 0;
      const slide = !reduced && car.drift.seconds ? Math.sin(heading - Math.atan2(car.vz, car.vx)) : 0;
      pose.position.set(x, .03 + Math.sin(tumble * Math.PI) * 1.9 + tumble * .48, z);
      pose.rotation.set(tumble * Math.PI * 2.54 + Math.sign(slide) * Math.min(.42, Math.abs(slide) * 3), -heading - slide, 0, 'YXZ');
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      body.setMatrixAt(0, pose.matrix);
      body.instanceMatrix.needsUpdate = true;
      body.count = 1;
      body.visible = true;
      return body;
    },
  };
}
