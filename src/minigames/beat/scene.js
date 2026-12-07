import * as THREE from 'three';
import { getEngine } from '../../render/engine.js';
import { buildCityscape, glowTexture, HIT_Z, laneX, LANE_COLORS, SPEED, unitMesh, whaleSilhouette } from './cityscape.js';

const VISIBLE_SECONDS = 3.8;
const CAPACITY = 40;
const SPARK_COUNT = 12;
const CODES = ['D', 'F', 'J', 'K'];
const releasedStats = { calls: 0, triangles: 0, geometries: 0, textures: 0, released: true };

export function createBeatScene(container) {
  const quality = getEngine().stats().quality;
  const low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.domElement.className = 'beat-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 165);
  scene.fog = new THREE.FogExp2('#3e3258', .012);
  const box = new THREE.BoxGeometry();
  const plane = new THREE.PlaneGeometry();
  const ring = new THREE.RingGeometry(.83, 1, 32).rotateX(-Math.PI / 2);
  const ground = plane.clone().rotateX(-Math.PI / 2);
  const windows = buildCityscape(scene, box, plane);
  scene.add(new THREE.HemisphereLight('#cedcff', '#665074', 1.5));
  unitMesh(scene, ground, '#181a32', 0, -.095, -50, 180, 1, 132, { fog: false });
  unitMesh(scene, box, '#a49ac1', 0, .012, HIT_Z, 10, .023, .08);
  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  const impacts = new Float64Array(4).fill(-Infinity);
  const keys = [];
  const rings = [];
  for (const [lane, tint] of LANE_COLORS.entries()) {
    const x = laneX(lane);
    unitMesh(scene, box, '#272440', x, -.05, -50, 2.24, .08, 106);
    unitMesh(scene, box, tint, x - 1.11, 0, -50, .035, .024, 106);
    unitMesh(scene, box, tint, x + 1.11, 0, -50, .035, .024, 106);
    unitMesh(scene, box, '#55516f', x, .002, -50, .012, .013, 106);
    if (!low) for (const side of [-1, 1]) {
      unitMesh(scene, ground, tint, x + side * 1.11, .013, -50, .13, 1, 106, {
        transparent: true, opacity: .17, depthWrite: false, blending: THREE.AdditiveBlending,
      });
    }
    keys.push(unitMesh(scene, box, tint, x, .065, HIT_Z, 1.97, .09, .64));
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1b2032';
    ctx.fillRect(2, 2, 92, 44);
    ctx.fillStyle = tint;
    ctx.font = '700 27px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(CODES[lane], 48, 33);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    unitMesh(scene, ground, '#fff', x, .118, HIT_Z, 1.84, 1, .57, { map, transparent: true });
    rings.push(unitMesh(scene, ring, tint, x, .16, HIT_Z, 1, 1, 1, {
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
  }

  function batch(geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const heads = batch(box, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#58546c', emissiveIntensity: .78 }));
  const bands = batch(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: .45, depthWrite: false }));
  const trim = batch(box, new THREE.MeshBasicMaterial({ color: '#ffd28a' }));
  const glow = !low && batch(ground, new THREE.MeshBasicMaterial({
    map: glowTexture(), transparent: true, opacity: .36, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const whale = unitMesh(scene, plane, '#aeb9dd', 0, 9, -66, 24, 8.25, 1, {
    map: whaleSilhouette(),
    transparent: true, opacity: .66, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  whale.visible = false;
  const batches = [heads, bands, trim, glow].filter(Boolean);
  let noteCursor = 0, released = false;

  const sparkGeometry = new THREE.BufferGeometry();
  const sparks = new Float32Array(4 * SPARK_COUNT * 3);
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparks, 3).setUsage(THREE.DynamicDrawUsage));
  const dots = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({
    size: .085, color: '#d2c7ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dots.visible = !low;
  dots.frustumCulled = false;
  scene.add(dots);

  let pixelRatio = 0;
  function resize() {
    const width = container.clientWidth || 1, height = container.clientHeight || 1;
    const ratio = Math.min(devicePixelRatio, quality === 'high' ? 1.5 : low ? 1 : 1.25);
    if (ratio === pixelRatio && Math.abs(renderer.domElement.width - width * ratio) < 1
      && Math.abs(renderer.domElement.height - height * ratio) < 1) return;
    pixelRatio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const distance = Math.max(0, 1.1 / camera.aspect - 1);
    camera.position.set(0, 5.1 + distance * 3.6, 13 + distance * 8);
    camera.lookAt(0, 1.45, -24);
    camera.updateProjectionMatrix();
  }

  function instance(mesh, lane, y, z, width, height, depth, tint) {
    if (!mesh || mesh.count >= CAPACITY) return;
    dummy.position.set(laneX(lane), y, z);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, dummy.matrix);
    if (tint) mesh.setColorAt(mesh.count, color.set(tint));
    mesh.count++;
  }

  function renderNotes(time, notes, states) {
    for (const mesh of batches) mesh.count = 0;
    while (noteCursor < notes.length && notes[noteCursor].t + 2.2 < time) noteCursor++;
    let approaching = Infinity;
    for (let i = noteCursor; i < notes.length; i++) {
      const { id, t, lane, hold, whale: gold } = notes[i];
      if (t - time > VISIBLE_SECONDS) break;
      if (states[id] === 2) continue;
      const tint = LANE_COLORS[lane];
      if (gold && t - time >= -.12) approaching = Math.min(approaching, t - time);
      const z = HIT_Z - SPEED * (t - time);
      if (hold > 0) {
        const tail = z - SPEED * hold;
        const front = Math.min(z, HIT_Z);
        if (front > tail) instance(bands, lane, .08, (front + tail) / 2, gold ? .93 : .60, .065, front - tail, tint);
      }
      if (states[id] === 1 || z > HIT_Z + 4) continue;
      if (gold) instance(trim, lane, .17, z, 2.13, .30, .88);
      instance(heads, lane, gold ? .33 : .19, z, gold ? 1.94 : 1.62, .24, gold ? .67 : .48, tint);
      instance(glow, lane, .038, z, 3.75, 1, 3.1, gold ? '#ffce93' : tint);
    }
    for (const mesh of batches) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    whale.visible = Number.isFinite(approaching);
    if (whale.visible) {
      const progress = 1 - approaching / VISIBLE_SECONDS;
      whale.position.set(48 - progress * 79, 12.4 + Math.sin(progress * Math.PI) * 2.4, -64);
      whale.rotation.z = .08 - progress * .16;
      whale.material.opacity = .72 * Math.min(1, progress * 6, (1.1 - progress) * 6);
    }
  }

  function effects(time, pressed) {
    let count = 0;
    for (let lane = 0; lane < 4; lane++) {
      keys[lane].scale.y = pressed?.[lane] ? .21 : .09;
      const age = time - impacts[lane];
      const opacity = age >= 0 && age < .42 ? 1 - age / .42 : 0;
      const halo = rings[lane];
      halo.visible = opacity > 0;
      halo.material.opacity = opacity * .72;
      halo.scale.setScalar(.4 + 1.7 * (1 - opacity));
      if (low || !opacity) continue;
      for (let j = 0; j < SPARK_COUNT; j++) {
        const angle = j * Math.PI * 2 / SPARK_COUNT;
        sparks[count++] = laneX(lane) + Math.cos(angle) * age * (2 + j % 3);
        sparks[count++] = .19 + age * (1 + j % 5) - age * age * 2;
        sparks[count++] = HIT_Z + Math.sin(angle) * age * (2 + j % 3);
      }
    }
    sparkGeometry.setDrawRange(0, count / 3);
    if (count > 0) sparkGeometry.attributes.position.needsUpdate = true;
  }

  return {
    reset() { noteCursor = 0; impacts.fill(-Infinity); },
    impact(lane, time) { impacts[lane] = time; },
    draw(time, notes, states, pressed, reduced) {
      resize();
      const quarter = Math.max(0, time) * 2;
      const pulse = (1 - quarter % 1) ** 2;
      windows.opacity = reduced ? .36 : .24 + pulse * (Math.floor(quarter) % 4 === 0 ? .46 : .26);
      renderNotes(time, notes, states);
      effects(time, pressed);
      renderer.render(scene, camera);
    },
    stats() {
      if (released) return { ...releasedStats };
      const { render: { calls, triangles }, memory: { geometries, textures } } = renderer.info;
      return { calls, triangles, geometries, textures };
    },
    dispose() {
      if (released) return;
      const geometries = new Set(), materials = new Set(), textures = new Set();
      scene.traverse(object => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) materials.add(object.material);
        if (object.material?.map) textures.add(object.material.map);
      });
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
      for (const geometry of geometries) geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      released = true;
    },
  };
}
