import { MathUtils, Vector3 } from 'three';
import { DualPass } from '../render/dual-pass.js';
import { CITY_GRADE } from '../place/transition.js';

const DURATION = 1700, DOORWAY = .72; // 到门口时的进度，之后才淡入室内
const point = values => new Vector3(...values);

export function startVenueTransition(engine, city, venue, entering, interrupted) {
  const from = entering ? city : venue, to = entering ? venue : city;
  const { view, place } = city.venueView(venue.id);
  const camera = city.camera.clone();
  const original = city.camera.position.clone(), originalTarget = city.lookTarget().clone();
  const stop = point(view.pos), stopTarget = point(view.target);
  const target = place.base.clone();
  target.y = Math.min(stopTarget.y, 28);
  const direction = stop.clone().sub(target).setY(0).normalize();
  const front = target.clone().addScaledVector(direction, Math.max(place.clear ?? 70, 45) + 26);
  front.y += 25;
  const close = front.clone().addScaledVector(direction, -19);
  close.y -= 10;
  // 低矮建筑可指定最后的门前机位，避免按高楼尺度在远处淡入。
  if (place.doorstep) {
    front.copy(stop);
    close.copy(place.doorstep);
    target.y = close.y;
  }
  const look = new Vector3();
  const pass = new DualPass(.75, true);
  if (entering) {
    // 首次淡入前准备室内材质，保留室外单通道的全分辨率。
    const previous = engine.renderer.getRenderTarget();
    engine.renderer.setRenderTarget(pass.b);
    try {
      void engine.renderer.compileAsync(venue.scene, venue.camera).catch(error => console.warn('室内预热失败：', error));
    } finally { engine.renderer.setRenderTarget(previous); }
  }
  const reversed = interrupted?.from === to.id && interrupted.to === from.id;
  let u = reversed ? 1 - interrupted.progress : 0, running = true;
  let start = performance.now() - u * DURATION;
  // 写实画面还没下载完就先停在门口，最多等 8 秒
  let waiting = entering;
  void Promise.resolve(venue.firstFestiveFrame?.()).then(() => { waiting = false; });
  engine.transitioning = true;
  city.setTransition(true);
  pass.setViews(city.scene, camera, venue.scene, venue.camera);
  engine.setDual(pass);

  function finish() {
    if (!running) return;
    running = false;
    engine.setDual(null);
    pass.dispose();
    engine.transitioning = false;
    city.setTransition(false);
    engine.setView(to.scene, to.camera);
    engine.setGrade(entering ? venue.grade : CITY_GRADE);
  }

  return {
    finish,
    progress: () => running ? { from: from.id, to: to.id, progress: u } : null,
    update(now) {
      if (!running) return;
      if (waiting) start = Math.max(start, now - DURATION * DOORWAY);
      u = MathUtils.clamp((now - start) / DURATION, 0, 1);
      const p = entering ? u : 1 - u;
      if (u === 1) { finish(); return; }
      const fly = MathUtils.smoothstep(p, 0, .56), push = MathUtils.smoothstep(p, .56, .85);
      const mix = MathUtils.smoothstep(p, .73, .98);
      camera.position.lerpVectors(original, front, fly).lerp(close, push);
      camera.position.y += Math.min(120, original.distanceTo(front) * .12) * Math.sin(fly * Math.PI);
      camera.fov = MathUtils.lerp(city.camera.fov, 36, push);
      camera.aspect = venue.camera.aspect = innerWidth / innerHeight;
      camera.near = MathUtils.lerp(city.camera.near, 2, fly);
      camera.lookAt(look.lerpVectors(originalTarget, target, fly));
      camera.updateProjectionMatrix();
      venue.camera.updateProjectionMatrix();
      pass.setMix(mix);
      city.aimCamera(camera);
      engine.lerpGrade(CITY_GRADE, venue.grade, mix);
    },
  };
}
