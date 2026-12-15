import * as THREE from 'three';
import { districtOf, PARK } from '../../world/world.js';
import { disposeMarket } from '../../venue/market-scene.js';
import { dressLights, dressSolids, christmasBulb, cranberry, evergreen, litPine, snow, timber, warm, wreath } from './dress-geometry.js';
import { bridgeDress, giftSleigh, harborDress, stadiumDress, stringLights, venueEntrance } from './city-dress-landmarks.js';

const eaveSnow = ['#657989', '#8395a5', '#a5b9ca'];
const districts = ['center', 'finance', 'harbor', 'market', 'civic'];

function roofDress(lots, solids, decorate) {
  let count = 0;
  for (const [i, lot] of lots.entries()) {
    const { x, z, w, d, h, rot = 0 } = lot;
    if (w < 7 || d < 7 || h < 5 || lot.taper || lot.twist || Math.hypot(x, (z - 200) * .82) > 2250) continue;
    if (i % (h > 54 ? 4 : 2) !== 0) continue;
    const y = (lot.y ?? 0) + h, cos = Math.cos(rot), sin = Math.sin(rot);
    const at = (u, v, z) => [x + u * cos + z * sin, y + v, lot.z - u * sin + z * cos];
    const { details, glow } = decorate(lot.district ?? districtOf(x, z), [x, y, z]);
    const drift = eaveSnow[i % eaveSnow.length];
    for (const side of [-1, 1]) {
      const edge = side * (d / 2 + .26);
      solids.piece('box', at(0, .14, edge), [w + .6, .27, .77 + (i % 5) * .09], drift, rot);
      solids.piece('box', at(-w * .16, .23, edge + side * .07), [w * .29, .20, 1.15], drift, rot);
      stringLights(glow, (t, sag) => at(w * (t - .5), -.29 - sag, edge + side * .38),
        w, .38, h > 30 ? .30 : .24, 3.25);
      if (i % 6 === 0) {
        const entrance = side * w * .17;
        const radius = Math.min(.68, w * .036);
        wreath(details, glow, (u, v, depth) => at(entrance + u * side, -h + 4 + v, edge + side * depth),
          radius, rot + (side < 0 ? Math.PI : 0), false);
      }
    }
    for (const side of [-1, 1]) {
      solids.piece('box', at(side * (w / 2 + .21), .13, 0), [.77, .28, d], drift, rot);
      stringLights(glow, (t, sag) => at(side * (w / 2 + .65), -.29 - sag, d * (t - .5)), d, .38, .26, 3.7);
    }
    count++;
  }
  return count;
}

function lampShoulder(road, x, z) {
  let best = Infinity, nx = 0, nz = 0;
  for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i], dx = bx - ax, dz = bz - az;
    const squared = dx * dx + dz * dz;
    if (!squared) continue;
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / squared, 0, 1);
    const distance = (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
    if (distance >= best) continue;
    best = distance;
    const side = Math.sign((z - az) * dx - (x - ax) * dz) || 1;
    const length = Math.sqrt(squared);
    nx = -dz / length * side;
    nz = dx / length * side;
  }
  return [nx, nz];
}

function lampDress({ lamps, lampRanges }, world, decorate) {
  const corners = [];
  const occupied = new Set();
  let poles = 0;
  for (const { road, start, end } of lampRanges) {
    if (road.zone === 'sub' || road.name === 'bridge' || road.name === 'belt') continue;
    for (let i = start; i < end; i += 21) {
      const [lightX, y, lightZ] = lamps.slice(i, i + 3);
      if (Math.hypot(lightX, lightZ - 160) > 1670 || y > 15) continue;
      const key = Math.round(lightX / 29) + ':' + Math.round(lightZ / 29);
      if (occupied.has(key)) continue;
      const [nx, nz] = lampShoulder(road, lightX, lightZ);
      const x = lightX + nx * 2.75, z = lightZ + nz * 2.75;
      if (!world.seasonSite(x, z, .4)) continue;
      occupied.add(key);
      const district = districtOf(x, z);
      const { details: solids, glow } = decorate(district, [x, y, z]);
      const angle = Math.atan2(nx, nz);
      const at = (u, h, v) => [x + u * nz + v * nx, h, z - u * nx + v * nz];
      const ground = y - 8.42;
      solids.piece('box', [x, ground + .26, z], [.66, .52, .66], '#51483f', angle);
      solids.beam([x, ground, z], [x, y, z], .26, '#55504a', 'tube');
      solids.beam([x, y, z], [lightX, y, lightZ], .20, '#55504a');
      solids.piece('box', [lightX, y, lightZ], [.6, .34, .48], '#715d4d', angle);
      glow([lightX, y - .24, lightZ], .27, warm, 0);
      for (let stripe = 0; stripe < 7; stripe++) {
        solids.piece('box', at(0, ground + 1 + stripe * .47, 0), [.48, .50, .48], stripe % 2 ? cranberry : '#ead5c1', angle, .22);
      }
      wreath(solids, glow, (u, h, v) => at(u, y - 2.4 + h, .36 + v), .61, angle, false);
      if (poles % 3 === 0) corners.push({ x, z, angle, district });
      poles++;
    }
  }
  return { poles, corners };
}

