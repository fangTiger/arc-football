import * as THREE from 'three';
import { bus } from '../../bus.js';
import { fmtRaw6 } from '../../ui/format.js';
import { dayCopy, dayNode } from './tracker.js';

const palette = ['#803946', '#325e4d', '#645572', '#94704f', '#3a6276'];
const kindColor = { bridge: 4, x402: 1, mint: 3, 'fx.settle': 2, whale: 3 };
const capacity = 120;

export function createChristmasGifts({ scene, hud, target }) {
  const root = new THREE.Group();
  root.name = 'christmas-gift-pile';
  root.position.set(target.x + 13, .8, target.z + 28);
  scene.add(root);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const paper = new THREE.MeshStandardMaterial({ roughness: .8, color: 'white' });
  const ribbon = new THREE.MeshStandardMaterial({ roughness: .54, color: '#cfac7b', emissive: '#4d301c', emissiveIntensity: .45 });
  const boxes = new THREE.InstancedMesh(cube, paper, capacity);
  const ties = new THREE.InstancedMesh(cube, ribbon, 2 * capacity);
  root.add(boxes, ties);
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  boxes.count = ties.count = 0;
  const label = dayNode('button', 'city-pin xmas-gift-pile-label');
  const card = dayNode('div', 'city-glass xmas-pile-card');
  card.setAttribute('role', 'dialog');
  const summary = dayNode('p'), list = dayNode('ul');
  card.append(summary, list);
  const detach = hud.attachSeasonLabel({ id: 'christmas-gift-pile', el: label, card,
    point: root.position.clone().add(new THREE.Vector3(0, 5, 6)), visible: () => root.visible,
    onLocalize() { label.textContent = dayCopy('树下的礼物', 'Gifts under the tree'); },
  });
  let rows = [], sources, previous = '', expanded = false;
  function open(event) { bus.emit('season:gift', { ...event, pile: true }); }
  const raycaster = new THREE.Raycaster();
  function pick(ray, before = Infinity) {
    if (!root.visible || !rows.length) return;
    const hits = [];
    raycaster.ray.copy(ray);
    raycaster.far = before;
    boxes.raycast(raycaster, hits);
    const hit = hits.filter(row => row.distance < before)
      .reduce((nearest, row) => row.distance < (nearest?.distance ?? Infinity) ? row : nearest, undefined);
    if (hit && rows[hit.instanceId]) return () => open(rows[hit.instanceId]);
  }
  function transform(mesh, i, x, y, z, sizeX, sizeY, sizeZ, yaw) {
    dummy.position.set(x, y, z);
    dummy.scale.set(sizeX, sizeY, sizeZ);
    dummy.rotation.y = yaw;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  function rebuild() {
    rows.forEach((event, i) => {
      const angle = i * 2.399964, distance = Math.sqrt(i) * 2.45, height = 1.8 + Math.log10(1 + event.payload.amount) * .43;
      const x = Math.cos(angle) * distance, z = Math.sin(angle) * distance * .69;
      const y = height * .5 + (i < 7 ? 1.7 * (1 - i / 7) : 0);
      transform(boxes, i, x, y, z, height, height, height, angle);
      boxes.setColorAt(i, color.set(palette[kindColor[sources.get(event.id) ?? event.kind] ?? i % palette.length]));
      transform(ties, i * 2, x, y, z, height * .17, height + .08, height + .1, angle);
      transform(ties, i * 2 + 1, x, y, z, height + .1, height + .09, height * .17, angle);
    });
    boxes.count = rows.length;
    ties.count = rows.length * 2;
    boxes.instanceMatrix.needsUpdate = ties.instanceMatrix.needsUpdate = true;
    if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
    boxes.computeBoundingSphere();
    card.dataset.count = String(rows.length);
  }
  function paint() {
    const isZh = dayCopy(true, false);
    summary.textContent = rows.length ? dayCopy(`平安夜 18:00 后已观测的 ${rows.length} 笔转账`,
      `${rows.length} transfers observed after 6 pm on Christmas Eve`)
      : dayCopy('暂无符合条件的平安夜转账观测。', 'No eligible Christmas Eve transfers were observed.');
    const buttons = rows.map(event => {
      const item = dayNode('li'), amount = fmtRaw6(event.payload.amountRaw);
      const button = dayNode('button', '', isZh ? `一笔 ${amount} USDC 转账` : `A ${amount} USDC transfer`);
      button.type = 'button';
      button.onclick = () => open(event);
      item.append(button);
      return item;
    });
    list.replaceChildren(...buttons);
  }
  function toggle() {
    expanded = !expanded;
    card.hidden = !expanded;
    label.setAttribute('aria-expanded', String(expanded));
    if (expanded) paint();
  }
  label.onclick = toggle;
  label.onkeydown = event => { if (event.key === 'Escape' && expanded) { event.stopPropagation(); toggle(); } };
  const off = bus.on('lang', paint);
  root.visible = false;
  paint();
  return {
    pick,
    update(moment, eligible, classifications) {
      root.visible = moment.twelve > 0;
      card.hidden = !expanded || label.hidden;
      if (!root.visible) { if (expanded) toggle(); return; }
      sources = classifications;
      const next = [...eligible].filter(row => row.kind === 'whale' || sources.has(row.id))
        .sort((a, b) => b.payload.amount - a.payload.amount || b.at - a.at).slice(0, capacity);
      const ids = next.map(row => row.id).join(',');
      if (ids === previous) return;
      previous = ids;
      rows = next;
      rebuild();
      paint();
    },
    dispose() {
      off();
      detach();
      root.removeFromParent();
      for (const resource of [cube, paper, ribbon, boxes, ties]) resource.dispose();
    },
  };
}
