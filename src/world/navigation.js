// 地图只需要平面平移、旋转和朝地面光标缩放。
import { MathUtils, Plane, Ray, Vector2, Vector3 } from 'three';

export function createNavigation(camera, dom, autoSpeed) {
  const target = new Vector3();
  const origin = new Vector3(), delta = new Vector3(), pan = new Vector3();
  const forward = new Vector3(), right = new Vector3(), hit = new Vector3();
  const ray = new Ray(), ndc = new Vector2();
  const ground = new Plane(new Vector3(0, 1, 0));
  const points = new Map();
  let events, yaw = 0, pitch = 0, zoom = 1, cursor = false;

  function drag(dx, dy, rotate) {
    if (rotate) {
      const scale = .6 * Math.PI * 2 / dom.clientHeight;
      yaw -= dx * scale; pitch -= dy * scale;
    } else {
      forward.copy(target).sub(camera.position).setY(0).normalize();
      right.set(-forward.z, 0, forward.x);
      const scale = 2 * camera.position.distanceTo(target) * Math.tan(MathUtils.degToRad(camera.fov / 2)) / dom.clientHeight;
      pan.addScaledVector(right, -dx * scale).addScaledVector(forward, dy * scale);
    }
  }

  function zoomAt(factor, x, y) {
    zoom *= factor;
    const bounds = dom.getBoundingClientRect();
    ndc.set((x - bounds.left) / bounds.width * 2 - 1, 1 - (y - bounds.top) / bounds.height * 2);
    cursor = true;
  }

  function onMove(event) {
    const old = points.get(event.pointerId);
    if (!old || !navigation.enabled) return;
    const { clientX: x, clientY: y } = event;
    const other = [...points.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const dx = old.x - other.x, dy = old.y - other.y;
      const nx = x - other.x, ny = y - other.y;
      const length = Math.hypot(nx, ny), before = Math.hypot(dx, dy);
      if (length > 3 && before > 3) {
        let turn = Math.atan2(ny, nx) - Math.atan2(dy, dx);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        yaw -= turn;
        pitch -= (y - old.y) / dom.clientHeight * 1.3;
        zoomAt(before / length, (x + other.x) / 2, (y + other.y) / 2);
      }
    } else drag(x - old.x, y - old.y, old.rotate);
    old.x = x; old.y = y;
  }

  function stop() {
    yaw = pitch = 0;
    zoom = 1;
    cursor = false;
    pan.set(0, 0, 0);
  }

  const navigation = {
    target, enabled: true, autoRotate: false, minDistance: 120,
    connect() {
      events = new AbortController();
      const on = (type, fn, options) => dom.addEventListener(type, fn, { ...options, signal: events.signal });
      on('contextmenu', e => e.preventDefault());
      on('pointerdown', e => {
        if (!navigation.enabled) return;
        points.set(e.pointerId, { x: e.clientX, y: e.clientY, rotate: e.button === 2 });
        dom.setPointerCapture(e.pointerId);
      });
      on('pointermove', onMove);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(type, e => points.delete(e.pointerId));
      on('wheel', e => {
        if (!navigation.enabled) return;
        e.preventDefault();
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
        zoomAt(Math.exp(MathUtils.clamp(delta * .001, -.7, .7)), e.clientX, e.clientY);
      }, { passive: false });
    },
    disconnect() { events?.abort(); points.clear(); stop(); },
    stop,
    update(dt) {
      const damping = .075;
      delta.copy(camera.position).sub(target);
      const previous = delta.length();
      const yawAngle = Math.atan2(delta.x, delta.z) + yaw * damping + (navigation.autoRotate ? autoSpeed * Math.PI * dt / 30 : 0);
      const polar = MathUtils.clamp(Math.atan2(Math.hypot(delta.x, delta.z), delta.y) + pitch * damping, .18, 1.32);
      const radius = MathUtils.clamp(previous * zoom, navigation.minDistance, 4600);
      if (cursor && radius !== previous) {
        aimPointerRay(ray, ndc, camera);
        ground.constant = -target.y;
        if (ray.intersectPlane(ground, hit)) {
          origin.copy(hit).sub(target).setY(0);
          target.addScaledVector(origin, 1 - radius / previous);
        }
      }
      target.addScaledVector(pan, damping);
      camera.position.copy(target).add(delta.setFromSphericalCoords(radius, polar, yawAngle));
      camera.lookAt(target);
      yaw *= 1 - damping; pitch *= 1 - damping; pan.multiplyScalar(1 - damping);
      zoom = 1;
      cursor = false;
    },
  };
  return navigation;
}

export function aimPointerRay(ray, ndc, camera) {
  ray.origin.copy(camera.position);
  ray.direction.set(ndc.x, ndc.y, .5).unproject(camera).sub(ray.origin).normalize();
}
