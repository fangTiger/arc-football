import { CanvasTexture, Group, SRGBColorSpace } from 'three';
import { paperCrown } from '../cat.js';
import { parts, plane } from '../room-parts.js';
import { cafeTable } from '../room-furniture.js';
import { drawToy } from './cracker-art.js';
import { crackers } from './cracker-state.js';

export const frameSpot = [-1.057, 1.76, -2.265];
export const toySpot = [-.51, 1.943, -2.357];
const [tableX, tableY, tableZ, tableYaw] = cafeTable;
export const tubeSpot = [
  tableX - .20 * Math.cos(tableYaw) + .25 * Math.sin(tableYaw),
  tableY + .501,
  tableZ + .20 * Math.sin(tableYaw) + .25 * Math.cos(tableYaw),
];

function makeShelf(root) {
  const wood = parts(root), put = wood.local(toySpot[0], toySpot[1], -2.431);
  put('box', 0x412419, 0, 0, 0, 1.58, .126, .067);
  for (const sign of [-1, 1]) put('box', 0xab6337, 0, sign * .061, .025, 1.604, .017, .102);
  for (let i = 0; i <= 12; i++) put('box', 0x925131, (i-6)*.13, 0, .046, .012, .116, .052);
  wood.bake();

  // 十二张剪影共用一张图集，开新格时重绘，不增加绘制调用。
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 100;
  const c = canvas.getContext('2d'), map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  plane(root, map, ...toySpot, 1.56, .11, { transparent: true, alphaTest: .1 });
  let previous;
  return opened => {
    const mask = crackers.reduce((bits, day) => bits | (opened[day.key] ? 1 << day.index : 0), 0);
    if (previous === mask) return;
    previous = mask;
    c.clearRect(0, 0, 1200, 100);
    for (const { index } of crackers) if (mask & 1 << index) {
      c.save();
      c.translate(index*100, 0);
      drawToy(c, index);
      c.restore();
    }
    map.needsUpdate = true;
  };
}

function wrappedTube(root) {
  const tube = new Group(), batch = parts(tube), put = batch.local();
  root.add(tube);
  tube.position.fromArray(tubeSpot);
  tube.rotation.y = tableYaw;
  const gold = 0xffd680;
  put('cylinder', 0xffffff, 0, 0, 0, .085, .288, .085, Math.PI/2);
  for (const side of [-1,1]) {
    put('shade', 0xffffff, side*.222, 0, 0, .091, .118, .091, side*Math.PI/2);
    for (const x of [.097,.122,.16,.251]) put('cylinder', gold, side*x, 0, 0, x === .16 ? .055 : .089, .012, .089, Math.PI/2);
  }
  batch.bake();
  // 包装和金边共享材质，只重涂中心纸筒与两端。
  const [middle, ends] = tube.children;
  return day => {
    tube.visible = !!day;
    if (!day) return;
    const tint = middle.material.color.clone().set(day.paper);
    middle.setColorAt(0, tint);
    ends.setColorAt(0, tint);
    ends.setColorAt(1, tint);
    middle.instanceColor.needsUpdate = ends.instanceColor.needsUpdate = true;
  };
}

export function crackerModels(scene, cat) {
  const root = new Group(), rack = new Group();
  root.name = 'cracker-keepsakes';
  root.add(rack);
  scene.add(root);
  const updateShelf = makeShelf(rack), tube = wrappedTube(root);
  const hat = paperCrown(root, ...frameSpot);
  hat.rotation.z = -.08;
  let onCat;
  return {
    sync(s, active, available) {
      root.visible = active;
      cat.morning(active);
      const chosen = active && crackers.find(item => item.key === s.crown?.day);
      const color = chosen && s.crown.place === 'cat' && chosen.crown;
      if (onCat !== color) { onCat = color; cat.crown(color); }
      hat.visible = !!chosen && s.crown.place === 'frame';
      if (hat.visible) hat.children[0].material.color.set(chosen.crown);
      rack.visible = !!Object.keys(s.crackers).length;
      if (rack.visible) updateShelf(s.crackers);
      tube(available);
    },
    dispose() {
      root.removeFromParent();
      const resources = new Set();
      root.traverse(item => {
        if (item.material) resources.add(item.material);
        if (item.material?.map) resources.add(item.material.map);
        if (item.geometry) resources.add(item.geometry);
        if (item.isInstancedMesh) resources.add(item);
      });
      for (const item of resources) item.dispose();
    },
  };
}
