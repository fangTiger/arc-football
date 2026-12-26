// 街景分块：街景按 90 米方格归组，镜头靠近时才算出零件位置并逐帧限时生成，走远后回收。
import { Box3, BufferGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3 } from 'three';

export const CELL = 90;           // 方格边长，便于视锥剔除
export const NEAR = 200;          // 近景到此为止，更远由远景楼面接手
export const FADE = 26;           // 近景与远景的交接宽度，用抖动逐点过渡
const DETAIL = 60;                // 更远的楼面只画主要大面，并换用简化着色
const AHEAD = 60, KEEP = 130;     // 提前生成的距离；多留一段再回收，来回走不会反复生成
const BUDGET = 2;                 // 每帧用于生成的毫秒数

const matrix = new Matrix4(), size = new Vector3(), box = new Box3();
export const pose = (x, y, z, yaw, sx = 1, sy = sx, sz = sx) => matrix.makeRotationY(yaw).scale(size.set(sx, sy, sz)).setPosition(x, y, z);

/**
 * 生成一批实例。顶点数据与零件原型共用，只有实例数据是新的。
 * items：[x, y, z, 朝向, 横缩放, 竖缩放, 进深缩放, 附加数据(4)]
 */
export function instances(source, material, items, name) {
  const geometry = new BufferGeometry(), extra = new Float32Array(items.length * 4), mesh = new InstancedMesh(geometry, material, items.length);
  for (const [key, attribute] of Object.entries(source.attributes)) geometry.setAttribute(key, attribute);
  geometry.setIndex(source.index);
  if (!source.boundingSphere) source.computeBoundingSphere();
  if (!source.boundingBox) source.computeBoundingBox();
  geometry.boundingSphere = source.boundingSphere;
  geometry.boundingBox = source.boundingBox;
  geometry.userData.coarse = source.userData.coarse;
  items.forEach(([x, y, z, yaw, sx, sy, sz, info = [0, 0, 0, 0]], i) => {
    mesh.setMatrixAt(i, pose(x, y, z, yaw, sx, sy, sz));
    extra.set(info, i * 4);
  });
  geometry.setAttribute('aStreet', new InstancedBufferAttribute(extra, 4));
  mesh.name = 'street-' + name;
  mesh.computeBoundingSphere();
  return mesh;
}

/** 释放一批实例。共用的顶点数据先摘下，留给其他批次。 */
export function release(mesh) {
  const { geometry } = mesh;
  for (const key of Object.keys(geometry.attributes)) if (key !== 'aStreet') geometry.deleteAttribute(key);
  geometry.setIndex(null);
  geometry.dispose();
  mesh.dispose();
}

/**
 * @param {object} options
 * @param {(portion: object) => Record<string, number[][]>} options.compose 由一格街景算出各种零件的位置
 * @param {{solid: object, distant: object, fading: object}} options.levels 楼面零件的近、远、交接三种材质
 * @param {(mesh: InstancedMesh) => void} options.onBuild 生成后回调，用于登记车灯遮挡
 * @param {(mesh: InstancedMesh) => void} options.onDrop 回收前回调
 */
export function createTiles({ levels, compose, onBuild = () => {}, onDrop = () => {} }) {
  const group = new Group(), kinds = new Map(), cells = new Map();
  group.name = 'roam-street-tiles';
  /** 登记一种零件。range 为显示距离，细碎的零件可以更近就收起。 */
  function put(name, geometry, material, { range = NEAR, order = 0 } = {}) {
    kinds.set(name, { name, geometry, material, range, order });
  }
  /** 登记各格的街景，键为“列,行”。 */
  function fill(portions) {
    for (const [key, portion] of portions) {
      const [x, z] = key.split(',').map(Number);
      cells.set(key, { x: (x + .5) * CELL, z: (z + .5) * CELL, portion, lists: null, waiting: null, batches: [] });
    }
  }
  function build(cell, name) {
    const { geometry, material, range, order } = kinds.get(name), mesh = instances(geometry, material, cell.lists[name], name);
    mesh.renderOrder = order;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrixWorld();
    group.add(mesh);
    cell.batches.push({ mesh, range, leveled: material === levels.solid, box: mesh.boundingBox ?? (mesh.computeBoundingBox(), mesh.boundingBox) });
    onBuild(mesh);
  }
  function drop(cell) {
    for (const { mesh } of cell.batches) { onDrop(mesh); mesh.removeFromParent(); release(mesh); }
    cell.batches.length = 0;
    cell.waiting = cell.lists = null;
  }
  /** 方格外框到镜头的水平距离，加上镜头高出屋顶的部分。 */
  const gap = (cell, { x, y, z }) => Math.hypot(Math.max(0, Math.abs(cell.x - x) - CELL / 2), Math.max(0, Math.abs(cell.z - z) - CELL / 2), Math.max(0, y - 60));

  /** 按距离生成和回收。limit 为本次可用的毫秒数。 */
  let late = 0; // 已进入近景范围却还没生成完的方格数
  function stream(point, limit = BUDGET) {
    const wanted = [];
    late = 0;
    for (const cell of cells.values()) {
      const far = gap(cell, point);
      if (far > NEAR + AHEAD + KEEP) { if (cell.waiting) drop(cell); }
      else if (far < NEAR + AHEAD && !(cell.waiting?.length === 0)) { wanted.push([far, cell]); if (far < NEAR) late++; }
    }
    wanted.sort((a, b) => a[0] - b[0]);
    const start = performance.now();
    for (const [, cell] of wanted) {
      if (!cell.waiting) {
        if (performance.now() - start > limit) return;
        cell.lists = compose(cell.portion);
        cell.waiting = Object.keys(cell.lists);
      }
      while (cell.waiting.length) {
        if (performance.now() - start > limit) return;
        build(cell, cell.waiting.pop());
      }
    }
  }
  /** 选择每批的画法。range 为细节距离；reach 给倒影用，限制总距离。 */
  function dress(point, { detail = DETAIL, reach = Infinity, hide } = {}) {
    for (const cell of cells.values()) for (const { mesh, range, leveled, box: bounds } of cell.batches) {
      const far = bounds.distanceToPoint(point);
      mesh.visible = far < Math.min(range, reach) && !hide?.test(mesh.name);
      if (!mesh.visible || !leveled) continue;
      const simple = far > detail;
      mesh.material = !simple ? levels.solid : farthest(bounds, point) > NEAR - FADE ? levels.fading : levels.distant;
      if (mesh.geometry.userData.coarse) mesh.geometry.setDrawRange(0, simple ? mesh.geometry.userData.coarse : Infinity);
    }
  }
  return {
    group, put, fill, stream, dress,
    /** 每种零件取一件，供预编译着色器使用。 */
    samples: () => [...kinds.values()].map(({ geometry, material, name }) => instances(geometry, material, [[0, -900, 0, 0, 1, 1, 1]], name)),
    stats: () => ({ cells: cells.size, built: [...cells.values()].filter(cell => cell.batches.length).length, batches: group.children.length, late }),
    dispose() {
      // 最后一次连同共用的顶点数据一起释放
      for (const { mesh } of [...cells.values()].flatMap(cell => cell.batches)) { onDrop(mesh); mesh.geometry.dispose(); mesh.dispose(); }
      for (const { geometry } of kinds.values()) geometry.dispose();
      group.removeFromParent();
      group.clear();
      cells.clear();
    },
  };
}

function farthest({ min, max }, { x, y, z }) {
  return Math.hypot(Math.max(x - min.x, max.x - x), Math.max(y - min.y, max.y - y), Math.max(z - min.z, max.z - z));
}