function parkDress(scene, decorate) {
  const restore = [];
  let snowTrees = 0, parkPines = 0;
  for (const object of scene.children) {
    const grove = object.userData.seasonGrove;
    if (!grove) continue;
    const { dressed, trees, park, replace } = grove;
    dressed.value = 1;
    snowTrees += trees.length;
    restore.push(() => { dressed.value = 0; });
    if (!park) continue;
    const indices = [];
    for (const [index, [x, y, z, size]] of trees.entries()) {
      // 公园圆冠树在节日季全部换成积雪松树：每四棵挂一棵灯，其余只有雪顶，避免圆球多面体露在近景里
      const lit = index % 4 === 1 && Math.hypot(x - PARK.cx, z - PARK.cz) >= 31;
      const { solids, glow } = decorate(districtOf(x, z), [x, y, z]);
      litPine(solids, lit ? glow : null, x, y, z, size * (lit ? 3.15 : 2.7));
      if (lit) parkPines++;
      indices.push(index);
    }
    restore.push(replace(indices));
  }
  return { snowTrees, parkPines, restore };
}

function sidewalkProps(corners, world, decorate) {
  const used = [];
  const counts = { streetPines: 0, sleighs: 0, snowmen: 0, arches: 0 };
  for (const { x, z, angle, district } of corners) {
    const ratio = used.length % 9;
    const radius = ratio < 2 ? 8 : ratio === 2 ? 5 : 3.8;
    if (used.some(([u, v]) => Math.hypot(u - x, v - z) < 59)) continue;
    const nx = Math.sin(angle), nz = Math.cos(angle);
    const pos = [15, -15, 23, -23].map(offset => [x + nx * offset, z + nz * offset]).find(([px, pz]) =>
      world.seasonSite(px, pz, radius) && Math.hypot(px - PARK.cx, pz - PARK.cz) > 125);
    if (!pos) continue;
    const [px, pz] = pos;
    const { solids, glow } = decorate(district, [px, 0, pz]);
    const at = (x, y, z = 0) => [px + x * nz + z * nx, y + .62, pz - x * nx + z * nz];
    if (ratio === 0) {
      for (const side of [-1, 1]) {
        solids.beam(at(side * 4.15, 0), at(side * 4.15, 5.4), .53, timber);
        solids.piece('box', at(side * 4.15, .42), [1.15, .84, 1.11], '#a9947d', angle);
      }
      const arc = t => at(-4.15 * Math.cos(t * Math.PI), 5.4 + 2.25 * Math.sin(t * Math.PI));
      for (let i = 0; i < 22; i++) {
        solids.beam(arc(i / 22), arc((i + 1) / 22), .58, i % 3 ? evergreen : '#3e624b');
        glow(arc((i + .5) / 22).map((value, axis) => value + (axis === 1 ? .34 : 0)), .23, christmasBulb(i), 0);
      }
      counts.arches++;
    } else if (ratio === 1) {
      giftSleigh(solids, glow, px, .58, pz, angle);
      counts.sleighs++;
    } else if (ratio === 2) {
      for (const [h, r] of [[1.15, 1.28], [2.68, .95], [3.96, .74]]) {
        solids.piece('round', at(0, h), [r, r, r], snow);
      }
      solids.piece('tube', at(0, 3.52), [.77, .25, .77], cranberry);
      solids.piece('tube', at(0, 4.51), [.81, .16, .81], '#263241');
      solids.piece('tube', at(0, 4.84), [.51, .65, .51], '#263241');
      solids.piece('cone', at(0, 3.88, .83), [.16, .58, .16], '#df8951', angle, -Math.PI / 2);
      for (const side of [-1, 1]) solids.piece('round', at(side * .26, 4.11, .64), [.08, .08, .08], '#263241');
      solids.beam(at(1, 0), at(1, 3.5), .23, timber);
      solids.piece('box', at(1, 3.44), [1.44, .40, .19], '#b58958', angle, .21);
      counts.snowmen++;
    } else {
      litPine(solids, glow, px, .58, pz, 6 + ratio * .37);
      counts.streetPines++;
    }
    used.push([px, pz]);
    if (used.length === 81) break;
  }
  return counts;
}

