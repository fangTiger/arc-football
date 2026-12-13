import { Vector3 } from 'three';
import { lang } from '../i18n-city-common.js';

export function createAmbientLabels(overlay, places, { layoutLabels, createMapLabels, localizeMapLabel, createSpectacleLabels, getSpectacles }) {
  const layer = document.createElement('div');
  layer.className = 'city-labels city-ambient-labels';
  layer.inert = true;
  overlay.prepend(layer);
  const labels = createMapLabels({ ...places, sea: { id: 'sea', district: 'harbor', at: new Vector3() } });
  const sea = labels.at(-1);
  for (const { el } of labels) {
    el.hidden = true;
    layer.append(el);
  }
  const eventLabels = createSpectacleLabels(layer, labels);
  const projected = new Vector3(), ground = new Vector3();
  let active, shownEvent;

  function highlight(id, event) {
    active?.el.classList.remove('city-ambient-current');
    if (shownEvent && active) {
      active.metric.textContent = '';
      active.width = 0;
    }
    active = labels.find(label => !label.district && label.id === id);
    shownEvent = event;
    if (!active) return;
    active.el.classList.add('city-ambient-current');
    if (event) {
      if (active === sea) sea.point.set(...event.position);
      active.metric.textContent = new Intl.NumberFormat(lang(), { maximumFractionDigits: 2 })
        .format(event.amount) + ' ' + event.symbol;
      active.width = 0;
    }
  }

  return {
    localize() {
      labels.forEach(localizeMapLabel);
      sea.pill.textContent = lang() === 'zh' ? '外海' : 'Open Sea';
      if (shownEvent) highlight(active.id, shownEvent);
    },
    highlight,
    update(camera, target, buttons, now) {
      const spectacles = getSpectacles(now);
      eventLabels.sync(spectacles, now);
      const width = innerWidth, height = innerHeight;
      const center = { left: width * .36, right: width * .64, top: height * .41, bottom: height * .59 };
      // 远景用同款标注，近景只保留取景范围内的场所。
      const range = Math.max(450 ** 2, camera.position.distanceToSquared(target) * 4);
      const occupied = [center];
      if (overlay.classList.contains('show-exit')) occupied.push(buttons.getBoundingClientRect());
      const candidates = [];
      for (const label of labels) {
        const eventPin = shownEvent && label === active;
        label.distance = camera.position.distanceToSquared(label.point);
        if ((!eventPin && label.distance > range) || (label === sea && !eventPin)) {
          label.el.hidden = true;
          continue;
        }
        projected.copy(label.point).project(camera);
        // 屋顶出画而建筑仍在镜内时，把标注留在画面上沿。
        if (label.base && projected.y > .85) {
          ground.copy(label.base).project(camera);
          if (ground.y < .85 && Math.abs(ground.x) < .93 && Math.abs(ground.z) <= 1) projected.y = .85;
        }
        if (Math.abs(projected.z) > 1 || Math.abs(projected.x) > .93 || Math.abs(projected.y) > .9) {
          if (!eventPin) {
            label.el.hidden = true;
            continue;
          }
          projected.set(0, .3, 0);
        }
        label.x = (projected.x + 1) * width / 2;
        label.y = (1 - projected.y) * height / 2;
        // 取景主体的标注优先靠近中央区域的上沿。
        if (!label.district && label.x > center.left && label.x < center.right && label.y < center.bottom) {
          label.y = Math.min(label.y, center.top - 2);
        }
        if (eventPin) label.x = Math.max(width * .15, Math.min(width * .85, label.x));
        candidates.push(label);
      }
      const priority = label => label.spectacle ? 3 : label === active ? 2 : label.district ? 0 : 1;
      candidates.sort((a, b) => priority(b) - priority(a) || a.distance - b.distance);
      layoutLabels(candidates, occupied);
      if (spectacles.length) eventLabels.layout(occupied, now);
    },
  };
}
