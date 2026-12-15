import { Box3, MathUtils, Raycaster, Vector3 } from 'three';

// 米。站点相机与点击范围共用同一组家具坐标，避免对静态实例逐件射线检测。
export const treeBase = [1.35, 0, -1.32];
const shots = [
  [[.18, 1.58, 3.46], [0, 1.05, -1.43], 48],
  [[1.35, 1.14, 2.61], [1.35, 1.1, -1.32], 45],
  [[-.51, 1.17, .54], [-.51, .87, -2.54], 44],
  [[2.93, 1.46, -.48], [2.93, .94, -2.27], 46],
  [[-2.87, 1.62, -.38], [-2.87, .82, -2.04], 43],
  [[.6, 1.29, 1.23], [-2.44, .61, .17], 42],
  [[-.33, .675, 1.03], [-.49, .735, -2.56], 41],
  // 拉炮时把纸箱和沙发留在纸条两侧，能看到猫起跳和折返。
  [[-1.16, 1.66, 3.36], [-1.22, .94, -1.36], 48],
];
const volumes = [
  [1, [.56, 0, -2.1], [2.14, .92, -.5]],
  [2, [-1.67, 0, -2.99], [.59, 2.24, -2.03]],
  [3, [2.18, .01, -2.91], [3.71, 1.54, -1.85]],
  [4, [-3.68, 0, -2.55], [-2.08, 1.25, -1.51]],
  [5, [-3.54, 0, -.99], [-2.21, 1.14, 1.37]],
  [5, [-2.04, 0, -.52], [-1.02, .65, .85]],
  [1, [.84, .8, -1.85], [1.86, 1.56, -.79]],
  [1, [1.06, 1.5, -1.62], [1.64, 2.53, -1.02]],
  [1, [1.81, 0, -1.04], [2.47, .39, -.495]],
].map(([id, min, max]) => ({ id, bounds: new Box3(new Vector3(...min), new Vector3(...max)) }));

export function createStations(camera) {
  const raycaster = new Raycaster(), hit = new Vector3();
  const from = new Vector3(), look = new Vector3(), oldLook = new Vector3();
  const dest = new Vector3(), target = new Vector3();
  let index = 0, elapsed = 1, oldFov = 48;
  camera.near = .025;
  camera.far = 32;

  function station(next) {
    if (index === next || !shots[next]) return;
    index = next;
    from.copy(camera.position);
    oldLook.copy(look);
    oldFov = camera.fov;
    elapsed = 0;
  }

  function update(dt, now, lift = 0) {
    elapsed += dt;
    const t = MathUtils.smoothstep(elapsed, 0, .8);
    const [pos, aim, fov] = shots[index];
    dest.fromArray(pos);
    target.fromArray(aim);
    // 竖屏保留拨火棍和最外侧的挂钩，先退镜，再按炉架宽度校正视野。
    const hearth = index === 2 || index === 6;
    if (hearth && camera.aspect < 1.1) {
      dest.z += Math.min(1.9, (1.1 - camera.aspect) * 3);
      if (index === 2) target.y -= Math.min(.52, 1.1 - camera.aspect);
    }
    if (index === 7 && camera.aspect < 1.1) {
      target.x += (1.1 - camera.aspect) * 1.24;
    }
    if (index === 1 && lift) {
      dest.y += 1.08 * lift;
      dest.z -= 1.94 * lift;
      dest.x += .025 * lift * Math.sin(now * .0042);
      target.y += .97 * lift;
    }
    camera.position.lerpVectors(from, dest, t);
    look.lerpVectors(oldLook, target, t);
    camera.lookAt(look);
    // 竖屏保留中央树和壁炉，窄屏近景略微放宽视野。
    const wide = Math.max(0, Math.min(1, (1.25 - camera.aspect) / .7));
    const minFov = hearth ? MathUtils.radToDeg(2 * Math.atan(1.46 / ((dest.z + 2.03) * camera.aspect))) : 0;
    camera.fov = MathUtils.lerp(oldFov, Math.max(minFov, fov + wide * (index === 0 || index === 7 ? 27 : 9)), t);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function pick(ndc) {
    raycaster.setFromCamera(ndc, camera);
    let closest = Infinity, selected = 0;
    volumes.forEach(({ bounds, id }) => {
      if (!raycaster.ray.intersectBox(bounds, hit)) return;
      const d = camera.position.distanceToSquared(hit);
      if (d < closest) { closest = d; selected = id; }
    });
    return selected;
  }
  update(0, 0);
  return { station, pick, update };
}
