import * as THREE from 'three';
import { PORT } from '../../world/world.js';
import { christmasBulb, cranberry, evergreen, pine, snow, timber, warm, wreath } from './dress-geometry.js';

const unit = new THREE.Vector3();

export function localFrame(group) {
  group.updateWorldMatrix(true, false);
  return (x, y, z) => unit.set(x, y, z).applyMatrix4(group.matrixWorld).toArray();
}

export function stringLights(glow, at, span, sag, size, spacing, tint = christmasBulb) {
  const steps = Math.max(3, Math.ceil(span / spacing));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    glow(at(t, sag * 4 * t * (1 - t)), size, tint(i), i % 2 ? .42 + (i % 5) * .07 : 0);
  }
}

export function venueEntrance(place, decorate) {
  const { id, district, group, site } = place;
  const local = localFrame(group), yaw = group.rotation.y;
  if (id === 'bazaar') return; // 市集门头集中布置招牌与花环。
  const doorway = site?.entry[0];
  const width = id === 'stadium' ? 25 : Math.min(24, Math.max(9, site?.entryWidth ?? 11));
  const base = id === 'stadium' ? local(0, .7, 86)
    : doorway ? [doorway[0], .7, doorway[1]] : local(0, .7, place.frontage ?? 12);
  const [x, y, z] = base, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u, h, v = 0) => [x + c * u + s * v, y + h, z - s * u + c * v];
  const { solids, glow } = decorate(district, base);
  const height = id === 'stadium' ? 14 : id === 'newsstand' ? 5 : 6.8;
  const radius = Math.min(2.3, width * .14);
  // 场所门前的开敞步道不插入立柱。
  const top = height + radius;
  // 门楣松枝：一簇簇斜插的枝叶沿垂弧排开，灯串贴着它走
  const sprigs = Math.ceil(width / .62);
  for (let i = 0; i <= sprigs; i++) for (const lean of [-1, 1]) {
    const t = i / sprigs, drop = .85 * Math.sin(Math.PI * t), wobble = .5 + .5 * Math.sin(i * 12.9 + lean * 4.1);
    solids.piece('sprig', at((t - .5) * width + lean * .14, top - drop + lean * (.06 + .1 * wobble), lean * .08),
      [.44 + .14 * wobble, .12, .16], (i + lean) % 3 ? evergreen : pine, yaw, lean * (.35 + .4 * wobble) - Math.cos(Math.PI * t) * .15);
  }
  wreath(solids, glow, (u, h, v) => at(u, top - radius * .30 + h, .55 + v), radius, yaw);
  stringLights(glow, (t, sag) => at((t - .5) * width, top - .2 - sag, .3), width, .85, .15, 1.1);
}

export function stadiumDress(decorate) {
  const { solids, glow } = decorate('center', [0, 30, 0]);
  // 贴合原椭圆顶棚的坡度，内圈敞开。
  for (let i = 0; i < 112; i++) {
    const a = i * Math.PI / 56, sin = Math.sin(a), cos = Math.cos(a);
    const at = (r, y) => [cos * r * 1.45, y, sin * r];
    if (i % 4 !== 1) {
      solids.piece('box', at(83.6, 32.15), [9.7, .52, 4.1], snow,
        Math.atan2(-cos * 1.45, -sin), .03);
    }
    glow(at(86.6, 31.2 - .8 * Math.sin(4 * a) ** 2), .62, christmasBulb(i), i % 2 ? .35 : 0);
    glow(at(60.6, 27.3), .41, warm, 0);
    if (i % 2 === 0) glow(at(70.6, 14.8), .30, christmasBulb(i / 2), .45);
  }
}

export function bridgeDress(world, cables, decorate) {
  for (let i = 0; i < cables.length; i += 6) {
    const a = cables.slice(i, i + 3), b = cables.slice(i + 3, i + 6);
    const length = Math.hypot(...a.map((value, axis) => value - b[axis]));
    const { glow } = decorate('harbor', a);
    stringLights(glow, t => a.map((value, axis) => value + (b[axis] - value) * t + (axis === 1 ? .55 : 0)),
      length, 0, .39, 6.3);
  }
  const tower = world.bridgeTops[0];
  if (!tower) return;
  const [x, y, z] = tower.toArray();
  const height = y - 58;
  const { solids, glow } = decorate('harbor', [x, height, z]);
  wreath(solids, glow, (u, h, v) => [x + u, height + h, z + 1.6 + v], 3.3);
  stringLights(glow, (t, sag) => [x + (t - .5) * 28, height + 2 - sag, z + 1.8], 28, 2.2, .40, 1.8);
}

