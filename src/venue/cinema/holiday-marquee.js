import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { adventMarquee } from '../../cinema/advent.js';

export function mountHolidayMarquee({ group, engine, camera, scene, date }) {
  const root = new THREE.Group();
  root.name = 'xmas-cinema-marquee';
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 108;
  const brush = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // 跑马灯固定在大堂外墙上方，给原有片名和入口花环留出视线。
  root.position.set(0, 17, 23.65);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(36.8, 3.9),
    new THREE.MeshBasicMaterial({ map: texture }));
  root.add(board);
  const lampShape = new THREE.IcosahedronGeometry(.12, 0);
  const lights = ['#ffcc86', '#eab081', '#a88360'].map(color => new THREE.MeshBasicMaterial({ color }));
  for (let lane = 0; lane < 3; lane++) {
    const bulbs = new THREE.InstancedMesh(lampShape, lights[lane], lane === 0 ? 24 : 22);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 11; i++) {
      const x = ((i * 3 + lane) / 32 - .5) * 35.8;
      bulbs.setMatrixAt(i * 2, matrix.makeTranslation(x, 1.73, .08));
      bulbs.setMatrixAt(i * 2 + 1, matrix.makeTranslation(x, -1.73, .08));
    }
    if (lane === 0) {
      bulbs.setMatrixAt(22, matrix.makeTranslation(-18, 0, .08));
      bulbs.setMatrixAt(23, matrix.makeTranslation(18, 0, .08));
    }
    root.add(bulbs);
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let day = date, disposed = false, oldTick, painted;
  function paint() {
    const episode = adventMarquee(day), language = lang();
    const key = language + ':' + (episode?.slug ?? '');
    if (key === painted) return;
    painted = key;
    const zh = language === 'zh';
    brush.fillStyle = '#382225';
    brush.fillRect(0, 0, canvas.width, canvas.height);
    brush.strokeStyle = '#d5a370';
    brush.lineWidth = 2;
    brush.strokeRect(10, 7, 1004, 94);
    brush.fillStyle = '#eed4a9';
    brush.textAlign = 'center';
    brush.font = episode ? '25px Georgia, serif' : '45px Georgia, serif';
    const heading = episode
      ? (zh ? `今日降临放映 · 第 ${episode.number} 集` : `ADVENT · NOW SHOWING · EP. ${episode.number}`)
      : (zh ? '降临放映' : 'ADVENT SCREENINGS');
    brush.fillText(heading, 512, episode ? 37 : 70, 930);
    if (episode) {
      brush.font = '40px Georgia, serif';
      brush.fillText(episode.title[language], 512, 84, 940);
    }
    texture.needsUpdate = true;
  }
  paint();
  const off = bus.on('lang', paint);
  const { renderer, sceneTarget } = engine;
  const target = renderer.getRenderTarget();
  let compilation;
  try {
    renderer.setRenderTarget(sceneTarget);
    compilation = renderer.compileAsync(root, camera, scene);
  } finally { renderer.setRenderTarget(target); }
  const ready = compilation.then(() => {
    if (!disposed) { renderer.initTexture(texture); group.add(root); }
  }).catch(error => { if (!disposed) console.warn('节日门头预热失败：', error); });
  return {
    date(next) { day = next; paint(); },
    update(now) {
      const tick = motion.matches ? 0 : Math.floor(now / 280);
      if (tick === oldTick) return;
      oldTick = tick;
      lights.forEach((material, i) => material.color.set('#ffbf86').multiplyScalar((i + tick) % 3 === 0 ? 1 : .55));
    },
    dispose() {
      disposed = true;
      off();
      root.removeFromParent();
      void ready.then(() => {
        lights.forEach(material => material.dispose());
        root.children.slice(1).forEach(mesh => mesh.dispose());
        lampShape.dispose();
        board.geometry.dispose();
        board.material.dispose();
        texture.dispose();
      });
    },
  };
}
