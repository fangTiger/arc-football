// 转播镜头：侧面高位跟球；聚焦某个球员；进球推近球门 + 震动；竖屏自动拉远
import * as THREE from 'three';

export function createCameraRig(camera) {
  const pos = new THREE.Vector3(0, 40, 64), look = new THREE.Vector3();
  const dPos = new THREE.Vector3(), dLook = new THREE.Vector3();
  let focus = null, focusT = 0, goalSide = 0, goalT = 0, shake = 0;
  // 写实层把自己的横屏机位挂在 rig.shots 上，改写转播和跟人镜头的目标位置
  const rig = {
    focusOn(getPos, secs = 4) { focus = getPos; focusT = secs; },
    clearFocus() { focus = null; focusT = 0; },
    goal(side) { goalSide = side; goalT = 2.6; shake = 0.6; },
    shake(v) { shake = Math.max(shake, v); },
    update(dt, ball) {
      const portrait = camera.aspect < 1;
      const fov = portrait ? 58 : 40; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      if (goalT > 0) {
        goalT -= dt; const gx = goalSide * 52.5;
        dPos.set(gx * 0.72, 11, portrait ? 34 : 26); dLook.set(gx * 0.96, 1.5, 0);
      } else if (focus && focusT > 0) {
        focusT -= dt; const p = focus();
        dPos.set(p.x * 0.92, 8.5, p.z + (portrait ? 22 : 14)); dLook.set(p.x, 1.3, p.z);
        if (!portrait) rig.shots?.(dPos, dLook, p, true);
        if (focusT <= 0) focus = null;
      } else {
        dPos.set(ball.x * (portrait ? 0.35 : 0.72), portrait ? 54 : 36, portrait ? 80 : 60);
        dLook.set(ball.x * (portrait ? 0.4 : 0.85), 0, ball.z * 0.4);
        if (!portrait) rig.shots?.(dPos, dLook, ball);
      }
      pos.lerp(dPos, Math.min(1, dt * 1.4)); look.lerp(dLook, Math.min(1, dt * 2.2));
      camera.position.copy(pos);
      if (shake > 0) { shake = Math.max(0, shake - dt); const a = shake * 0.6; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; }
      camera.lookAt(look);
    },
  };
  return rig;
}
