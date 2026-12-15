import * as THREE from 'three';
import { bus } from '../../bus.js';
import { USDC, USDC_NATIVE_LOG } from '../../config.js';
import { getBazaarPairs } from '../../venue/bazaar/pairs.js';
import { parseLiquidity } from '../../venue/dock/filters.js';
import { eventKey, eventOrder } from '../../venue/hourly.js';
import { TOKENS } from '../../venue/venue-tokens.js';
import { cargoFestoon, createBoatMeshes, FLEET_LIMIT, sailAt } from './harbor-model.js';

const GAP = 30, SPEED = .012, EXIT_MS = 17_000, SEEN_LIMIT = 4096;

function pairColor(pair) {
  const tokens = [pair?.token0, pair?.token1];
  if (tokens.includes(USDC) || tokens.includes(USDC_NATIVE_LOG)) return 'blue';
  return tokens.some(token => TOKENS[token]?.symbol === 'EURC') ? 'gold' : 'white';
}

export function createXmasHarbor({ scene, world, net }) {
  const pairs = getBazaarPairs(net);
  const fleet = createBoatMeshes();
  const masts = world.info.ships.cargoMasts ?? [];
  const strings = cargoFestoon(masts);
  const group = new THREE.Group();
  group.name = 'xmas-harbor-parade';
  group.add(fleet.boats, fleet.lights, strings.lights, strings.cable);
  scene.add(group);

  const boats = [], departing = [], seen = new Set();
  let origin = 0, disposed = false;

  function compact(row, index, now) {
    sailAt((now - origin) * SPEED - row.offset, row.position, row.tangent);
    row.position.y = .23 * Math.sin(now / 750 + index * .84);
  }

  function enter(event, now) {
    if (boats.length + departing.length === FLEET_LIMIT) {
      if (departing.length) departing.shift();
      else boats.shift();
    }
    if (!boats.length) origin = now;
    const tail = boats.at(-1);
    const row = { event, offset: tail ? tail.offset + GAP : 0, position: new THREE.Vector3(),
      tangent: new THREE.Vector3(), color: pairColor(pairs.get(event.pool)) };
    compact(row, boats.length, now);
    boats.push(row);
  }

  function depart(event, now) {
    if (!boats.length) return;
    const match = boats.findIndex(row => row.event.pool === event.pool);
    const index = Math.max(0, match);
    const [row] = boats.splice(index, 1);
    compact(row, index, now);
    departing.push({ ...row, started: now, start: row.position.clone(), direction: row.tangent.clone() });
  }

  const unsubscribe = bus.on('season:map-sample', ({ id, sample, logs }) => {
    if (id !== 'dock' || !sample?.sampled || !logs?.length) return;
    const now = performance.now();
    const events = logs.map(log => parseLiquidity(log, { now: sample.at })).filter(Boolean).sort(eventOrder);
    for (const event of events) {
      const key = eventKey(event);
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size > SEEN_LIMIT) seen.delete(seen.keys().next().value);
      if (event.type === 'add') enter(event, now);
      else depart(event, now);
    }
  });

  const show = row => ({ ref: row.event.ref, color: row.color, position: row.position.toArray() });
  return {
    snapshot: () => ({ boats: boats.map(show), departing: departing.map(show), mastStrings: disposed ? 0 : masts.length }),
    update(now) {
      for (let i = departing.length - 1; i >= 0; i--) {
        const row = departing[i], elapsed = Math.max(0, now - row.started) / 1000;
        if (elapsed * 1000 >= EXIT_MS) {
          departing.splice(i, 1);
          continue;
        }
        // 保持入弯之前的位置与船首，逐渐转向远离港堤的开阔水面。
        const carry = 15 * (1 - Math.exp(-elapsed / 1.25));
        const offshore = 19 * (elapsed - 1.25 * (1 - Math.exp(-elapsed / 1.25)));
        row.position.copy(row.start).addScaledVector(row.direction, carry);
        row.position.z -= offshore;
        row.position.y = .29 * Math.sin(now / 830 + i);
        row.tangent.copy(row.direction).multiplyScalar(Math.exp(-elapsed / 1.25) * SPEED * 1000);
        row.tangent.z -= 19 * (1 - Math.exp(-elapsed / 1.25));
        row.tangent.normalize();
      }
      boats.forEach((row, i) => {
        // 离队留下间隙时，后船加速补位。移除和容量淘汰都不会跳位。
        row.offset = THREE.MathUtils.damp(row.offset, i * GAP, .85,
          Math.min(Math.max(0, now - (row.previous ?? now)) / 1000, .15));
        row.previous = now;
        row.color = pairColor(pairs.get(row.event.pool));
        compact(row, i, now);
      });
      strings.lights.material.uniforms.uTime.value = now / 1000;
      fleet.paint([...boats, ...departing], now);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      group.removeFromParent();
      fleet.dispose();
      strings.dispose();
      boats.length = departing.length = 0;
      seen.clear();
    },
  };
}
