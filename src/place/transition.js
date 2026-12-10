// 跨场景镜头只在过渡期间存在，实际比赛镜头继续由转播机位驱动。
import { Color, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { DualPass } from '../render/dual-pass.js';
import { STADIUM_GRADE } from '../render/engine.js';
import { idleFrame } from './stadium-warm.js';

const { lerp, smoothstep } = MathUtils;
const top = new Vector3(0, 225, 70);
const center = new Vector3(0, 0, -4);
export const CITY_GRADE = { exposure: 1.12, bloom: [.3, .45, .83], vig: .8, contrast: 1.07, grain: 0, toe: .012, night: 1 };

export const stadiumMix = p => [smoothstep(p, .45, .58), smoothstep(p, .84, .97)];

export function createStadiumTransition(engine, city, stadium, landmark, low) {
  const { renderer } = engine;
  const camera = new PerspectiveCamera();
  const matchCamera = new PerspectiveCamera();
  const maskScene = new Scene();
  maskScene.add(landmark.maskDisk);
  const black = new MeshBasicMaterial({ color: 0x000000, fog: false, toneMapped: false });
  const target = new WebGLRenderTarget(1, 1);
  const clear = new Color(), size = new Vector2(), look = new Vector3();
  const pass = new DualPass(.5);
  const fade = document.createElement('div');
  fade.className = 'city-blackout';
  landmark.group.updateWorldMatrix(true, true);
  landmark.group.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh || Array.isArray(object.material) || object.material.transparent) return;
    const occluder = new Mesh(object.geometry, black);
    occluder.matrixAutoUpdate = false;
    occluder.matrix.copy(object.matrixWorld);
    maskScene.add(occluder);
  });

  function renderMask() {
    const previous = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(maskScene, camera);
    } finally {
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(previous);
    }
  }

  function sizeMask() {
    renderer.getDrawingBufferSize(size);
    target.setSize(Math.max(1, Math.floor(size.x / 2)), Math.max(1, Math.floor(size.y / 2)));
  }

  let warm, disposed = false;
  async function prewarm() {
    sizeMask();
    pass.setSize(size.x, size.y);
    const previous = renderer.getRenderTarget();
    camera.copy(city.camera);
    camera.position.copy(top);
    camera.near = stadium.camera.near;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    landmark.addPlayers(true);
    let compiled;
    try {
      renderer.setRenderTarget(pass.a);
      const cityReady = renderer.compileAsync(city.scene, camera);
      renderer.setRenderTarget(pass.b);
      compiled = Promise.all([cityReady, renderer.compileAsync(stadium.scene, stadium.camera)]);
    } finally {
      renderer.setRenderTarget(previous);
      landmark.addPlayers(false);
    }
    await compiled;
    if (engine.transitioning || disposed) return;
    // 分帧上传城市场景和比赛场景各自新进入视锥的资源。
    function draw(buffer, action) {
      const oldTarget = renderer.getRenderTarget();
      const counts = { ...renderer.info.render };
      try {
        renderer.setRenderTarget(buffer);
        action();
      } finally {
        renderer.setRenderTarget(oldTarget);
        Object.assign(renderer.info.render, counts);
      }
    }
    landmark.addPlayers(true);
    try {
      draw(pass.a, () => renderer.render(city.scene, camera));
    } finally {
      landmark.addPlayers(false);
    }
    await idleFrame();
    if (engine.transitioning || disposed) return;
    // 双场景混合起点从空中俯视，转播机位容易裁掉两侧看台和灯塔。
    matchCamera.copy(camera);
    matchCamera.far = stadium.camera.far;
    matchCamera.updateProjectionMatrix();
    draw(pass.b, () => renderer.render(stadium.scene, matchCamera));
    await idleFrame();
    if (engine.transitioning || disposed) return;
    draw(target, () => {
      pass.quad.render(renderer);
      renderMask();
    });
  }
  return {
    prewarm() {
      return low() ? Promise.resolve() : warm ??= prewarm().catch(error => { warm = null; throw error; });
    },
    start(from, to) {
      const entering = to === stadium;
      const started = performance.now();
      const fallback = low();
      const duration = fallback ? 560 : 3200;
      const cityPose = city.camera.clone();
      const cityLook = city.lookTarget().clone();
      let progress = 0, running = true;
      engine.transitioning = true;
      city.setTransition(true, !fallback);
      if (fallback) {
        document.body.append(fade);
        fade.style.opacity = 0;
      } else engine.setDual(pass);

      function finish() {
        if (!running) return;
        running = false;
        engine.transitioning = false;
        fade.remove();
        engine.setDual(null);
        engine.setView(to.scene, to.camera);
        landmark.addPlayers(false);
        landmark.glow(1);
        city.setTransition(false);
        engine.setGrade(entering ? STADIUM_GRADE : CITY_GRADE);
      }

      return {
        finish,
        progress: () => running ? { from: from.id, to: to.id, progress } : null,
        update(now) {
          if (!running) return;
          progress = MathUtils.clamp((now - started) / duration, 0, 1);
          if (progress === 1) { finish(); return; }
          if (fallback) {
            const ms = progress * duration;
            const scene = ms < 140 ? from : to;
            fade.style.opacity = Math.min(1, ms / 140, (duration - ms) / 220);
            engine.setView(scene.scene, scene.camera);
            engine.setGrade(scene === city ? CITY_GRADE : STADIUM_GRADE);
            return;
          }
          const p = entering ? progress : 1 - progress;
          landmark.addPlayers(p >= .33 && p < .97);
          const live = stadium.camera;
          camera.copy(cityPose);
          camera.aspect = live.aspect = renderer.domElement.clientWidth / Math.max(1, renderer.domElement.clientHeight);
          if (p <= .45) {
            const u = smoothstep(p, 0, .45);
            camera.position.lerpVectors(cityPose.position, top, u);
            camera.fov = lerp(cityPose.fov, live.fov, u);
            camera.near = lerp(cityPose.near, live.near, u);
            camera.lookAt(look.lerpVectors(cityLook, center, u));
          } else {
            const u = smoothstep(p, .45, 1);
            camera.position.lerpVectors(top, live.position, u);
            camera.fov = live.fov;
            camera.near = live.near;
            camera.lookAt(center);
            camera.quaternion.slerp(live.quaternion, u);
          }
          camera.updateProjectionMatrix();
          matchCamera.copy(camera);
          matchCamera.far = live.far;
          matchCamera.updateProjectionMatrix();
          const [inside, outside] = stadiumMix(p);
          pass.setViews(city.scene, camera, stadium.scene, matchCamera);
          if (inside > 0 && outside < 1) {
            sizeMask();
            renderMask();
            pass.setMix(inside, target.texture, outside);
          } else pass.setMix(inside);
          city.aimCamera(camera);
          landmark.glow(lerp(1, .35, smoothstep(p, .15, .5)));
          engine.lerpGrade(CITY_GRADE, STADIUM_GRADE, smoothstep(p, .45, .97));
          engine.grade.uniforms.flash.value = 0;
        },
      };
    },
    dispose() {
      disposed = true;
      pass.dispose();
      target.dispose();
      black.dispose();
    },
  };
}
