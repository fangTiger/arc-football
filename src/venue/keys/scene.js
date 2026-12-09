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

const grade = { ...VENUE_GRADE, exposure: 1.08, bloom: [.47, .35, .87], vig: .83 };

export function createInterior({ markTransaction, net, runtime, showDetail, showTab }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#262b28');
  scene.add(new THREE.HemisphereLight('#e5e8dd', '#625a51', 2.15));
  const lamp = new THREE.DirectionalLight('#ffd7a8', 1.8);
  lamp.position.set(-3, 6, 6);
  const fill = new THREE.DirectionalLight('#c4c4b4', .55);
  fill.position.set(4, 3, 6);
  scene.add(lamp, fill);
  const camera = new THREE.PerspectiveCamera(47, innerWidth / innerHeight, .13, 50);
  const target = new THREE.Vector3(.28, 2.05, -.28);
  camera.position.set(.38, 3.93, 8.65);
  camera.lookAt(target);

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

  const benchSide = [-1.0, .01, -.62], sorting = [.8, .01, -.62];
  const ambient = createAmbient({ scene, seed: 81, baseline: 5, minimum: 2,
    recent: () => state?.recent ?? [],
    actors: [
      { scale: 1.14, loop: [
        work('operate', benchSide, -1.5), walk(benchSide, sorting), work('write', sorting, -1.55),
        walk(sorting, benchSide),
      ] },
      { loop: [
        walk([.25, .02, 2.72], [1.06, .02, 2.35]), work('wait', [1.06, .02, 2.35], 1.58),
        walk([1.06, .02, 2.35], [.25, .02, 2.72]),
      ] },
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
      if (!reduced) {
        camera.position.set(.38 + .07 * Math.sin(time * .53), 3.93 + .045 * Math.sin(time * .62), 8.65);
        camera.lookAt(target);
      }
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
