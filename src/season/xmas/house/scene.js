import * as THREE from 'three';
import { createStations, treeBase } from './stations.js';
import { createCat } from './cat.js';
import { parts, plane, radialTexture } from './room-parts.js';
import { createRoomMaterials } from './room-materials.js';
import { furniture } from './room-furniture.js';
import { hearth } from './room-hearth.js';
import { windowView } from './room-window.js';
import { createRadioModel } from './radio.js';
import { treeLightTint } from './tree/fir.js';

function lighting(root, windowMask) {
  const sky = new THREE.HemisphereLight(0xaaaab8, 0x665964, .54);
  root.add(sky);
  function point(name, color, position, intensity, distance) {
    const light = new THREE.PointLight(color, intensity, distance);
    light.name = name;
    light.position.fromArray(position);
    root.add(light);
    return light;
  }
  function spot(name, color, position, target, intensity, distance, angle, penumbra = 1, shadow = false) {
    const light = new THREE.SpotLight(color, intensity, distance, THREE.MathUtils.degToRad(angle), penumbra);
    light.name = name;
    light.position.fromArray(position);
    light.target.position.fromArray(target);
    light.castShadow = shadow;
    if (shadow) {
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.camera.near = .045;
      light.shadow.bias = -.0004;
      light.shadow.normalBias = .02;
      light.shadow.autoUpdate = false;
    }
    root.add(light, light.target);
    return light;
  }
  const fire = spot('house-fire-light', 0xff8a3d, [-.51, .55, -2.15], [-.3, .2, 1.2], 9, 8, 36, 1, true);
  const fireFill = point('house-fire-fill', 0xff6a26, [-.51, .45, -2.35], 1.2, 1.6);
  const lamp = point('house-floor-lamp', 0xffc98a, [-1.953, 1.66, -1.403], 3.2, 5);
  const lampDown = spot('house-lamp-pool', 0xffc98a, [-1.953, 1.53, -1.403], [-1.95, 0, -1.26], 2, 3, 28);
  const low = point('house-tree-lights-low', 0xffc98a, [1.35, .75, -1.32], 0, 3);
  const high = point('house-tree-lights-high', 0xffc98a, [1.35, 1.55, -1.32], 0, 3);
  const moon = spot('house-window-light', 0x9cb2df, [2.6, 3, -4.4], [1, 0, -.4], 4.4, 10, 20, .6, true);
  moon.map = windowMask;
  const desk = spot('house-desk-lamp', 0xffcf8f, [3.40, 1.17, -2.39], [3.01, .78, -2.16], 0, 2, 30, .75);
  const shadows = [fire, moon], orange = new THREE.Color(0xff7a2e), gold = new THREE.Color(0xffab5c);
  let flicker = 0, previous, lastStyle;
  function invalidate() { for (const light of shadows) light.shadow.needsUpdate = true; }
  function update(dt, now, { morning, heat, lit, dim, banked, takenDown, station, style }) {
    const period = takenDown ? 2 : morning ? 1 : 0;
    if (period !== previous) {
      previous = period;
      moon.position.fromArray(period ? [3.4, 2.4, -4.6] : [2.6, 3, -4.4]);
      moon.target.position.fromArray(period ? [.2, 0, .9] : [1, 0, -.4]);
      invalidate();
    }
    const smooth = 1 - Math.exp(-dt * 4.5), t = now / 1000;
    const n = .55 * Math.sin(t * 5.65) + .30 * Math.sin(t * 14.45 + 1.7) + .15 * Math.sin(t * 32 + 4.1);
    flicker += (n - flicker) * (1 - Math.exp(-dt * 9));
    sky.color.set(period ? 0xcfe0f5 : dim ? 0x849bb8 : 0xaaaab8);
    sky.intensity += ((period ? .58 : dim ? .16 : .54) - sky.intensity) * smooth;
    moon.color.set(takenDown ? 0xf2e6d2 : morning ? 0xe6eef8 : 0x9cb2df);
    moon.intensity = period ? 30 : dim ? .6 : 8;
    lamp.intensity += ((dim ? 0 : morning ? 1.05 : 3.2) - lamp.intensity) * smooth;
    lampDown.intensity = lamp.intensity * .625;
    const fireLevel = period ? .4 : dim ? .27 : banked ? .25 : 1;
    fire.intensity = 9 * fireLevel * (1 + .10 * flicker) * (.75 + .5 * heat);
    if (banked) fire.color.set(0xc2410c);
    else fire.color.lerpColors(orange, gold, .5 + .5 * flicker);
    fireFill.intensity = 1.2 * fireLevel;
    low.intensity += ((lit ? .9 : 0) - low.intensity) * smooth;
    high.intensity = low.intensity * 2 / 3;
    if (style !== lastStyle) {
      lastStyle = style;
      low.color.copy(treeLightTint(style));
      high.color.copy(low.color);
    }
    desk.intensity += ((!period && !dim && station === 3 ? 1.4 : 0) - desk.intensity) * smooth;
  }
  return { update, invalidate, dispose() { for (const light of shadows) light.shadow.dispose(); } };
}

