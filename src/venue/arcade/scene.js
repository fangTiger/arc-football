import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../world/i18n-city.js';
import { createAmbient, walk, work } from '../ambient.js';
import { disposeMarket } from '../market-scene.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { buildHall } from './hall.js';
import { createScreen } from './screens.js';

const grade = { ...VENUE_GRADE, exposure: 1.18, contrast: 1.06, bloom: [.46, .55, .80], vig: .72 };
const colors = ['#fb986f', '#efc67f', '#7bece7', '#caa1ff', '#a4e8cc', '#fb9acb'];
const rate = 15;

function crowd(scene, games, fortune, width, occlusion) {
  const entryX = width / 2 - .28, entryZ = 1.97;
  const entry = [entryX, 0, entryZ], nearDoor = [entryX - 1.9, 0, entryZ];
  const center = [3.9, 0, 3.85], browse = [.38, 0, 4.25];
  const actors = [
    // 只在可玩街机排的最左、最右两台外侧站人，中间的缝太窄，站人会挡住相邻屏幕。
    ...games.flatMap(({ x, z }, i) => {
      if (i && i < games.length - 1) return [];
      const side = i ? 1 : -1;
      const reach = side > 0 ? 1.46 : 1.24;
      return [{
        appearance: { clothing: i ? '#795479' : '#987851', hairStyle: i % 3 },
        scale: .96,
        loop: [work('operate', [x + side * reach, 0, z + 1.18], Math.atan2(1.18, -side * reach))],
      }];
    }),
    ...fortune.map(({ x, z }) => ({
      appearance: { clothing: '#795479', hairStyle: 2 },
      scale: .96,
      loop: [work('operate', [x + 1.77, 0, z + 1.26], Math.atan2(1.26, -1.77))],
    })),
    { appearance: { clothing: '#8b504e', hairStyle: 1, capBrim: true },
      loop: [work('wait', [-5.88, 0, 2.24], 2.70)] },
    { appearance: { clothing: '#567d64', hairStyle: 2 }, scale: .94,
      loop: [work('wait', [8.50, 0, 1.82], 1.62)] },
    { appearance: { clothing: '#55737e', hairStyle: 0 }, scale: .91,
      loop: [work('wait', [-7.96, 0, 1.52], 1.54)] },
    { appearance: { clothing: '#596496', hairStyle: 0 }, scale: .91, pace: 1.12,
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
  const { root, points, fortune, targets } = buildHall(scene, width, cabinets, fortuneScreens);
  const picked = new Map(points.map((point, i) => [games[i]?.id ?? 'coming-' + i, point]));
  for (const booth of fortune) picked.set(booth.entry.id, booth);
  let language = lang();
  let stopPicking, suspended = true, elapsed = 0, frame = 0, focused = null, framed = null, previewUntil = 0, closeup = null;
  const camera = new THREE.PerspectiveCamera(46, 1, .08, 38);
  const home = new THREE.Vector3(.05, 3.76, 15.42 + (total - 6) * 1.35);
  const homeLook = new THREE.Vector3(.05, 1.98, -3.2);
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
  const canvas = engine.renderer.domElement;
  const desktop = matchMedia('(min-width: 900px) and (pointer: fine)');
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = new THREE.Vector2();
  let pointerInside = false, hovered;

  function pick(x, y) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(targets, false)[0];
  }

  function cabinetFor({ object, instanceId }) {
    const { entry, cabinet, instancesPerCabinet } = object.userData;
    if (entry) return picked.get(entry.id);
    return points[cabinet ?? Math.floor(instanceId / instancesPerCabinet)];
  }

  function highlight(screen) {
    if (screen === hovered) return;
    hovered?.material.color.setScalar(1);
    hovered = screen;
    hovered?.material.color.setScalar(1.25);
    canvas.style.cursor = hovered ? 'pointer' : '';
  }

  function updateHover() {
    if (!pointerInside || engine.transitioning || !desktop.matches ||
        document.elementFromPoint(pointer.x, pointer.y) !== canvas) {
      highlight();
      return;
    }
    const hit = pick(pointer.x, pointer.y);
    const cabinet = hit && cabinetFor(hit);
    highlight(cabinet?.entry && cabinet.screen === hit.object ? hit.object : undefined);
  }

  function resize() {
    const aspect = innerWidth / innerHeight;
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  function paint() {
    for (const screen of screens) screen.paint(frame / rate, language, desktop.matches);
  }

  function closeupPosition({ x, z, entry }, position) {
    const booth = entry?.group === 'fortune';
    return position.set(x + (booth ? .45 : 1.04), 2.62, z + (booth ? 5.45 : 4.25));
  }

  function occlusionCheck() {
    // 只检查静态室内，活动人物由近景淡出逻辑处理。
    root.updateWorldMatrix(true, true);
    const probe = new THREE.Raycaster();
    const origin = new THREE.Vector3(), center = new THREE.Vector3(), direction = new THREE.Vector3();
    return [...picked].map(([id, target]) => {
      closeupPosition(target, origin);
      target.screen.getWorldPosition(center);
      direction.subVectors(center, origin);
      probe.far = direction.length() + .001;
      probe.set(origin, direction.normalize());
      const hit = probe.intersectObject(root, true)[0]?.object;
      const clear = hit === target.screen;
      return { id, clear, firstHit: clear ? 'screen' : hit ? hit.name || hit.type : null };
    });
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
    const target = picked.get(id);
    const { x, z, entry } = target;
    const booth = entry?.group === 'fortune';
    closeupPosition(target, goal);
    aim.set(x + (booth ? .32 : .66), booth ? 1.81 : 2.10, z + .39);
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
    },
    update(dt) {
      if (suspended || document.hidden) return;
      resize();
      elapsed += Math.min(.1, dt);
      const next = Math.floor(elapsed * rate);
      if (frame !== next) {
        frame = next;
        paint();
        for (const { entry, screen } of points) {
          if (!entry) screen.material.color.setScalar(.46 + .15 * Math.cos(elapsed * Math.PI / 1.6));
        }
      }
      if (previewUntil && elapsed >= previewUntil) {
        focus(null);
        refreshHud();
      }
      // 镜头移动时重新拾取鼠标下的网格，避免高亮留在已移开的屏幕上。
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
        updateHover();
      } else if (hovered && (engine.transitioning || !desktop.matches)) highlight();
    },
    resume() {
      suspended = false;
      camera.position.copy(home);
      look.copy(homeLook);
      camera.lookAt(look);
      framed = null;
      if (!engine.webgl) return;
      scene.updateMatrixWorld();
      const events = new AbortController();
      const options = { signal: events.signal };
      canvas.addEventListener('pointermove', event => {
        pointerInside = event.pointerType === 'mouse';
        pointer.set(event.clientX, event.clientY);
        updateHover();
      }, options);
      canvas.addEventListener('pointerleave', () => {
        pointerInside = false;
        highlight();
      }, options);
      canvas.addEventListener('click', event => {
        if (engine.transitioning) return;
        const hit = pick(event.clientX, event.clientY);
        if (!hit) return;
        const cabinet = cabinetFor(hit);
        if (desktop.matches && hit.object === cabinet.screen) {
          if (cabinet.entry) {
            highlight();
            if (previewUntil) {
              focus(null);
              refreshHud();
            }
            launch(cabinet.entry);
          }
        } else if (cabinet.entry) showDetail({ entry: cabinet.entry });
        else preview(points.indexOf(cabinet));
      }, options);
      stopPicking = () => {
        events.abort();
        pointerInside = false;
        highlight();
      };
    },
    suspend() {
      suspended = true;
      stopPicking?.();
      stopPicking = undefined;
      focus(null);
      closeup = null;
    },
    previewing: () => previewUntil > 0,
    dispose() {
      stopPicking?.();
      disposeMarket(scene);
    },
    stats: () => ({ cabinets: { total, playable: games.length, comingSoon: total - games.length },
      fortune: fortune.map(booth => booth.entry.id), occlusion: ambient.occlusion(), focused, framed, screenFrame: frame,
      occlusionCheck: occlusionCheck() }),
    screenPoint(id, part = 'screen') {
      const cabinet = picked.get(id);
      const mesh = part === 'body' ? cabinet?.body : cabinet?.screen;
      if (!mesh) return null;
      const bounds = canvas.getBoundingClientRect();
      camera.updateMatrixWorld();
      mesh.getWorldPosition(rayPoint).project(camera);
      return [bounds.left + (1 + rayPoint.x) * bounds.width / 2, bounds.top + (1 - rayPoint.y) * bounds.height / 2];
    },
  };
}