export function mountCityDress({ scene, camera, world }) {
  const root = new THREE.Group();
  root.name = 'xmas-city-dress';
  scene.add(root);
  const heat = Object.fromEntries(districts.map(id => [id, { value: new THREE.Vector2() }]));
  const groups = new Map();
  function decorate(district, [x, y, z], parent) {
    const key = parent ?? [district, Math.floor(x / 670), Math.floor(z / 670)].join(':');
    if (!groups.has(key)) {
      const rows = [], solids = dressSolids(), details = dressSolids();
      const focus = parent ? parent.position : new THREE.Vector3(
        (Math.floor(x / 670) + .5) * 670, 0, (Math.floor(z / 670) + .5) * 670);
      groups.set(key, { rows, solids, details, parent, reading: heat[district], center: focus,
        glow(point, size, color, threshold) { rows.push({ point, size, color, threshold }); } });
    }
    return groups.get(key);
  }
  const streets = world.seasonStreets();
  const roofs = dressSolids();
  const buildings = roofDress([...streets.lots, ...(streets.extraLots ?? [])], roofs, decorate);
  roofs.mount(root);
  const venues = Object.values(world.places);
  for (const venue of venues) venueEntrance(venue, decorate);
  stadiumDress(decorate);
  bridgeDress(world, streets.cables ?? [], decorate);
  harborDress(world, streets.ships ?? [], decorate);
  const { poles, corners } = lampDress(streets, world, decorate);
  const extras = sidewalkProps(corners, world, decorate);
  const { snowTrees, parkPines, restore } = parkDress(scene, decorate);
  const mounted = [], lod = [];
  let bulbs = 0;
  for (const { parent, rows, solids, details, reading, center } of groups.values()) {
    const group = new THREE.Group();
    (parent ?? root).add(group);
    solids.mount(group);
    const detail = new THREE.Group();
    details.mount(detail);
    group.add(detail);
    const { near, far } = dressLights(rows, reading);
    group.add(near, far);
    mounted.push(group);
    lod.push({ near, far, detail, center });
    bulbs += rows.length;
  }
  function readings(ratios) {
    for (const [id, reading] of Object.entries(heat)) {
      const ratio = Number.isFinite(ratios[id]) ? Math.max(0, ratios[id]) : 1;
      reading.value.set(.90 + Math.min(1.25, ratio * .44), .37 + Math.min(.62, ratio * .26));
    }
  }
  function update(view) {
    for (const { near, far, detail, center } of lod) {
      const distance = view.position.distanceToSquared(center);
      near.visible = distance < (near.visible ? 840 : 690) ** 2;
      far.visible = !near.visible;
      detail.visible = distance < 560 ** 2;
    }
  }
  readings({});
  update(camera);
  const snapshot = () => ({
    buildings, venues: venues.length + Number(world.bridgeTops.length > 0), poles, snowTrees, parkPines, ...extras,
    bulbs, ships: streets.ships?.length ?? 0,
    heat: Object.fromEntries(Object.entries(heat).map(([id, { value }]) => [id, { brightness: value.x, density: value.y }])),
    lod: { mesh: lod.filter(({ near }) => near.visible).length, points: lod.filter(({ far }) => far.visible).length },
  });
  const debug = typeof window === 'undefined' ? null : (window.__debug ??= {});
  if (debug) debug.xmasDress = snapshot;
  return {
    snapshot, readings, update,
    async warm(renderer, view) {
      // 近远两档同时编译。把着色器预热与几何首次上传都放在进场之前。
      const type = renderer.getRenderTarget()?.texture.type;
      await renderer.compileAsync(root, view, scene);
      if (!root.parent) return;
      const previous = renderer.getRenderTarget(), counts = { ...renderer.info.render };
      const target = new THREE.WebGLRenderTarget(1, 1, { type });
      const restoreVisibility = [];
      try {
        renderer.setRenderTarget(target);
        for (const batch of [root, ...mounted.filter(group => group.parent !== root)]) {
          batch.fog = scene.fog;
          batch.traverse(object => {
            const { visible, frustumCulled, geometry } = object;
            const range = geometry && { ...geometry.drawRange };
            restoreVisibility.push(() => {
              object.visible = visible;
              object.frustumCulled = frustumCulled;
              if (range) geometry.setDrawRange(range.start, range.count);
            });
            object.visible = true;
            object.frustumCulled = false;
            // 缩减图元数，同时保留完整实例数供 Three.js 计算包围球。
            if (geometry) geometry.setDrawRange(0, object.isPoints ? 1 : 3);
          });
          renderer.render(batch, view);
          delete batch.fog;
        }
      } finally {
        for (const restore of restoreVisibility) restore();
        renderer.setRenderTarget(previous);
        target.dispose();
        Object.assign(renderer.info.render, counts);
      }
    },
    dispose() {
      for (const undo of restore) undo();
      for (const group of mounted) {
        group.removeFromParent();
        disposeMarket(group);
      }
      root.removeFromParent();
      disposeMarket(root);
      if (debug?.xmasDress === snapshot) delete debug.xmasDress;
    },
  };
}
