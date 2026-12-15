import * as THREE from 'three';
import { PARK } from '../../world/world.js';
import { sailAt } from './harbor-model.js';
import { TWELVE } from './twelve-data.js';

export function createTwelveModels(scene, world, tree) {
  const root = new THREE.Group();
  root.name = 'twelve-days-gifts';
  scene.add(root);
  const palette = {
    snow: '#d5e0e8', copper: '#be8151', gold: '#ddaf62', red: '#883c4c',
    blue: '#477683', green: '#385e46', brown: '#614738', skin: '#bc967f',
  };
  const materials = Object.fromEntries(Object.entries(palette).map(([key, color]) => [key,
    new THREE.MeshStandardMaterial({ color, roughness: .73, emissive: color, emissiveIntensity: .25 })]));
  const light = new THREE.MeshBasicMaterial({ color: '#ffdaa0', transparent: true, opacity: .67 });
  const sphere = new THREE.SphereGeometry(1, 12, 8), cone = new THREE.ConeGeometry(1, 1, 10);
  const cylinder = new THREE.CylinderGeometry(1, .78, 1, 16), torus = new THREE.TorusGeometry(1, .13, 8, 20);
  const rows = new Map();
  let parade;
  const boatMatrix = new THREE.Matrix4(), boatPosition = new THREE.Vector3(), boatHeading = new THREE.Vector3();
  const quietWater = new THREE.Vector3();
  sailAt(0, quietWater, boatHeading);
  function part(group, geometry, material, x, y, z, sx, sy = sx, sz = sx) {
    const mesh = new THREE.Mesh(geometry, materials[material] ?? material);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }

  function bird(group, day) {
    const swan = day === 7, feather = day === 1 ? 'brown' : day === 3 ? 'copper' : day === 4 ? 'blue' : 'snow';
    part(group, sphere, feather, 0, 1.18, 0, 1.45, 1, 2.15);
    const wings = [-1, 1].map(side => part(group, sphere, feather, side * .96, 1.32, -.2, .55, .49, 1.62));
    const neck = part(group, sphere, feather, 0, swan ? 2.66 : 2.01, 1.2, .43, swan ? 1.61 : .8, .65);
    neck.rotation.x = .19;
    const y = swan ? 3.9 : 2.53;
    part(group, sphere, feather, 0, y, 1.75, .51);
    part(group, cone, 'gold', 0, y - .12, 2.31, .25, .72, .25).rotation.x = Math.PI / 2;
    if (day === 3) part(group, sphere, 'red', 0, y + .5, 1.75, .19, .32, .15);
    if (swan) part(group, torus, 'blue', 0, .17, 0, 2.3, 2.3, .12).rotation.x = Math.PI / 2;
    const egg = day === 6 ? part(group, sphere, 'gold', 0, .52, -2.2, .44, .61, .44) : undefined;
    if (egg) egg.visible = false;
    return { wings, egg };
  }

  function person(group, day) {
    const dancer = day === 9, uniform = dancer ? 'blue' : day === 10 ? 'red' : 'green';
    part(group, cone, uniform, 0, 2.08, 0, 1.03, 2.07, .76).rotation.z = Math.PI;
    part(group, sphere, 'skin', 0, 3.47, 0, .49, .57, .49);
    part(group, cylinder, day === 10 ? 'red' : 'brown', 0, 3.96, 0, .55, .36, .55);
    for (const side of [-1, 1]) {
      part(group, cylinder, uniform, side * 1.05, 2.8, 0, .17, 1.55, .17).rotation.z = side * (dancer ? -.8 : -.38);
      part(group, cylinder, 'brown', side * .34, .6, 0, .18, 1.23, .18);
    }
    if (day === 11) {
      part(group, sphere, 'copper', .58, 2.47, .73, .69, .63, .52);
      part(group, cylinder, 'gold', .73, 3.85, .37, .1, 2.72, .11).rotation.z = -.18;
      part(group, cylinder, 'gold', .15, 3.62, .5, .1, 1.8, .11).rotation.z = -.35;
    }
    if (day === 12) {
      part(group, cylinder, 'red', 0, 1.96, .95, .75, 1.03, .75);
      part(group, cylinder, 'gold', 0, 2.46, .95, .79, .11, .79);
      part(group, cylinder, 'snow', 0, 2.53, .95, .72, .08, .72);
    }
  }

  function mount(day) {
    const { place } = TWELVE[day - 1], venue = world.places[place], group = new THREE.Group();
    group.name = 'twelve-day-' + day;
    if (place === 'tree') {
      group.position.set(day === 1 ? tree.target.x - 38 : PARK.cx + 2, .8,
        day === 1 ? tree.target.z + 13 : PARK.cz - 28);
    } else if (place === 'bridge') group.position.copy(world.bridgeTops[0]).add(new THREE.Vector3(0, 5, 0));
    else if (venue) {
      group.position.copy(venue.group.position);
      group.position.z += day === 4 ? 8 : day === 5 ? 19 : day === 12 ? 20 : 29;
      group.position.y += day === 4 ? (venue.hub?.y ?? 22) + 3 : day === 5 ? 12 : day === 7 ? 1.35 : 2;
    }
    if (day === 7) group.position.copy(quietWater).add(new THREE.Vector3(0, .72, -32));
    root.add(group);
    if (day === 1) {
      part(group, cylinder, 'brown', 0, 5, 0, .68, 10, .68);
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4, x = Math.cos(a) * 3.4, z = Math.sin(a) * 3.4;
        part(group, sphere, 'green', x, 10 + j * .66, z, 3.5, 3.4, 3.5);
        part(group, sphere, 'gold', x * 1.65, 9.3 + j * .63, z * 1.65, .62, .92, .62);
      }
    }
    const figures = Array.from({ length: day }, (_, i) => {
      const figure = new THREE.Group();
      group.add(figure);
      const angle = 2 * Math.PI * i / day;
      const wide = day === 7 || day === 9;
      const x = wide ? Math.sin(angle) * 18 : (i - (day - 1) * .5) * (day === 5 ? 3.1 : 4);
      const z = wide ? Math.cos(angle) * (day === 9 ? 12 : 7) : 0;
      const Y = day === 1 ? 8.8 : 0;
      figure.position.set(x, Y, z);
      figure.rotation.y = wide ? angle : .17 * (i % 2 ? 1 : -1);
      const model = day <= 4 || day === 6 || day === 7 ? bird(figure, day) : null;
      let fill;
      if (day === 5) part(figure, torus, 'gold', 0, 1.65, 0, 1.22);
      if (day === 8) {
        part(figure, cylinder, 'copper', 0, 1.03, 0, 1.08, 2.06, 1.08);
        part(figure, torus, 'gold', 0, 2, 0, .9, .9, .55).rotation.x = Math.PI / 2;
        part(figure, torus, 'brown', 0, 1.58, 0, 1.05, 1.05, .26).rotation.x = Math.PI / 2;
        fill = part(figure, cylinder, 'snow', 0, 2.08, 0, .82, .05, .82);
        fill.visible = false;
      }
      if (day >= 9) person(figure, day);
      const glow = part(figure, sphere, light, 0, day >= 9 ? 4.5 : 3.6, 0, .38);
      glow.visible = false;
      return { figure, x, z, Y, angle, ...model, glow, fill, until: -Infinity };
    });
    rows.set(day, { group, figures, count: 0 });
    return rows.get(day);
  }

  return {
    trigger(day, lane, now, amount = 0, point) {
      const row = rows.get(day);
      if (!row) return;
      if (point && day === 1) row.lightPoint = point.clone().sub(row.group.position);
      const figure = row.figures[lane < 0 ? row.count % day : lane];
      if (!figure) return;
      row.count++;
      figure.until = now + (day === 2 || day === 7 ? 8000 : 1800);
      if (figure.egg) {
        figure.egg.visible = true;
        figure.egg.scale.setScalar(.52 + .15 * Math.log10(1 + Math.max(0, amount)));
      }
      if (figure.fill) figure.fill.visible = true;
    },
    update(through, now, unique) {
      for (let day = 1; day <= through; day++) if (!rows.has(day)) mount(day);
      for (const [day, row] of rows) {
        row.group.visible = day <= through;
        if (!row.group.visible) continue;
        if (day === 7) {
          parade ??= scene.getObjectByName('xmas-parade-boats');
          if (parade?.count > 0) {
            parade.getMatrixAt(parade.count - 1, boatMatrix);
            boatPosition.setFromMatrixPosition(boatMatrix);
            boatHeading.setFromMatrixColumn(boatMatrix, 0).setY(0).normalize();
            row.group.position.copy(boatPosition).addScaledVector(boatHeading, -32);
            row.group.position.y = .72;
            row.group.rotation.y = Math.atan2(boatHeading.x, boatHeading.z);
          }
        }
        for (const [index, { figure, x, z, Y, angle, wings, glow, until }] of row.figures.entries()) {
          const span = day === 2 || day === 7 ? 8000 : 1800;
          const left = Math.max(0, (until - now) / span);
          glow.visible = left > 0;
          glow.scale.setScalar(.15 + .32 * left);
          if (day === 1 && row.lightPoint && left) {
            figure.position.copy(row.lightPoint);
            figure.position.y += .6 + Math.sin(Math.PI * left) * 1.3;
          } else {
            figure.position.x = x + (day === 2 && left ? (1 - left) * 48 * (x < 0 ? -1 : 1) : 0);
            figure.position.z = day === 7 ? z - Math.abs(index - 3) * 3.3 : z;
            figure.position.y = Y + (left && day !== 2 && day !== 7 ? Math.sin(left * Math.PI * 2) ** 2 * .66 : 0);
          }
          if (day === 2) {
            const car = left && world.bridgeTraffic.lead(index === 0 ? 'in' : 'out');
            if (car) {
              figure.position.copy(car.position).sub(row.group.position).y += 4.1;
              figure.rotation.y = car.yaw;
            }
          }
          if (day === 7) figure.rotation.y = 0;
          if (day === 9) figure.rotation.y = angle + (row.spin ?? 0);
          if (wings) wings.forEach((wing, i) => { wing.rotation.z = (i ? 1 : -1) * left * Math.sin(now / 145) * .6; });
        }
        if (day === 9) row.spin = (row.spin ?? 0) + Math.min(.05, Math.max(0, now - (row.last ?? now)) / 1000)
          * Math.min(2.5, Math.log1p(unique) * .18);
        row.last = now;
      }
    },
    dispose() {
      root.removeFromParent();
      for (const resource of [sphere, cone, cylinder, torus, light, ...Object.values(materials)]) resource.dispose();
    },
  };
}
