import {
  Color, GridHelper, InstancedMesh, Object3D, OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import {
  createCoinSoldierGeometry, createCoinSoldierMaterial, createUTeacher, createUTeacherBadge,
} from '../src/minigames/shared/u-teacher.js';

function startPreview() {
  document.querySelector('link[rel="icon"]').href = createUTeacherBadge().toDataURL();
  // 复用一个 WebGL 上下文，将每个机位的静帧复制到对应画布。
  const renderer = new WebGLRenderer({ antialias: true });
  const views = new Map();
  const cleanup = [];
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 40);

  function addView(id, model, eye, targetY, height, grid = false) {
    const scene = new Scene();
    scene.background = new Color('#101d32');
    scene.add(model);
    if (grid) {
      const floor = new GridHelper(16, 32, '#28435e', '#20324b');
      floor.position.y = -.012;
      scene.add(floor);
      cleanup.push(() => floor.dispose());
    }
    const canvas = document.getElementById(id);
    views.set(canvas, { scene, eye, targetY, height, context: canvas.getContext('2d') });
  }

  function addTeacher(id, eye, targetY, height, grid, { facing, turn = 0, mood = 'idle' } = {}) {
    const teacher = createUTeacher({ facing });
    teacher.group.rotation.y = turn;
    teacher.setMood(mood);
    addView(id, teacher.group, eye, targetY, height, grid);
    cleanup.push(teacher.dispose);
  }

  const chaseEye = [1.02, 3.78, -6];
  addTeacher('rear', chaseEye, 1.1, 3.25, true);
  addTeacher('turned', chaseEye, 1.1, 3.25, true, { turn: Math.PI });
  addTeacher('overhead', [0, 1.1 + 3 * Math.sqrt(3), 3], 1.1, 3.25, true, { facing: 'camera-up' });
  for (const mood of ['idle', 'happy', 'surprised', 'hurt']) {
    addTeacher(mood, [0, 1.5, 5], 1.16, 2.78, false, { mood });
  }

  const geometry = createCoinSoldierGeometry(), material = createCoinSoldierMaterial();
  const soldiers = new InstancedMesh(geometry, material, 12);
  const pose = new Object3D();
  for (let i = 0; i < soldiers.count; i++) {
    pose.position.set((i % 4 - 1.5) * 1.08, 0, (Math.floor(i / 4) - 1) * 1.02);
    pose.rotation.y = (i % 4 - 1.5) * .12;
    pose.updateMatrix();
    soldiers.setMatrixAt(i, pose.matrix);
  }
  addView('soldiers', soldiers, [2, 5, 7], .42, 3.55, true);
  cleanup.push(() => { soldiers.dispose(); geometry.dispose(); material.dispose(); });

  const observer = new ResizeObserver(entries => {
    const dpi = Math.min(window.devicePixelRatio, 2);
    for (const { target, contentRect } of entries) {
      if (!contentRect.width || !contentRect.height) continue;
      const { scene, eye, targetY, height, context } = views.get(target);
      const width = Math.round(contentRect.width * dpi);
      const pixelsHigh = Math.round(contentRect.height * dpi);
      target.width = width;
      target.height = pixelsHigh;
      const halfWidth = height * width / pixelsHigh / 2;
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.position.set(...eye);
      camera.lookAt(0, targetY, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(width, pixelsHigh, false);
      renderer.render(scene, camera);
      context.drawImage(renderer.domElement, 0, 0);
    }
  });
  for (const canvas of views.keys()) observer.observe(canvas);

  function release(event) {
    if (event.persisted) return;
    observer.disconnect();
    for (const dispose of cleanup) dispose();
    renderer.dispose();
  }
  window.addEventListener('pagehide', release);
}

try {
  startPreview();
} catch (error) {
  const notice = document.querySelector('[role="alert"]');
  notice.textContent = '无法渲染角色，请确认浏览器支持 WebGL。';
  notice.hidden = false;
  console.error(error);
}
