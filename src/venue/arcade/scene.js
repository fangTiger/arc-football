import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../world/i18n-city.js';
import { createAmbient, walk, work } from '../ambient.js';
import { disposeMarket, pickMesh } from '../market-scene.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { buildHall } from './hall.js';
import { createScreen } from './screens.js';

const grade = { ...VENUE_GRADE, exposure: 1.18, contrast: 1.06, bloom: [.46, .55, .80], vig: .72 };
const colors = ['#fb986f', '#efc67f', '#7bece7', '#caa1ff', '#a4e8cc', '#fb9acb'];
const rate = 15;

function crowd(scene, points, width) {
  const entryX = width / 2 - .28, entryZ = 1.97;
  const entry = [entryX, 0, entryZ], nearDoor = [entryX - 1.9, 0, entryZ];
  const center = [1.9, 0, 1.97], browse = [1.5, 0, -.30];
  const actors = [
    ...[2, 3, 5].map((index, i) => ({
      appearance: { clothing: ['#987851', '#795479', '#55737e'][i], hairStyle: i },
      scale: [1.02, .96, .99][i],
      loop: [work('operate', [points[index].x + (i === 0 ? -.45 : .16), 0, -2.37], Math.PI / 2)],
    })),
    { appearance: { clothing: '#8b504e', hairStyle: 1, capBrim: true },
      loop: [work('wait', [-.63, 0, .75], 1.43)] },
    { appearance: { clothing: '#567d64', hairStyle: 2 }, scale: .94,
      loop: [work('wait', [4.55, 0, -.23], 1.62)] },
    { appearance: { clothing: '#596496', hairStyle: 0 }, pace: 1.12,
      loop: [work('wait', entry, Math.PI, [6, 11]), walk(entry, nearDoor, center, browse),
        work('wait', browse, Math.PI / 2, [1.4, 3]), walk(browse, center, nearDoor, entry)] },
  ];
  return createAmbient({ scene, actors, minimum: actors.length, seed: 910 });
}

export function createInterior({ engine, showDetail }, entries) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#21172f');
  scene.add(new THREE.HemisphereLight('#e0d9ff', '#95647b', 1.75));
  const key = new THREE.DirectionalLight('#ffdbd1', 1.2);
  key.position.set(-2, 4.5, 5);
  scene.add(key);

  const total = Math.max(6, entries.length);
  const width = Math.max(17.65, total * 2.13 + 4.85);
  const screens = Array.from({ length: total }, (_, i) => createScreen(entries[i], i, colors[i % colors.length]));
  const { points, targets } = buildHall(scene, width, screens);
  const picked = new Map(entries.map((entry, i) => [entry.id, points[i]]));
  const ambient = crowd(scene, points, width);
  let language = lang();
  let stopPicking, suspended = true, elapsed = 0, frame = 0, focused = null, framed = null;
  const camera = new THREE.PerspectiveCamera(43, 1, .08, 38);
  const home = new THREE.Vector3(.4, 3.84, 10 + (total - 6) * 1.35);
  const homeLook = new THREE.Vector3(.18, 1.96, -3.2);
  const goal = home.clone(), aim = homeLook.clone(), look = homeLook.clone();
  camera.position.copy(home);
  camera.lookAt(look);
  const rayPoint = new THREE.Vector3();

  function resize() {
    const aspect = innerWidth / innerHeight;
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  function paint() {
    for (const screen of screens) screen.paint(frame / rate, language);
  }

  function focus(id) {
    focused = id;
    framed = false;
    if (!id) {
      goal.copy(home);
      aim.copy(homeLook);
      return;
    }
    const { x, z } = picked.get(id);
    goal.set(x + .55, 2.65, z + 3.13);
    aim.set(x + .43, 1.92, z + .39);
    bus.emit('arcade:coin');
  }

  resize();
  paint();
  return {
    scene, camera, grade, ambient, focus,
    localize() {
      if (language === lang()) return;
      language = lang();
      paint();
    },
    update(dt) {
      if (suspended || document.hidden) return;
      resize();
      elapsed += Math.min(.1, dt);
      const next = Math.floor(elapsed * rate);
      if (frame !== next) {
        frame = next;
        paint();
      }
      if (framed !== focused) {
        const ease = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(goal, ease);
        look.lerp(aim, ease);
        camera.lookAt(look);
        if (camera.position.distanceToSquared(goal) < .0004) {
          camera.position.copy(goal);
          look.copy(aim);
          camera.lookAt(look);
          framed = focused;
        }
      }
    },
    resume() {
      suspended = false;
      if (engine.webgl) stopPicking = pickMesh(engine.renderer.domElement, camera, () => targets, ({ object }) => {
        if (engine.transitioning) return;
        const entry = entries[object.userData.cabinet];
        if (entry) showDetail({ entry });
      });
    },
    suspend() {
      suspended = true;
      stopPicking?.();
      stopPicking = undefined;
    },
    dispose() { disposeMarket(scene); },
    stats: () => ({ cabinets: { total, playable: entries.length, comingSoon: total - entries.length },
      focused, framed, screenFrame: frame }),
    screenPoint(id) {
      const point = picked.get(id);
      if (!point) return null;
      const bounds = engine.renderer.domElement.getBoundingClientRect();
      rayPoint.copy(point.screen.position).project(camera);
      return [bounds.left + (1 + rayPoint.x) * bounds.width / 2, bounds.top + (1 - rayPoint.y) * bounds.height / 2];
    },
  };
}