export function harborDress(world, ships, decorate) {
  const place = world.places.lighthouse;
  if (place) {
    const at = localFrame(place.group);
    const { glow } = decorate('harbor', at(0, 24, 0));
    for (let i = 0; i <= 174; i++) {
      const u = i / 174, a = u * Math.PI * 13;
      const r = 5.9 - 2.2 * u;
      glow(at(r * Math.cos(a), 4.2 + u * 40.8, r * Math.sin(a)), .28, christmasBulb(i), i % 2 ? .5 : 0);
    }
  }
  const { solids, glow } = decorate('harbor', [(PORT.x0 + PORT.x1) / 2, 4, PORT.z0]);
  for (let x = PORT.x0 + 12; x + 17 < PORT.x1; x += 17) {
    solids.piece('tube', [x, 2.25, PORT.z0 + 2], [.26, 3.5, .26], timber);
    stringLights(glow, (t, sag) => [x + t * 17, 4 - sag, PORT.z0 + 2], 17, 1.15, .29, 2.5);
  }
  for (const { kind, len, beam, x, z, rot, parent } of ships) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const at = parent ? (u, h, v) => [u, h, v] : (u, h, v) => [x + c * u + s * v, h, z - s * u + c * v];
    const { glow } = decorate('harbor', [x, 0, z], parent);
    const levels = { box: [13.6], cruise: [12.3, 36.0], ferry: [5.5, 10.2], junk: [4.2], anchor: [9.5] }[kind];
    for (const y of levels) for (const side of [-1, 1]) {
      const width = (kind === 'cruise' && y > 20 ? beam - 5 : beam) / 2;
      const extent = kind === 'cruise' && y > 20 ? .27 : .39;
      const ends = kind === 'junk' || kind === 'ferry' ? 4 : 9;
      for (let i = 0; i < ends; i++) {
        stringLights(glow, (t, sag) => at(len * extent * (2 * (i + t) / ends - 1), y - sag, side * (width + .45)),
          len * extent * 2 / ends, .76, kind === 'junk' ? .29 : .44, 2.8);
      }
    }
  }
}

export function giftSleigh(solids, glow, x, y, z, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const at = (u, h, v) => [x + u * c + v * s, y + h, z - u * s + v * c];
  solids.piece('box', at(0, 1.25, 0), [4.7, .45, 2.8], cranberry, angle);
  for (const side of [-1, 1]) {
    solids.piece('box', at(-.18, 1.87, side * 1.3), [4.0, 1.03, .19], cranberry, angle, -.14);
    solids.beam(at(-2.55, .46, side * 1.23), at(2.52, .46, side * 1.23), .18, '#c39154');
    solids.beam(at(2.52, .46, side * 1.23), at(3.05, .90, side * 1.23), .18, '#c39154');
    solids.beam(at(-1.4, .46, side * 1.23), at(-1.0, 1.28, side * 1.23), .16, '#c39154');
    solids.beam(at(1.3, .46, side * 1.23), at(1.0, 1.28, side * 1.23), .16, '#c39154');
    for (let i = 0; i < 10; i++) glow(at(-2 + i * .44, 1.74, side * 1.44), .13, warm, 0);
  }
  for (let i = 0; i < 8; i++) {
    const gx = -1.62 + i % 4 * .94, gz = -.69 + Math.floor(i / 4) * 1.24;
    const h = .70 + (i * 7 % 5) * .22;
    solids.piece('box', at(gx, 1.49 + h / 2, gz), [.79, h, .91], [evergreen, '#c77056', '#b0804a', cranberry][i % 4], angle);
    solids.piece('box', at(gx, 1.51 + h / 2, gz), [.12, h, .93], '#dfb477', angle);
    solids.piece('box', at(gx, 1.53 + h, gz), [.82, .06, .13], '#dfb477', angle);
  }
}
