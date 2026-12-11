import { Vector3 } from 'three';
import { DISTRICTS } from '../catalog.js';
import { t } from '../i18n-city-common.js';

export function createAmbientLabels(overlay, places, layoutLabels) {
  const layer = document.createElement('div');
  layer.className = 'city-ambient-labels';
  layer.setAttribute('aria-hidden', 'true');
  overlay.prepend(layer);
  const labels = Object.values(places).map(({ id, at, base }) => ({ id, point: at, base }));
  for (const [id, { label: [x, z] }] of Object.entries(DISTRICTS)) {
    labels.push({ id, district: true, point: new Vector3(x, 32, z) });
  }
  for (const label of labels) {
    const el = label.el = document.createElement('span');
    el.className = label.district ? 'city-ambient-district' : 'city-ambient-pin';
    el.hidden = true;
    layer.append(el);
  }
  const projected = new Vector3(), ground = new Vector3();

  return {
    localize() {
      for (const label of labels) {
        label.el.textContent = t('cityPlace_' + label.id);
        label.width = 0;
      }
    },
    update(camera, target, caption, exit) {
      const width = innerWidth, height = innerHeight;
      const center = { left: width * .36, right: width * .64, top: height * .41, bottom: height * .59 };
      // 随取景距离收起远处标注，避免近景建筑上叠出远处地标的名字。
      const range = Math.max(450 ** 2, camera.position.distanceToSquared(target) * 4);
      const occupied = [center];
      if (!caption.hidden) occupied.push(caption.getBoundingClientRect());
      if (overlay.classList.contains('show-exit')) occupied.push(exit.getBoundingClientRect());
      const candidates = [];
      for (const label of labels) {
        label.distance = camera.position.distanceToSquared(label.point);
        if (label.distance > range) {
          label.el.hidden = true;
          continue;
        }
        projected.copy(label.point).project(camera);
        // 近景里的屋顶可能出画，建筑仍在视野时把名字留在画面上沿。
        if (label.base && projected.y > .85) {
          ground.copy(label.base).project(camera);
          if (ground.y < .85 && Math.abs(ground.x) < .93 && Math.abs(ground.z) <= 1) projected.y = .85;
        }
        if (Math.abs(projected.z) > 1 || Math.abs(projected.x) > .93 || Math.abs(projected.y) > .9) {
          label.el.hidden = true;
          continue;
        }
        label.x = (projected.x + 1) * width / 2;
        label.y = (1 - projected.y) * height / 2;
        // 注视中的建筑名贴着取景中央区域的上边沿。
        if (!label.district && label.x > center.left && label.x < center.right && label.y < center.bottom) {
          label.y = Math.min(label.y, center.top - 2);
        }
        candidates.push(label);
      }
      candidates.sort((a, b) => Boolean(a.district) - Boolean(b.district) || a.distance - b.distance);
      layoutLabels(candidates, occupied);
    },
  };
}
