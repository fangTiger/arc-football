import { BoxGeometry, MeshBasicMaterial, SphereGeometry } from 'three';
import { batch, hash, instance } from '../../venue/market-scene.js';

const coats = ['#557081', '#764b4e', '#2f5650', '#7d6c59', '#424968', '#5e6376'];
const scarves = ['#ad8954', '#b47871', '#9bada8', '#af965f', '#88645b'];
const skin = ['#a87654', '#d7ad86', '#b58462', '#edc5a1', '#8e6149'];

export function parkFigures(group, capacity) {
  const paint = new MeshBasicMaterial();
  const cubes = batch(group, new BoxGeometry(), paint, capacity * 10);
  const spheres = batch(group, new SphereGeometry(.5, 8, 6), paint, capacity * 2);

  function add({ x, y, z, yaw, step = 0, pushing = false, skating = true }, identity) {
    const code = hash(identity);
    const jacket = coats[code % coats.length], scarf = scarves[code % scarves.length];
    const skinTone = skin[Math.floor(code / coats.length) % skin.length], wool = '#1e282e';
    const lean = skating && !pushing ? step * .18 : 0;
    const sine = Math.sin(yaw), cosine = Math.cos(yaw);
    const cast = (geometry, across, height, forward, w, h, d, color, tilt = 0) =>
      instance(geometry, geometry.count, x + cosine * across + sine * forward, y + height,
        z - sine * across + cosine * forward, w, h, d, color, yaw, tilt);
    cast(cubes, lean, 1.1, pushing ? .12 : 0, .48, .65, .32, jacket, -lean * .7);
    cast(cubes, lean, 1.41, .035, .35, .14, .37, scarf, -lean);
    cast(spheres, lean, 1.64, pushing ? .18 : 0, .29, .35, .29, skinTone);
    cast(spheres, lean, 1.75, pushing ? .16 : -.015, .34, .25, .31, wool);

    for (const side of [-1, 1]) {
      const gliding = side * step;
      const foot = side * (.13 + (skating ? (1 + gliding) * .065 : 0));
      cast(cubes, foot, .43, .14 * gliding, .15, .69, .17, '#242e3a', gliding * .24);
      cast(cubes, foot, .095, .19 * gliding + .045, .17, .14, .34, '#17232e');
      if (skating) cast(cubes, foot, .023, .19 * gliding + .045, .05, .036, .38, '#c5d9e3');
      cast(cubes, side * (pushing ? .19 : .30) + lean, pushing ? .99 : 1.14, pushing ? .41 : -.1 * gliding,
        .13, pushing ? .19 : .44, pushing ? .43 : .13, jacket, side * .32);
    }
  }

  return { add, clear() { cubes.count = spheres.count = 0; } };
}
