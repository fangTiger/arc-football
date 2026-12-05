// 五个待开放场所共享一间检修大厅，施工牌由场所配置提供。
import * as THREE from 'three';
import { t } from '../world/i18n-city.js';
import { rng } from '../render/textures.js';
import { addInteriorLights, canvasTexture, createGlow, createWorker, VENUE_GRADE } from './scene-kit.js';

export function constructionLines(id, sign, translate = t) {
  return [translate('cityConstruction'), translate('cityPlace_' + id), translate(sign.dataKey), translate('venueOpens', { n: sign.phase })];
}

function paintBoard(ctx, w, h, [status, title, subject, opens]) {
  ctx.fillStyle = '#15212a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#55616a';
  ctx.lineWidth = 4;
  ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.fillStyle = '#e6af53';
  ctx.fillRect(16, 16, w - 32, 14);
  ctx.textBaseline = 'middle';
  const text = (value, y, color, size, weight) => {
    ctx.font = weight + ' ' + size + 'px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(value, 65, y, w - 130);
  };
  text(status, 80, '#f2bc62', 34, 700);
  text(title, 186, '#eef3f4', 102, 750);
  text(subject, 312, '#d6dde1', 49, 500);
  text(opens, 413, '#f2bc62', 48, 700);
  ctx.fillStyle = '#55616a';
  ctx.fillRect(65, 251, w - 130, 2);
  ctx.fillRect(65, 369, w - 130, 2);
}

