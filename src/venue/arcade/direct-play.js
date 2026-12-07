import { InstancedMesh, Raycaster, Vector3 } from 'three';

export function createDirectPlay(scene, actors, cabinets, launch) {
  const desktop = matchMedia('(min-width: 900px) and (pointer: fine)');
  const ray = new Raycaster();
  const projected = new Vector3();
  const direction = new Vector3();
  const hits = [];
  const blockers = [];
  scene.traverseVisible(object => {
    if (object.isMesh && object.material.depthWrite) blockers.push(object);
  });
  // 人物的实例网格默认跳过拾取。这里仅启用游戏厅人物的遮挡检测。
  for (const actor of actors.children) actor.raycast = InstancedMesh.prototype.raycast;
  const buttons = cabinets.map(({ entry, screen }) => ({
    entry, point: screen.localToWorld(new Vector3(0, -.25, 0)), blocked: true,
  }));
  let layer, listeners, nextCheck;

  function localize(language) {
    for (const { entry, button } of buttons) {
      if (!button) continue;
      const reading = entry.group === 'fortune';
      button.textContent = reading
        ? (language === 'zh' ? '▶ 起卦 · 0.05 USDC' : '▶ Reading · 0.05 USDC')
        : '▶ PLAY';
      button.setAttribute('aria-label', entry.name[language] + ' · ' + button.textContent);
    }
  }

  return {
    resume(language) {
      const shell = document.querySelector('.venue-shell[data-venue=arcade]');
      layer = document.createElement('div');
      layer.className = 'arcade-direct-buttons';
      layer.hidden = true;
      listeners = new AbortController();
      for (const item of buttons) {
        const { entry } = item;
        const button = item.button = document.createElement('button');
        button.type = 'button';
        button.className = 'arcade-direct-play';
        button.dataset.cabinet = entry.id;
        button.dataset.group = entry.group;
        button.hidden = true;
        button.addEventListener('click', event => {
          event.stopPropagation();
          launch(entry);
        }, { signal: listeners.signal });
        layer.append(button);
      }
      shell.querySelector('.venue-hud').before(layer);
      localize(language);
      nextCheck = 0;
    },
    localize,
    update(camera, canvas, now, transitioning) {
      if (!layer) return;
      layer.hidden = transitioning || !desktop.matches;
      if (layer.hidden) {
        nextCheck = 0;
        return;
      }

      const { left, top, width, height } = canvas.getBoundingClientRect();
      camera.updateMatrixWorld();
      const check = now >= nextCheck;
      if (check) {
        nextCheck = now + 200;
        scene.updateMatrixWorld();
        // 人物每帧移动，实例包围球也要重算，否则射线可能被旧范围拦截。
        for (const actor of actors.children) actor.boundingSphere = null;
      }
      for (const item of buttons) {
        const { button, point } = item;
        projected.copy(point).project(camera);
        const inView = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1;
        if (check && inView) {
          direction.subVectors(point, camera.position);
          const distance = direction.length();
          ray.set(camera.position, direction.normalize());
          ray.far = distance - .01;
          hits.length = 0;
          ray.intersectObjects(blockers, false, hits);
          item.blocked = hits.length > 0;
        }
        button.hidden = !inView || item.blocked;
        if (button.hidden) continue;
        button.style.transform = `translate(${left + (1 + projected.x) * width / 2}px, ${top + (1 - projected.y) * height / 2}px) translate(-50%, -50%)`;
      }
    },
    suspend() {
      listeners?.abort();
      layer?.remove();
      layer = listeners = undefined;
      for (const item of buttons) item.button = undefined;
    },
  };
}