export function createRoom({ scene, camera, renderer, windowTexture, paintingPixels, radioEnabled = false }) {
  const root = new THREE.Group(), treeRoot = new THREE.Group();
  root.name = 'christmas-parlour';
  treeRoot.name = 'house-tree';
  treeRoot.position.fromArray(treeBase);
  root.add(treeRoot);
  scene.add(root);
  const materials = createRoomMaterials(renderer);
  const radial = radialTexture(), solids = parts(root, materials);
  const updateWindow = windowView(root, solids, windowTexture, materials, paintingPixels);
  const updateHearth = hearth(root, solids, materials);
  furniture(solids);
  solids.bake();
  const radio = radioEnabled ? createRadioModel(root, materials) : null;
  const cat = createCat(root, materials), cameras = createStations(camera), lights = lighting(root, materials.texture('gobo'));
  for (const [x, z, w, d] of [[1.35, -1.32, 2.05, 1.72], [-1.55, .16, 1.4, 1.55],
    [-2.94, .27, 2.5, 2.82], [2.55, .35, 1.65, 1.65], [-.51, -2.01, 3.26, 1.42],
    [2.89, -2.27, 2.34, 1.66], [-2.92, -2.03, 2.42, 1.81]]) {
    const patch = plane(root, radial, x, .029, z, w, d, {
      color: 0x221917, transparent: true, opacity: .35, depthWrite: false,
    });
    patch.rotation.x = -Math.PI / 2;
  }

  let shadowKey;
  function update(dt, now, options = {}) {
    const { lit, dim, lift, heat = .64, morning, pickle } = options;
    const arrived = cameras.update(dt, now, lift, options);
    cat.update(dt, now);
    updateWindow(now, morning, lit, options.eve);
    updateHearth(heat, pickle, now, options);
    lights.update(dt, now, { ...options, heat });
    const shade = materials.get('shade');
    shade.emissiveIntensity = dim ? .045 : morning ? .55 : 1.6;
    materials.get('glow').color.setRGB(2.5, 2.1, 1.65).multiplyScalar(dim ? .05 : morning ? .37 : 1);
    radio?.update(dt, options.radioPlaying);
    if (arrived || options.shadowKey !== shadowKey) {
      shadowKey = options.shadowKey;
      lights.invalidate();
    }
  }
  update(0, 0);
  root.updateMatrixWorld(true);

  function dispose() {
    treeRoot.removeFromParent();
    root.removeFromParent();
    lights.dispose();
    const resources = new Set([radial]);
    root.traverse(node => {
      if (node.geometry) resources.add(node.geometry);
      for (const material of [].concat(node.material ?? [])) {
        if (!materials.owns(material)) resources.add(material);
      }
      if (node.isInstancedMesh) resources.add(node);
    });
    for (const item of resources) item.dispose();
    materials.dispose();
  }
  return { treeRoot, cat, radioModel: radio?.model, materials, optics: cameras.opticsState, pointer: cameras.pointer,
    station: cameras.station, pick: cameras.pick, update, paw: cat.paw, nod: cat.nod, dispose };
}
