import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../world/i18n-city.js';
import { createAmbient, walk, work } from '../ambient.js';
import { disposeMarket, pickMesh } from '../market-scene.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { createDirectPlay } from './direct-play.js';
import { buildHall } from './hall.js';
import { createScreen } from './screens.js';

const grade = { ...VENUE_GRADE, exposure: 1.18, contrast: 1.06, bloom: [.46, .55, .80], vig: .72 };
const colors = ['#fb986f', '#efc67f', '#7bece7', '#caa1ff', '#a4e8cc', '#fb9acb'];
const rate = 15;

function crowd(scene, games, fortune, width, occlusion) {
  const entryX = width / 2 - .28, entryZ = 1.97;
  const entry = [entryX, 0, entryZ], nearDoor = [entryX - 1.9, 0, entryZ];
  const center = [3.9, 0, 3.2], browse = [2.04, 0, 2.88];
  const actors = [
    ...[...games, ...fortune].map(({ x, z }, i) => ({
      appearance: { clothing: i ? '#795479' : '#987851', hairStyle: i % 3 },
      scale: i ? .96 : 1.02,
      loop: [work('operate', [x + (i ? -.96 : 1.25), 0, z + 1.82],
        Math.atan2(1.82, i ? .96 : -1.25))],
    })),
    { appearance: { clothing: '#8b504e', hairStyle: 1, capBrim: true },
      loop: [work('wait', [-1.91, 0, 2.24], 2.12)] },
    { appearance: { clothing: '#567d64', hairStyle: 2 }, scale: .94,
      loop: [work('wait', [7.38, 0, .66], 1.62)] },
    { appearance: { clothing: '#55737e', hairStyle: 0 }, scale: .91,
      loop: [work('wait', [-6.22, 0, 1.52], 1.54)] },
    { appearance: { clothing: '#596496', hairStyle: 0 }, pace: 1.12,
      loop: [work('wait', entry, Math.PI, [6, 11]), walk(entry, nearDoor, center, browse),
        work('wait', browse, Math.PI / 2, [1.4, 3]), walk(browse, center, nearDoor, entry)] },
  ];
  return createAmbient({ scene, actors, minimum: actors.length, seed: 910, occlusion });
}

