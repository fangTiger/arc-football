import { pickTarget } from '../interact.js';
import { createHudCollapse } from '../hud/collapse.js';
import { createAmbient, walk, work } from '../ambient.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { t } from '../../world/i18n-city.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { disposeMarket, hash, sparkField } from '../market-scene.js';
import { node, renderNode } from '../hud/nodes.js';
import { link } from '../market-hud.js';
import { bench, bin, buildShop } from './shop.js';
import { buildKeyWall, keyLanding, movingKey, sandRatio } from './key-wall.js';
import { describeApproval, spenderName } from './hud.js';
import { keyPhase, keyTiming } from './presentation.js';
import { shopLamps } from './wings.js';

const grade = { ...VENUE_GRADE, exposure: 1.08, bloom: [.35, .36, .91], vig: .58 };

export function createInterior({ markTransaction, net, runtime, showDetail, showTab }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#262b28');
  scene.add(new THREE.HemisphereLight('#e1e8dc', '#6d5844', 1.73));
  const lamp = new THREE.DirectionalLight('#ffd7a8', 1.45);
  lamp.position.set(-3, 6, 6);
  const fill = new THREE.DirectionalLight('#c4c4b4', .55);
  fill.position.set(4, 3, 6);
  scene.add(lamp, fill);
  for (const [x, y, z] of shopLamps) {
    const pool = new THREE.PointLight('#ffd09b', 27, 9, 2);
    pool.position.set(x, y - .34, z);
    scene.add(pool);
  }
  const camera = new THREE.PerspectiveCamera(49, innerWidth / innerHeight, .13, 55);
  const cameraBase = new THREE.Vector3(1.65, 5.68, 15.7);
  const target = new THREE.Vector3(.7, 3.45, .65);
  const frameShop = time => {
    camera.position.copy(cameraBase);
    camera.position.x += .064 * Math.sin(time * .53);
    camera.position.y += .041 * Math.sin(time * .62);
    camera.lookAt(target);
  };
  frameShop(0);

  const shop = buildShop(scene);
  const wall = buildKeyWall(scene);
  const sparks = sparkField(scene, 192);
  const motion = new THREE.Group();
  const materialKey = movingKey(motion);
  motion.visible = false;
  scene.add(motion);
  const safety = document.createElement('aside');
  safety.className = 'market-warning';
  safety.hidden = true;
  const safetyToggle = createHudCollapse('scoreboard', document, 'keys-safety');
  safetyToggle.attach(safety);
  const safetyTitle = document.createElement('strong');
  safetyTitle.className = 'venue-hud-heading';
  const safetyCopy = document.createElement('div');
  safety.append(safetyTitle, safetyCopy);
  const queue = [];
  let state, showing, startedAt = -Infinity, played = 0, attached = false, wallSecond = -1;
  let angle = 0, sparksAt = -1, timing, phase = 'idle';
  const { lerp } = THREE.MathUtils;
  const grindEnd = new THREE.Vector3(bench[0] + .79, 2.07, bench[2] + .30);
  const landing = keyLanding();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const benchSide = [bench[0] + .29, .01, bench[2] - 1.31], sorting = [bench[0] + 1.68, .01, bench[2] - 1.31];
  const ambient = createAmbient({ scene, seed: 81, baseline: 5, minimum: 5,
    recent: () => state?.recent ?? [],
    actors: [
      { scale: 1.14, loop: [
        work('operate', benchSide, -1.5), walk(benchSide, sorting), work('write', sorting, -1.55),
        walk(sorting, benchSide),
      ] },
      { loop: [work('wait', [.86, .02, 2.52], 1.61), walk([.86, .02, 2.52], [-.56, .02, 3.10]),
        work('wait', [-.56, .02, 3.10], 1.51), walk([-.56, .02, 3.10], [.86, .02, 2.52])] },
      { loop: [work('wait', [3.18, .02, 3.6], 1.61), walk([3.18, .02, 3.6], [2.0, .02, 3.45]),
        work('wait', [2.0, .02, 3.45], 1.55), walk([2.0, .02, 3.45], [3.18, .02, 3.6])] },
      { loop: [work('inspect', [7.71, .02, 1.03], 1.58), walk([7.71, .02, 1.03], [9.21, .02, 1.03]),
        work('read', [9.21, .02, 1.03], 1.70), walk([9.21, .02, 1.03], [7.71, .02, 1.03])] },
      { loop: [walk([-8.72, .02, 5.61], [-6.7, .02, 3.25], [-4.40, .02, 1.51]),
        work('wait', [-4.40, .02, 1.51], 2.61), walk([-4.40, .02, 1.51], [-6.7, .02, 3.25], [-8.72, .02, 5.61])] },
    ],
  });

  function paintPlates() {
    shop.plates.forEach((plate, i) => {
      const entry = state?.topSpenders[i];
      plate.paint(entry ? spenderName(entry) + ' · ' + entry.count : '—');
    });
  }

  function labels() {
    shop.machine.paint(t('keysMachine'));
    shop.recycle.paint(t('keysBin'));
    shop.header.paint(t('keysWall'));
    paintPlates();
    safetyToggle.refresh();
    safetyTitle.textContent = t('keysMaster');
    safetyCopy.replaceChildren(...[node('p', t('keysSafety')), link(t('keysExplorer'), new URL('/', net.tx).href)]
      .map(item => renderNode(document, item)));
  }

  function play(row, ms) {
    showing = row;
    startedAt = ms;
    timing = keyTiming(row, queue.length);
    sparksAt = ms - 60;
    played++;
    if (row.type !== 'recycle') ambient.assist(benchSide, -1.5, timing.grind / 1000, [0]);
    materialKey.style(row);
    motion.visible = true;
    bus.emit('market:sound', { place: 'keys', kind: row.type === 'recycle' ? 'chime' : 'grind' });
  }

  function animate(dt, ms) {
    if (showing && ms - startedAt >= timing.total) {
      if (showing.type !== 'recycle') {
        wallSecond = -1;
        bus.emit('market:sound', { place: 'keys', kind: 'chime' });
      }
      showing = null;
      motion.visible = false;
    }
    if (!showing && queue.length) play(queue.shift(), ms);
    const elapsed = ms - startedAt;
    phase = keyPhase(showing, timing, elapsed);
    angle -= dt * (phase === 'grind' ? 24 : 4.5);
    shop.wheel.rotation.z = angle;
    if (!showing) return;

    materialKey.update(showing, Date.now());
    if (phase === 'recycle') {
      const u = elapsed / timing.total;
      motion.position.set(THREE.MathUtils.lerp(bench[0] + .62, bin[0], u),
        THREE.MathUtils.lerp(2.44, bin[1] + .20, u) + Math.sin(u * Math.PI) * .46,
        THREE.MathUtils.lerp(bench[2] + .27, bin[2] + .38, u));
      motion.rotation.set(u * 2.4, u * 2.2, -u * 2.8);
      if (u > .87) motion.scale.setScalar(Math.max(.1, (1 - u) / .13));
      else motion.scale.setScalar(1.02);
      return;
    }
    if (phase === 'fly') {
      const u = (elapsed - timing.grind) / timing.fly;
      const progress = 1 - (1 - u) ** 2;
      motion.position.lerpVectors(grindEnd, landing.position, progress);
      motion.position.y += Math.sin(progress * Math.PI) * .65;
      motion.rotation.set(lerp(-.28, landing.rotation.x, progress), lerp(-.1, landing.rotation.y, progress),
        lerp(0, landing.rotation.z, progress));
      motion.scale.setScalar(lerp(1.08, landing.size, progress));
      return;
    }
    const u = elapsed / timing.grind;
    motion.position.copy(grindEnd);
    motion.position.x -= .26 * Math.sin(u * Math.PI);
    motion.rotation.set(-.28, -.1, -.16 * Math.sin(u * Math.PI * 4));
    motion.scale.setScalar(1.08);
    if (ms - sparksAt > 56 && u < .74) {
      const seed = hash(showing.ref.tx) + Math.floor(ms / 56);
      for (let k = 0; k < 7; k++) {
        const jitter = ((seed * (k + 1)) % 83) / 83;
        sparks.emit([bench[0] + .53, 2.10, bench[2] + .31],
          [1.9 * jitter + .22, 1.8 + 1.3 * (k % 3) / 3, .52 + k * .10],
          showing.type === 'master' ? '#ff4936' : '#ffb04f', ms / 1000);
      }
      sparksAt = ms;
    }
  }

  return {
    scene, camera, ambient, grade,
    apply(actions, next, { active }) {
      const changed = state?.topSpenders.map(spenderName).join() !== next.topSpenders.map(spenderName).join()
        || state?.topSpenders.map(row => row.count).join() !== next.topSpenders.map(row => row.count).join();
      state = next;
      safety.hidden = !attached || !state.safetyTip;
      if (changed) paintPlates();
      if (active) queue.push(...actions.filter(row => row.animate !== false));
      if (actions.length) wallSecond = -1;
    },
    update(dt, ms) {
      const time = ms / 1000, now = Date.now();
      animate(dt, ms);
      if (state && Math.floor(now / 1000) !== wallSecond) {
        wall.paint(state.wall, now, showing, queue);
        wallSecond = Math.floor(now / 1000);
      }
      if (showing) markTransaction(showing, motion.position, 75);
      sparks.update(ms);
      if (!reduced) frameShop(time);
    },
    localize: labels,
    resume() {
      document.querySelector('[data-venue=keys]').append(safety);
      attached = true;
      safety.hidden = !state?.safetyTip;
    },
    interaction: {
      targets: () => [...wall.targets.filter(part => part.count),
        ...shop.plates.filter((_, index) => state?.topSpenders[index]).map(plate => plate.face)],
      resolve: hit => pickTarget(hit, hit.instanceId != null ? wall.action(hit) :
        state?.topSpenders[shop.plates.findIndex(plate => plate.face === hit.object)]),
      onSelect({ instanceId, value }) {
        if (instanceId != null) return showDetail(describeApproval(value));
        runtime.spender = value.address;
        return showTab(1);
      },
    },
    suspend() {
      ambient.finishAssistance();
      attached = false;
      safety.remove();
      queue.length = 0;
      showing = null;
      phase = 'idle';
      motion.visible = false;
      if (state) wall.paint(state.wall, Date.now(), showing, queue);
    },
    stats() {
      const permit = state?.wall.findLast(key => key.permit2);
      return { wall: state?.wall.length ?? 0, ...wall.stats(), safety: Boolean(state?.safetyTip), played, queued: queue.length,
        recent: state?.recent.map(({ type, teeth, permit2, hourglassEmpty, hint }) => ({ type, teeth, permit2, hourglassEmpty, hint })) ?? [],
        phase, animation: showing?.type ?? null, sparks: sparks.total, sand: permit ? sandRatio(permit, Date.now()) : null };
    },
    dispose() { safetyToggle.detach(); disposeMarket(scene); },
  };
}
