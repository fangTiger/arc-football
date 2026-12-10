import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { t } from '../../world/i18n-city.js';
import { batch, cube, hash, instance, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { dockPairName, signedBoxes } from './hud.js';
import { CONTAINER } from './props.js';
import { DOCK_STACK_LIMIT, dockStack, projectedCounts } from './rules.js';

const PADS = [[2, 6.65], [9.75, 6.65], [17.5, -.85], [9.75, -.85], [2, -.85], [4.1, -8.35], [14.65, -8.35]];
// 加流动性箱色避开红、橙、品红，红色只留给“撤流动性”的红纹箱，避免混淆。
const hues = [.14, .46, .56, .33, .68, .25, .75, .62];
export const cargoColor = event => {
  const key = event.pair ? [event.pair.token0, event.pair.token1].sort().join('/') : event.pool;
  const code = hash(key);
  return new THREE.Color().setHSL(hues[code % hues.length], .47, .41 + (code % 5) * .025);
};

export function dockSlot(zone, index, type = 'add') {
  const [x, z] = PADS[zone];
  if (index < 0) return new THREE.Vector3(x - 2.93, .56, z);
  const offset = type === 'add' ? -1.46 : 1.46;
  return new THREE.Vector3(x + offset + index % 2 * 1.46,
    .56 + Math.floor(index / 4) * 1.065, z + (Math.floor(index / 2) % 2 - .5) * 2.96);
}

// 箱面略低于十二根钢梁，纹理左下角的纯色区域用于钢梁。
function removalGeometry() {
  const parts = [new THREE.BoxGeometry(...CONTAINER.map(length => length - .024))];
  for (let axis = 0; axis < 3; axis++) {
    const size = CONTAINER.map((length, i) => i === axis ? length : .052);
    const sides = CONTAINER.map(length => (length - .052) / 2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const offset = [0, 0, 0];
      offset[(axis + 1) % 3] = a * sides[(axis + 1) % 3];
      offset[(axis + 2) % 3] = b * sides[(axis + 2) % 3];
      const beam = new THREE.BoxGeometry(...size).translate(...offset);
      beam.attributes.uv.array.fill(0);
      parts.push(beam);
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

function removalMaterial() {
  const { texture } = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#30363c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ed453f';
    for (let x = -h; x < w; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 17, h);
      ctx.lineTo(x + 17 + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#47545c';
    ctx.fillRect(0, h - 4, 4, 4);
  });
  texture.anisotropy = 4;
  return surface('#ffffff', { map: texture, metalness: .22 });
}

function board(scene, x, y, z, backs, legs) {
  const w = 6.15, h = 1.55, front = z + 3.08;
  // 背板绕 X 轴倾斜，和面朝高机位的文字平面平行。
  const back = new THREE.Object3D();
  back.position.set(x, y, front - .08);
  back.rotation.x = -.22;
  back.scale.set(w + .13, h + .1, .23);
  back.updateMatrix();
  backs.setMatrixAt(backs.count++, back.matrix);
  for (const side of [-1, 1]) instance(legs, legs.count, x + side * 2.64, y / 2, front - .14, .10, y, .14);
  const sign = canvasTexture(864, 220);
  sign.texture.anisotropy = 4;
  const face = mesh(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: sign.texture }),
    x, y, front + .043, w, h);
  face.rotation.x = -.22;
  let written;
  return (label, { add, remove, net }, occupied) => {
    const activity = t('dockZoneCounts', { add, remove, net: signedBoxes(net) });
    const key = [label, activity, occupied].join('|');
    if (key === written) return;
    written = key;
    sign.redraw((ctx, width, height) => {
      ctx.fillStyle = '#10262e';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#548988';
      ctx.lineWidth = 5;
      ctx.strokeRect(7, 7, width - 14, height - 14);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = occupied ? '#d9f4e9' : '#8fb1b8';
      ctx.font = '700 77px system-ui,"PingFang SC",sans-serif';
      ctx.fillText(label, width / 2, 68, width - 52);
      ctx.fillStyle = '#21414b';
      ctx.fillRect(30, 113, width - 60, 3);
      ctx.fillStyle = net < 0 ? '#ff8b7c' : '#b8d6d8';
      ctx.font = '650 61px system-ui,"PingFang SC",sans-serif';
      ctx.fillText(activity, width / 2, 164, width - 52);
    });
  };
}

export function createDockYard(scene, cargo, container) {
  const asphalt = surface('#465158'), edging = surface('#a58b57'), frame = surface('#30454d');
  const pads = batch(scene, cube, asphalt, PADS.length);
  const markings = batch(scene, cube, edging, PADS.length * 8);
  const posts = batch(scene, cube, frame, PADS.length * 4);
  const backs = batch(scene, cube, frame, PADS.length);
  const legs = batch(scene, cube, frame, PADS.length * 2);
  const boards = PADS.map(([x, z], i) => {
    instance(pads, i, x, .052, z, 7.43, .058, 6.34);
    for (const side of [-1, 1]) {
      instance(markings, markings.count, x + side * 3.7, .085, z, .09, .032, 6.38);
      instance(markings, markings.count, x, .085, z + side * 3.15, 7.48, .032, .09);
      instance(markings, markings.count, x - 2.93 + side * .79, .092, z, .045, .028, 2.96);
      instance(markings, markings.count, x - 2.93, .092, z + side * 1.48, 1.59, .028, .045);
      for (const end of [-1, 1]) instance(posts, posts.count, x + side * 3.58, .27, z + end * 3.03, .15, .42, .15);
    }
    return board(scene, x + .18, i < 2 ? 1.25 : 1.9, z + .24, backs, legs);
  });
  const capacity = PADS.length * DOCK_STACK_LIMIT;
  const boxes = batch(scene, container, cargo, capacity);
  const frames = batch(scene, removalGeometry(), removalMaterial(), capacity);
  // 保留撤箱原有的整箱拾取范围，拾取体不加入场景。
  const hitGeometry = new THREE.BoxGeometry(...CONTAINER);
  const frameHit = new THREE.InstancedMesh(hitGeometry, frames.material, capacity);
  frameHit.instanceMatrix = frames.instanceMatrix;
  frameHit.count = 0;
  const stacks = { add: boxes, remove: frames };
  const owners = new Map();
  for (const object of Object.values(stacks)) {
    object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    owners.set(object, []);
  }
  return {
    boxes, frames, targets: [boxes, frameHit],
    row: ({ object, instanceId }) => owners.get(object === frameHit ? frames : object)?.[instanceId]?.latest,
    dispose() { frameHit.dispose(); hitGeometry.dispose(); },
    render(zones, pending) {
      for (const [object, rows] of owners) rows.length = object.count = 0;
      zones.forEach((zone, index) => {
        const label = zone.pool === 'other' ? t('dockOther') : zone.latest ? dockPairName(zone.latest) : t('dockOpen');
        boards[index](label, projectedCounts(zone, pending), zone.add + zone.remove > 0);
        for (const [type, object] of Object.entries(stacks)) {
          dockStack(zone, type, pending).forEach((row, i) => {
            const { x, y, z } = dockSlot(index, i, type);
            const color = type === 'add' ? cargoColor(row.latest) : undefined;
            instance(object, object.count, x, y, z, 1, 1, 1, color);
            owners.get(object).push(row);
          });
        }
      });
      boxes.computeBoundingSphere();
      frameHit.count = frames.count;
      frameHit.computeBoundingSphere();
    },
  };
}
