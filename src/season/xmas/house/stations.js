import { Box3, MathUtils, Raycaster, Vector3 } from 'three';

// 米。站点相机与点击范围共用同一组家具坐标，避免对静态实例逐件射线检测。
export const treeBase = [1.35, 0, -1.32];
const shots = [
  [[-2.98, 1.36, 3.42], [.26, .94, -1.70], 42, [4.4, 5, 3]],
  [[2.45, 1.05, 2.04], [1.22, 1.13, -1.40], 48, [3.3, 8, 5]],
  [[.34, 1.08, .57], [-.55, .92, -2.50], 42, [3.05, 8, 5]],
  [[2.35, 1.35, -.78], [3.05, .86, -2.30], 44, [1.6, 12, 7]],
  [[-2.38, 1.62, -.23], [-2.97, .78, -2.04], 47, [1.8, 12, 7]],
  [[-.10, 1.05, 1.60], [-2.50, .65, -.10], 42, [2.4, 9, 6]],
  [[-.05, .60, .90], [-.55, .78, -2.50], 42, [3.0, 14, 8]],
  // 拉炮时把纸箱和沙发留在纸条两侧，能看到猫起跳和折返。
  [[-1.16, 1.66, 3.36], [-1.22, .94, -1.36], 48, [1.2, 10, 6]],
  // 炉架与桌面的小物特写。光轴略向下，底座和机关同时落在焦面内。
  [[-.51,1.86,-1.568],[-.573,1.643,-2.27],38,[.71,1.25,7]],
  [[.400,1.863,-1.605],[.365,1.641,-2.245],37,[.67,1.25,7]],
  [[-2.822,1.166,-1.37],[-2.933,.918,-1.907],37,[.58,1.25,7]],
];
const volumes = [
  [1, [.56, 0, -2.1], [2.14, .92, -.5]],
  [2, [-1.67, 0, -2.99], [.59, 2.24, -2.03]],
  [3, [2.18, .01, -2.91], [3.71, 1.54, -1.85]],
  [4, [-3.68, 0, -2.55], [-2.08, 1.25, -1.51]],
  [5, [-3.66, 0, -.86], [-2.19, 1.27, 1.53]],
  [5, [-2.04, 0, -.52], [-1.02, .65, .85]],
  [1, [.84, .8, -1.85], [1.86, 1.56, -.79]],
  [1, [1.06, 1.5, -1.62], [1.64, 2.53, -1.02]],
  [1, [1.81, 0, -1.04], [2.47, .39, -.495]],
].map(([id, min, max]) => ({ id, bounds: new Box3(new Vector3(...min), new Vector3(...max)) }));

export function createStations(camera) {
  const raycaster = new Raycaster(), hit = new Vector3();
  const from = new Vector3(), look = new Vector3(), oldLook = new Vector3();
  const dest = new Vector3(), target = new Vector3();
  const focus = new Vector3(...shots[0][3]), lastFocus = focus.clone();
  const focusTarget = new Vector3(), pointer = new Vector3();
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let index = 0, elapsed = 1, oldFov = 42, paperMix = 0, dimMix = 0;
  camera.near = .025;
  camera.far = 32;

  function station(next) {
    if (index === next || !shots[next]) return;
    index = next;
    from.copy(camera.position);
    oldLook.copy(look);
    lastFocus.copy(focus);
    oldFov = camera.fov;
    elapsed = 0;
  }

  function update(dt, now, lift = 0, { paper = false, drag = false, dim = false } = {}) {
    const settled = elapsed >= .8;
    elapsed += dt;
    const t = MathUtils.smoothstep(elapsed, 0, .8);
    const [pos, aim, fov, optics] = shots[index];
    dest.fromArray(pos);
    target.fromArray(aim);
    if (index < 8 && !paper && !drag && !reduced?.matches) {
      const breathe = Math.sin(now * .00044) * .015 * t;
      dest.x += breathe;
      dest.y += breathe * .56;
      target.x += pointer.x * .036 * t;
      target.y += pointer.y * .026 * t;
    }
    // 竖屏保留拨火棍和最外侧的挂钩，先退镜，再按炉架宽度校正视野。
    const hearth = index === 2 || index === 6;
    if (index === 0 && camera.aspect < 1.1) {
      const narrow = 1.1 - camera.aspect;
      dest.z += .40 * narrow;
      target.x -= 1.36 * narrow;
    }
    if (hearth && camera.aspect < 1.1) {
      dest.z += Math.min(1.9, (1.1 - camera.aspect) * 3);
      if (index === 2) target.y -= Math.min(.52, 1.1 - camera.aspect);
    }
    if (index === 7 && camera.aspect < 1.1) {
      target.x += (1.1 - camera.aspect) * 1.24;
    }
    if (index === 1 && lift) {
      dest.y += 1.08 * lift;
      dest.z -= 1.45 * lift;
      dest.x += .025 * lift * Math.sin(now * .0042);
      target.y += .97 * lift;
    }
    const wide = Math.max(0, Math.min(1, (1.25 - camera.aspect) / .7));
    if (index >= 8 && wide) {
      // 摇柄位于盒体右侧，窄屏时构图适当向摇柄和玻璃中心让位。
      dest.z += wide*.31;
      target.x += wide*[-.08,.12,-.05][index-8];
      if (index === 9) target.y += wide*.054;
    }
    camera.position.lerpVectors(from, dest, t);
    look.lerpVectors(oldLook, target, t);
    camera.lookAt(look);
    // 竖屏保留中央树和壁炉，窄屏近景略微放宽视野。
    const minFov = hearth ? MathUtils.radToDeg(2 * Math.atan(1.46 / ((dest.z + 2.03) * camera.aspect))) : 0;
    camera.fov = MathUtils.lerp(oldFov, Math.max(minFov, fov + wide * (index === 0 ? 47 : index === 7 ? 27 : 9)), t);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const move = (current, target, duration) => Math.abs(target - current) < .001 ? target :
      current + (target - current) * (1 - Math.exp(-dt * 4 / duration));
    paperMix = reduced?.matches ? Number(paper) : move(paperMix, Number(paper), .4);
    dimMix = move(dimMix, Number(dim), .6);
    focus.lerpVectors(lastFocus, focusTarget.fromArray(optics), MathUtils.smoothstep(elapsed, 0, .6));
    opticsState.distance = MathUtils.lerp(MathUtils.lerp(focus.x - lift, 3, index < 8 ? dimMix : 0), .35, paperMix);
    opticsState.strength = focus.y * (drag ? .5 : 1);
    opticsState.limit = MathUtils.lerp(focus.z, 9, paperMix);
    opticsState.exposure = 1 - .12 * paperMix;
    return !settled && elapsed >= .8;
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
  const opticsState = {};
  update(0, 0);
  return { station, pick, update, opticsState, pointer(x, y) { pointer.set(x, y, 0); } };
}
