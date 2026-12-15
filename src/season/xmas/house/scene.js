import * as THREE from 'three';
import { createStations, treeBase } from './stations.js';
import { createCat } from './cat.js';
import { parts, plane, radialTexture } from './room-parts.js';
import { furniture } from './room-furniture.js';
import { hearth } from './room-hearth.js';
import { windowView } from './room-window.js';
import { createRadioModel } from './radio.js';

function lighting(root) {
  const sky = new THREE.HemisphereLight(0xffdfbc, 0xb88670, 1.24);
  const windowLight = new THREE.DirectionalLight(0xadc8ff, .74);
  windowLight.position.set(2.4, 3.3, -3.3);
  root.add(sky, windowLight);
  function point(color, x, y, z, intensity, distance) {
    const light = new THREE.PointLight(color, intensity, distance, 1.65);
    light.position.set(x, y, z);
    root.add(light);
    return light;
  }
  const fire = point(0xff8a33, -.51, .67, -1.82, 1.43, 4.3);
  const lamp = point(0xffc37a, -1.76, 1.82, -.961, 3.6, 7);
  const low = point(0xffc374, 1.32, .681, -.522, 0, 3.1);
  const high = point(0xffdea5, 1.44, 1.615, -1.11, 0, 3.2);
  return (dt, now, { morning, heat, lit, dim }) => {
    const blend = 1 - Math.exp(-dt * 4.5);
    sky.color.set(morning ? 0xcfe0f5 : 0xffe0be);
    sky.intensity += ((morning ? 2.05 : dim ? .521 : 1.21) - sky.intensity) * blend;
    windowLight.intensity = morning ? 2.18 : .68;
    lamp.intensity += ((dim ? 0 : morning ? 1.79 : 3.6) - lamp.intensity) * blend;
    fire.intensity = (1.04 + heat * .52 + .062 * Math.sin(now * .007) + .032 * Math.sin(now * .011)) * (morning ? .6 : 1);
    low.intensity += ((lit ? .54 : 0) - low.intensity) * blend;
    high.intensity = low.intensity * .71;
  };
}

export function createRoom({ scene, camera, windowTexture, fireTexture, radioEnabled = false }) {
  const root = new THREE.Group(), treeRoot = new THREE.Group();
  root.name = 'christmas-parlour';
  treeRoot.name = 'house-tree';
  treeRoot.position.fromArray(treeBase);
  root.add(treeRoot);
  scene.add(root);
  const radial = radialTexture(), solids = parts(root);
  const updateWindow = windowView(root, solids, windowTexture);
  const updateHearth = hearth(root, solids, fireTexture, radial);
  furniture(solids);
  const shades = solids.bake();
  const radio = radioEnabled ? createRadioModel(root) : null;
  const cat = createCat(root), cameras = createStations(camera), updateLights = lighting(root);
  // 柔边接触阴影避免炉火每帧重绘六张阴影贴图。
  for (const [x, z, w, d] of [[.262, -.955, 1.03, .719], [1.35, -1.32, 2.35, 1.92],
    [-1.55, .164, 1.672, 2.04], [-2.94, .271, 2.66, 3.25], [3.07, .321, 2.17, 2.23],
    [-.51, -2.01, 3.26, 1.423], [2.89, -2.27, 2.341, 1.655], [-2.92, -2.03, 2.42, 1.811]]) {
    const patch = plane(root, radial, x, .029, z, w, d, {
      color: 0x220d0a, transparent: true, opacity: .58, depthWrite: false,
    });
    patch.rotation.x = -Math.PI / 2;
  }

  function update(dt, now, options = {}) {
    const { lit, dim, lift, heat = .64, morning, pickle } = options;
    cameras.update(dt, now, lift);
    cat.update(dt, now);
    updateWindow(now, morning, lit, options.eve);
    updateHearth(heat, pickle);
    updateLights(dt, now, { morning, heat, lit, dim });
    shades.color.setScalar(dim ? .26 : morning ? .65 : 1.52);
    radio?.update(dt, options.radioPlaying);
  }
  update(0, 0);
  root.updateMatrixWorld(true);

  function dispose() {
    // 树木、城市渲染目标和炉火画布由各自模块回收。
    treeRoot.removeFromParent();
    root.removeFromParent();
    const resources = new Set([radial]);
    root.traverse(node => {
      if (node.geometry) resources.add(node.geometry);
      if (node.material) resources.add(node.material);
      if (node.isInstancedMesh) resources.add(node);
    });
    for (const item of resources) item.dispose();
  }
  return { treeRoot, cat, radioModel: radio?.model, station: cameras.station, pick: cameras.pick, update, paw: cat.paw, nod: cat.nod, dispose };
}