function floorTexture() {
  const random = rng(715);
  const { texture } = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6a6b69';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = random() > .5 ? 'rgba(24,28,28,0.14)' : 'rgba(200,196,183,0.13)';
      ctx.fillRect(random() * w, random() * h, 1.8, 1.1);
    }
    for (let i = 0; i < 14; i++) {
      const x = random() * w, y = random() * h, r = 12 + random() * 25;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
      stain.addColorStop(0, 'rgba(29,26,24,0.23)');
      stain.addColorStop(1, 'rgba(29,26,24,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = '#4c4e4f';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, 0, 2, h);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  return texture;
}

function hazardTexture() {
  const { texture } = canvasTexture(64, 32, (ctx, w, h) => {
    ctx.fillStyle = '#302b25';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bd8531';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(32, h);
    ctx.lineTo(64, 0);
    ctx.lineTo(32, 0);
    ctx.fill();
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(5, 1);
  return texture;
}

export function createInterior({ id, sign }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#12181e');
  scene.fog = new THREE.FogExp2('#151c22', .026);
  const camera = new THREE.PerspectiveCamera(40, 1, .08, 85);
  camera.position.set(5.9, 3.7, 12.9);
  camera.lookAt(.05, 2.2, -3.25);
  addInteriorLights(scene);
  const bounce = new THREE.DirectionalLight(0xa1b5c0, .65);
  bounce.position.set(-7, -.3, 8);
  scene.add(bounce);

  const material = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .79, ...options });
  const concrete = material('#b8b6ae', { map: floorTexture() });
  const wall = material('#5a6164');
  const ceiling = material('#46474a');
  const panel = material('#454e54', { metalness: .26 });
  const steel = material('#313b43', { metalness: .25 });
  const wood = material('#604e38');
  const copper = material('#776245', { metalness: .28 });
  const yellow = material('#c59037');
  const hazard = material('#ffffff', { map: hazardTexture() });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe0b5).multiplyScalar(2) });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const plate = new THREE.PlaneGeometry(1, 1);
  function box(w, h, d, mat, x, y, z, cast = false) {
    const mesh = new THREE.Mesh(cube, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  function plane(w, h, mat, x, y, z) {
    const mesh = new THREE.Mesh(plate, mat);
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  plane(32, 32, concrete, 0, 0, -2).rotation.x = -Math.PI / 2;
  box(32, 8.2, .38, wall, 0, 4.1, -16.5);
  box(.3, 8.2, 31, wall, -15, 4.1, -1);
  box(.3, 8.2, 31, panel, 15, 4.1, -1);
  box(31, .35, 32, ceiling, 0, 8.1, -1);
  for (let x = -14; x <= 14; x += 4) {
    box(3.9, 4.65, .1, panel, x + 2, 3.98, -16.19);
    box(.28, 7.9, .35, steel, x, 3.95, -15.98);
  }
  for (const z of [-15, -9, -3, 3]) {
    box(30, .45, .43, steel, 0, 7.5, z);
    box(30, .12, .13, copper, 0, 6.95, z);
    for (const x of [-10, 0, 10]) box(7.1, .11, .13, steel, x, 7.12, z).rotation.z = .13;
  }
  for (const x of [-9, 8]) {
    box(.38, 7.35, .45, steel, x, 3.7, -9.35, true);
    box(.76, .2, .65, concrete, x, .1, -9.35);
  }

  // 围挡后方保留纵深，钢板接缝和顶部拦杆限定施工区域。
  for (const x of [-7.25, -4.35, 4.35, 7.25]) {
    box(2.83, 1.18, .085, panel, x, .78, -3.65, true);
    plane(2.82, .24, hazard, x, 1.19, -3.6);
    for (const offset of [-1.41, 1.41]) {
      box(.085, 1.48, .11, steel, x + offset, .74, -3.55);
      box(.28, .13, .58, steel, x + offset, .074, -3.47);
    }
  }
  for (const x of [-1.6, 0, 1.6]) box(.045, .015, 1.08, yellow, x, .012, -.2);

  // 背板是低亮度灯箱，字色和开放期次可以单独重绘。
  const board = canvasTexture(1024, 512);
  const localize = () => board.redraw((ctx, w, h) => paintBoard(ctx, w, h, constructionLines(id, sign)));
  localize();
  box(6.17, 3.1, .24, steel, .1, 2.9, -5.52);
  plane(6.03, 3.015, new THREE.MeshBasicMaterial({ map: board.texture }), .1, 2.9, -5.385);
  for (const x of [-2.5, 2.7]) {
    box(.125, 1.45, .2, steel, x, .725, -5.55, true);
    box(.52, .11, .74, steel, x, .055, -5.54);
  }

  // 工作灯以点状高光为主，暖光落在混凝土和工装上。
  function workLamp(x, y, z, tx, ty, tz, power, shadows) {
    const frame = box(.58, .29, .22, steel, x, y, z);
    frame.lookAt(tx, ty, tz);
    const emitter = new THREE.Mesh(plate, light);
    emitter.scale.set(.49, .21, 1);
    // 灯体经过尺寸缩放，灯面跟随朝向并保持自身比例。
    emitter.position.copy(frame.localToWorld(new THREE.Vector3(0, 0, .52)));
    emitter.quaternion.copy(frame.quaternion);
    scene.add(emitter);
    const glow = createGlow('#fbd0a4', { size: 1.25, opacity: .26 });
    glow.position.copy(emitter.position);
    scene.add(glow);
    const spot = new THREE.SpotLight(0xffca90, power, 30, .65, .64, 2);
    spot.position.set(x, y, z);
    spot.target.position.set(tx, ty, tz);
    spot.castShadow = shadows;
    if (shadows) {
      spot.shadow.mapSize.set(512, 512);
      spot.shadow.bias = -.0006;
      spot.shadow.normalBias = .045;
      spot.shadow.camera.far = 23;
    }
    scene.add(spot, spot.target);
  }
  for (const [x, z] of [[-4.9, .9], [5.35, -1.23]]) {
    box(.09, 2.95, .09, yellow, x, 1.475, z);
    for (const angle of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
      box(.77, .08, .075, yellow, x + .29 * Math.cos(angle), .1, z - .29 * Math.sin(angle)).rotation.y = angle;
    }
    workLamp(x, 3.01, z, x < 0 ? -1.7 : 1.9, .5, -1.5, x < 0 ? 66 : 47, x < 0);
  }
  workLamp(-4.8, 6.7, -10.2, 1, 1, -15.3, 135, false);
  workLamp(5.8, 6.7, -10.2, 3, 0, -13.5, 100, false);

  const bin = new THREE.CylinderGeometry(.41, .39, .91, 14);
  for (const [x, z] of [[-6.2, -2.15], [-7.17, -2.52], [6.6, -2.22]]) {
    const drum = new THREE.Mesh(bin, copper);
    drum.position.set(x, .48, z);
    drum.castShadow = drum.receiveShadow = true;
    scene.add(drum);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.406, .022, 5, 14), steel);
    band.rotation.x = Math.PI / 2;
    band.position.set(x, .69, z);
    scene.add(band);
  }

  for (const x of [-8, 7.7]) {
    box(1.62, .11, 1.35, wood, x, .115, -1.36);
    box(1.44, .82, 1.18, wood, x, .58, -1.37, true);
    for (const offset of [-.61, .61]) box(.078, .84, 1.2, copper, x + offset, .58, -1.36);
  }

  const workers = [
    createWorker({ clothing: '#bb5c32', helmet: '#f3bf56', seed: 13 }),
    createWorker({ clothing: '#536975', helmet: '#dbded6', seed: 49 }),
  ];
  workers[0].root.position.set(-2.18, 0, -1.67);
  workers[0].root.rotation.y = -.21;
  workers[1].root.position.set(2.24, 0, -1.83);
  workers[1].root.rotation.y = -2.32;
  for (const worker of workers) {
    scene.add(worker.root);
    worker.update(.1, 0, 0);
  }
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let framing;
  function update(dt, now) {
    const aspect = globalThis.innerWidth / Math.max(1, globalThis.innerHeight);
    if (Number.isFinite(aspect) && aspect !== framing) {
      framing = camera.aspect = aspect;
      camera.fov = aspect < .8 ? 60 : 40;
      if (aspect < .8) {
        camera.position.set(2, 4.05, 13.3);
        camera.lookAt(.05, 2.4, -3.6);
      } else {
        camera.position.set(5.9, 3.7, 12.9);
        camera.lookAt(.05, 2.2, -3.25);
      }
      camera.updateProjectionMatrix();
    }
    if (reduced) return;
    workers.forEach((worker, i) => worker.update(Math.min(dt, .08), now / 1000, 0, {
      ballYaw: Math.sin(now / 1700 + i * 2.5) * .27,
    }));
  }

  function dispose() {
    const resources = new Set();
    scene.traverse(node => {
      if (node.geometry) resources.add(node.geometry);
      if (node.material) {
        resources.add(node.material);
        if (node.material.map) resources.add(node.material.map);
      }
      if (node.shadow) node.shadow.dispose();
    });
    for (const resource of resources) resource.dispose();
    scene.clear();
  }
  return { scene, camera, grade: VENUE_GRADE, update, dispose, localize };
}
