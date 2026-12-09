import * as THREE from 'three';
import { mediaUrls } from '../../cinema/catalog.js';
import { characterCanvas, posterCanvas } from '../../cinema/poster.js';
import { lightPool } from '../../world/kit.js';
import { batch, disposeMarket, instance, mesh, sign, surface } from '../market-scene.js';
import { lang, t } from '../../world/i18n-city.js';

const grade = { exposure: 1.13, bloom: [.28, .42, .8], vig: .44, contrast: 1.01, grain: .009 };

export function createCinemaScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#171c22');
  const camera = new THREE.PerspectiveCamera(43, 1, .1, 65);
  const cube = new THREE.BoxGeometry();
  const plane = new THREE.PlaneGeometry();
  const box = (mat, x, y, z, w, h, d) => mesh(scene, cube, mat, x, y, z, w, h, d);
  const flat = (mat, x, y, z, w, h) => mesh(scene, plane, mat, x, y, z, w, h);
  const wall = surface('#344047'), ceiling = surface('#3b3942', { emissive: '#30282e', emissiveIntensity: .55 }), wood = surface('#715347');
  const floor = surface('#41353b'), stage = surface('#5d453d'), chalk = surface('#1d362e'), trim = surface('#212a2d');
  const fabric = surface('#612e45'), cushion = surface('#813a53'), metal = surface('#24262e');
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffe1ad' });
  const pink = new THREE.MeshBasicMaterial({ color: '#a85c7d' });
  const light = new THREE.DirectionalLight('#ffce9c', 1.65);
  light.position.set(-6, 9, 8);
  scene.add(new THREE.HemisphereLight('#c3d7dd', '#59424c', 1.6), light);

  box(floor, 0, -.12, 2.4, 25, .24, 27);
  box(ceiling, 0, 6.4, 1, 25, .24, 23);
  box(wall, 0, 3, -7.2, 24, 6, .3);
  box(wall, -11.9, 3, 1.6, .25, 6, 19);
  box(wall, 11.9, 3, 1.6, .25, 6, 19);
  box(stage, 0, .16, -5.3, 21, .32, 3.8);
  box(wood, 0, .16, -3.38, 21, .13, .09);
  box(wood, 0, 3.18, -6.92, 17.4, 4.42, .2);
  box(chalk, 0, 3.18, -6.79, 16.98, 4.06, .12);
  box(wood, 0, 1.09, -6.62, 17.2, .13, .3);
  box(trim, 0, 3.32, -6.56, 7.74, 4.43, .13);
  box(wood, 0, 5.58, -6.52, 8.03, .16, .3);
  box(pink, 0, 5.54, -6.34, 7.32, .023, .04);
  const projection = new THREE.MeshBasicMaterial({ color: '#b6c9ba' });
  flat(projection, 0, 3.32, -6.46, 7.5, 7.5 * 9 / 16);
  const frame = sign(scene, 3.02, .48, 0, .74, -6.57, { aspectCorrect: true, fill: '#2c2428', ink: '#ffd7ac', size: 125 });
  const left = sign(scene, 2.8, .47, -5.36, 1.39, -6.63, { aspectCorrect: true, fill: '#23352d', ink: '#b0e6d8', size: 120 });
  const right = sign(scene, 2.8, .47, 5.36, 1.39, -6.63, { aspectCorrect: true, fill: '#23352d', ink: '#b0e6d8', size: 120 });

  // 黑板两侧的木质吸音条和壁灯给教室留出暖色边光。
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) box(i % 3 ? wood : trim, side * (9.02 + .25 * i), 3.04, -6.95, .13, 4.8, .27);
    for (const z of [-4.2, 1.8, 8.2]) {
      box(wood, side * 11.69, 3.9, z, .25, .58, .7);
      box(lamp, side * 11.53, 3.9, z, .14, .36, .5);
    }
    box(wood, side * 5.36, .39, -5.7, 1.5, .16, 1);
    const model = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .08 });
    const role = side < 0 ? 'teacher' : 'student';
    void characterCanvas(role).then(canvas => {
      if (disposed) return;
      model.map = texture(canvas);
      model.needsUpdate = true;
      stand.scale.x = stand.scale.y * canvas.width / canvas.height;
      stand.visible = true;
    }).catch(error => console.warn('放映厅立牌绘制失败：', error));
    const height = side < 0 ? 2.78 : 2.5;
    const stand = flat(model, side * 5.36, .47 + height / 2, -5.72, height, height);
    stand.visible = false;
  }
  for (const z of [-4, 1.2, 6.6]) {
    box(trim, 0, 6.12, z, 15.5, .25, .42);
    for (const x of [-6.2, 0, 6.2]) {
      box(lamp, x, 5.97, z, 1.24, .075, .2);
      const pool = lightPool('#ffc08a', 3.1, .13);
      pool.position.set(x, .012, z);
      scene.add(pool);
    }
  }
  box(trim, 0, 5.68, 6.6, .72, .38, .62);
  flat(new THREE.MeshBasicMaterial({ color: '#91eddd', side: THREE.DoubleSide }), 0, 5.7, 6.28, .24, .15);
  box(surface('#442637'), 0, .018, 3.3, 1.45, .035, 13.35);
  for (const x of [-.69, .69]) box(pink, x, .038, 3.3, .027, .01, 13.35);

  // 座椅按部件合批，保留织物、靠背、扶手和金属脚的轮廓。
  const bases = batch(scene, cube, metal, 36);
  const backs = batch(scene, cube, fabric, 36);
  const seats = batch(scene, cube, cushion, 36);
  let index = 0;
  for (const z of [-1.25, 1.45, 4.15, 6.85]) {
    for (const x of [-5.88, -4.52, -3.16, -1.8, 1.8, 3.16, 4.52, 5.88]) {
      instance(bases, index, x, .32, z, .76, .64, .74);
      instance(backs, index, x, 1.02, z + .4, 1.13, 1.04, .21, undefined, 0, 0);
      instance(seats, index, x, .63, z, 1.09, .25, .87);
      index++;
    }
  }

  let disposed = false, selected, aspect;
  function texture(canvas) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  return {
    scene, camera, grade,
    update() {
      if (aspect === camera.aspect) return;
      aspect = camera.aspect;
      const compact = innerWidth <= 760;
      camera.fov = compact ? 57 : 43;
      camera.position.set(0, compact ? 4.65 : 4.05, 12.15);
      camera.lookAt(0, compact ? 2.15 : 3.12, -5.2);
      const shift = compact ? 0 : .34;
      camera.filmOffset = shift * camera.getFilmWidth() * aspect * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.updateProjectionMatrix();
    },
    localize() {
      frame.paint(t('cityPlace_cinema'));
      left.paint(lang() === 'zh' ? 'U 老师' : 'Prof. U');
      right.paint(lang() === 'zh' ? '小 402' : '402');
    },
    select(ep) {
      selected = ep;
      void posterCanvas(ep).then(canvas => {
        if (disposed || selected !== ep) return;
        function project(source) {
          projection.map?.dispose();
          projection.map = texture(source);
          projection.color.set('#ffffff');
          projection.needsUpdate = true;
        }
        project(canvas);
        const cover = mediaUrls(ep)?.poster;
        if (!cover) return;
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = cover;
        void image.decode().then(() => {
          if (disposed || selected !== ep) return;
          const poster = document.createElement('canvas');
          poster.width = canvas.width;
          poster.height = canvas.height;
          poster.getContext('2d').drawImage(image, 0, 0, poster.width, poster.height);
          project(poster);
        }, () => {});
      });
    },
    dispose() { disposed = true; disposeMarket(scene); },
  };
}