export function createInterior({ engine, showDetail, refreshHud }, entries, launch) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#21172f');
  scene.add(new THREE.HemisphereLight('#e0d9ff', '#95647b', 1.75));
  const key = new THREE.DirectionalLight('#ffdbd1', 1.2);
  key.position.set(-2, 4.5, 5);
  scene.add(key);

  const games = entries.filter(entry => entry.group === 'game');
  const fortuneEntries = entries.filter(entry => entry.group === 'fortune');
  const total = Math.max(6, games.length + 1);
  const width = total * 2.13 + 8.2;
  const cabinets = Array.from({ length: total }, (_, i) => createScreen(games[i], colors[i % colors.length]));
  const fortuneScreens = fortuneEntries.map(entry => createScreen(entry, '#efb269'));
  const screens = cabinets.concat(fortuneScreens);
  const { points, fortune, targets } = buildHall(scene, width, cabinets, fortuneScreens);
  const picked = new Map(points.map((point, i) => [games[i]?.id ?? 'coming-' + i, point]));
  for (const booth of fortune) picked.set(booth.entry.id, booth);
  let language = lang();
  let stopPicking, suspended = true, elapsed = 0, frame = 0, focused = null, framed = null, previewUntil = 0, closeup = null;
  const camera = new THREE.PerspectiveCamera(46, 1, .08, 38);
  const home = new THREE.Vector3(.05, 3.76, 12.18 + (total - 6) * 1.35);
  const homeLook = new THREE.Vector3(-.42, 1.98, -3.2);
  const goal = home.clone(), aim = homeLook.clone(), look = homeLook.clone();
  camera.position.copy(home);
  camera.lookAt(look);
  const rayPoint = new THREE.Vector3();
  const viewLine = new THREE.Vector3(), actorOffset = new THREE.Vector3(), screenPosition = new THREE.Vector3();
  function occluded(position) {
    if (!closeup) return false;
    const target = picked.get(closeup);
    target.screen.getWorldPosition(screenPosition);
    viewLine.subVectors(screenPosition, camera.position);
    actorOffset.copy(position).addScaledVector(THREE.Object3D.DEFAULT_UP, 1.73).sub(camera.position);
    const depth = actorOffset.dot(viewLine) / viewLine.lengthSq();
    // 屏幕中心线与人物上半身的距离包含屏幕两侧的取景余量。
    return depth > 0 && depth < 1 && actorOffset.addScaledVector(viewLine, -depth).lengthSq() < .96 ** 2;
  }
  const ambient = crowd(scene, points.slice(0, games.length), fortune, width, {
    test: occluded,
    opacity: () => closeup ? THREE.MathUtils.lerp(1, .15, THREE.MathUtils.smoothstep(camera.position.distanceTo(home), 0, 3.1)) : 1,
  });
  const directPlay = engine.webgl ? createDirectPlay(scene, ambient.group,
    games.map((entry, i) => ({ entry, screen: points[i].screen })).concat(fortune),
    entry => { if (!engine.transitioning) launch(entry); }) : null;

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
    previewUntil = 0;
    focused = id;
    framed = false;
    if (!id) {
      goal.copy(home);
      aim.copy(homeLook);
      return;
    }
    closeup = id;
    const { x, z, entry } = picked.get(id);
    const booth = entry?.group === 'fortune';
    goal.set(x + (booth ? .76 : 1.13), booth ? 2.62 : 2.61, z + (booth ? 5.45 : 3.28));
    aim.set(x + (booth ? .72 : .44), booth ? 1.81 : 2.10, z + .39);
    bus.emit('arcade:coin');
  }

  function preview(index) {
    const id = 'coming-' + index;
    closeup = null;
    focused = id;
    framed = false;
    const { x } = points[index];
    goal.copy(home).add(new THREE.Vector3((x - home.x) * .22, -.18, -1.25));
    aim.copy(homeLook).setX(x * .28);
    previewUntil = elapsed + 2.2;
    refreshHud();
  }

  resize();
  paint();
  return {
    scene, camera, grade, ambient, focus,
    localize() {
      if (language === lang()) return;
      language = lang();
      paint();
      directPlay?.localize(language);
    },
    update(dt, now) {
      if (suspended || document.hidden) return;
      resize();
      elapsed += Math.min(.1, dt);
      const next = Math.floor(elapsed * rate);
      if (frame !== next) {
        frame = next;
        paint();
      }
      if (previewUntil && elapsed >= previewUntil) {
        focus(null);
        refreshHud();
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
          if (!framed) closeup = null;
        }
      }
      directPlay?.update(camera, engine.renderer.domElement, now, engine.transitioning);
    },
    resume() {
      suspended = false;
      camera.position.copy(home);
      look.copy(homeLook);
      camera.lookAt(look);
      framed = null;
      directPlay?.resume(language);
      if (engine.webgl) stopPicking = pickMesh(engine.renderer.domElement, camera, () => targets, ({ object }) => {
        if (engine.transitioning) return;
        const entry = object.userData.entry ?? games[object.userData.cabinet];
        if (entry) showDetail({ entry });
        else preview(object.userData.cabinet);
      });
    },
    suspend() {
      suspended = true;
      directPlay?.suspend();
      stopPicking?.();
      stopPicking = undefined;
      focus(null);
      closeup = null;
    },
    previewing: () => previewUntil > 0,
    dispose() {
      directPlay?.suspend();
      disposeMarket(scene);
    },
    stats: () => ({ cabinets: { total, playable: games.length, comingSoon: total - games.length },
      fortune: fortune.map(booth => booth.entry.id), occlusion: ambient.occlusion(), focused, framed, screenFrame: frame }),
    screenPoint(id) {
      const point = picked.get(id);
      if (!point) return null;
      const bounds = engine.renderer.domElement.getBoundingClientRect();
      point.screen.getWorldPosition(rayPoint).project(camera);
      return [bounds.left + (1 + rayPoint.x) * bounds.width / 2, bounds.top + (1 - rayPoint.y) * bounds.height / 2];
    },
  };
}
