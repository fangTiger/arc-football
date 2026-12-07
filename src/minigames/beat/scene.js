import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getEngine } from '../../render/engine.js';
import { canvasTexture, createGlow } from '../../venue/scene-kit.js';
import { BPM, LEAD_IN } from './chart.js';
import { buildCityscape, createBatch, glowTexture, HIT_Z, laneX, LANE_COLORS, SPEED, unitMesh, whaleSilhouette } from './cityscape.js';

const VISIBLE_SECONDS = 4.2;
const BEAT = 60 / BPM;
const TRACK_LENGTH = 162;
const CAPACITY = 40;
const CODES = ['D', 'F', 'J', 'K'];
const releasedStats = { calls: 0, triangles: 0, geometries: 0, textures: 0, released: true };

function glassTexture() {
  return canvasTexture(128, 512, (ctx, w, h) => {
    const shine = ctx.createLinearGradient(0, 0, w, 0);
    for (const [at, color] of [[0, '#252941'], [.09, '#191d33'], [.54, '#151c2e'], [.63, '#2c2e49'],
      [.66, '#21263d'], [.84, '#182035'], [1, '#262c45']]) shine.addColorStop(at, color);
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, w, h);
    const reflection = ctx.createLinearGradient(0, 0, 0, h);
    reflection.addColorStop(0, '#475db333');
    reflection.addColorStop(.72, '#141a2d00');
    reflection.addColorStop(1, '#0a122451');
    ctx.fillStyle = reflection;
    ctx.fillRect(0, 0, w, h);
  }).texture;
}

function railTexture() {
  return canvasTexture(64, 1, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, '#ffffff00');
    gradient.addColorStop(.5, '#fff');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }).texture;
}

function keyTexture(letter, tint) {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#101829';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 106px system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#07111e';
    ctx.lineWidth = 9;
    ctx.strokeText(letter, w / 2, h * .52);
    ctx.fillStyle = '#f4f8ff';
    ctx.fillText(letter, w / 2, h * .52);
  }).texture;
}

export function createBeatScene(container) {
  const quality = getEngine().stats().quality;
  const high = quality === 'high', low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ antialias: high, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.domElement.className = 'beat-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(39, 1, .1, 260);
  // 远处的蓝紫楼层与天空底色过渡，轨道与灯光也沿同一雾层衰减。
  scene.fog = new THREE.Fog('#514b73', 20, 229);
  const box = new THREE.BoxGeometry();
  const plane = new THREE.PlaneGeometry();
  const ground = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
  const rounded = new RoundedBoxGeometry(1, 1, 1, high ? 2 : 1, .17);
  const ring = !low && new THREE.RingGeometry(.83, 1, high ? 36 : 24).rotateX(-Math.PI / 2);
  const city = buildCityscape(scene, box, plane, quality);
  scene.add(new THREE.HemisphereLight('#c6d6ff', '#483c58', 1.66));
  const keyLight = new THREE.DirectionalLight('#ffe4c7', 1.65);
  keyLight.position.set(-6, 8, 6);
  scene.add(keyLight);
  unitMesh(scene, ground, '#131829', 0, -.12, -104, 460, 1, 255);
  unitMesh(scene, ground, '#c8d9ee', 0, .023, HIT_Z, 10.06, 1, .075);
  const additive = {
    transparent: true,
    depthWrite: false,
    blending: low ? THREE.NormalBlending : THREE.AdditiveBlending,
    onBeforeCompile(shader) {
      // 地面光带随距离失去透过率，避免叠色后在远端亮成一条实线。
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
        '#include <fog_fragment>\n#ifdef USE_FOG\n gl_FragColor.a *= 1.0 - fogFactor;\n#endif');
    },
  };
  const glowMap = !low && glowTexture();
  const beamMap = !low && glowTexture(true);
  const railMap = !low && railTexture();
  const glass = glassTexture();
  const glassMaterial = new THREE.MeshBasicMaterial({ map: glass });
  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  const impacts = new Float64Array(4).fill(-Infinity);
  const activeHolds = new Uint8Array(4);
  const keys = [], labels = [], rings = [], beams = [];
  const trackCenter = 8 - TRACK_LENGTH / 2;
  for (const [lane, tint] of LANE_COLORS.entries()) {
    const x = laneX(lane);
    const rail = new THREE.Mesh(ground, glassMaterial);
    rail.position.set(x, -.041, trackCenter);
    rail.scale.set(2.39, 1, TRACK_LENGTH);
    scene.add(rail);
    // 每条轨道保留各自颜色的边缘，双线之间的缝在远处自然收拢。
    for (const side of [-1, 1]) {
      unitMesh(scene, ground, tint, x + side * 1.19, .002, trackCenter, .032, 1, TRACK_LENGTH);
      if (!low) unitMesh(scene, ground, tint, x + side * 1.17, .007, trackCenter, .30, 1, TRACK_LENGTH,
        { ...additive, map: railMap, opacity: .33 });
    }
    keys.push(unitMesh(scene, rounded, tint, x, .065, HIT_Z, 2.10, .15, 1.34));
    labels.push(unitMesh(scene, ground, '#fff', x, .145, HIT_Z, 1.9, 1, 1.16, { map: keyTexture(CODES[lane], tint) }));
    if (!low) {
      rings.push(unitMesh(scene, ring, tint, x, .172, HIT_Z, 1, 1, 1, { ...additive, opacity: 0 }));
      beams.push(unitMesh(scene, plane, tint, x, 1.17, HIT_Z, 1.64, 2, 1, { ...additive, map: beamMap }));
    }
  }

  const batch = (geometry, material) => createBatch(scene, geometry, material, CAPACITY, true);
  const beats = batch(ground, new THREE.MeshBasicMaterial({ ...additive, opacity: .58 }));
  const heads = batch(rounded, new THREE.MeshStandardMaterial({
    color: '#fff', emissive: '#8a91ae', emissiveIntensity: .28, roughness: .31, metalness: .14,
  }));
  const caps = batch(ground, new THREE.MeshBasicMaterial());
  const bands = batch(ground, new THREE.MeshBasicMaterial({ ...additive, opacity: .55 }));
  const bandCores = batch(ground, new THREE.MeshBasicMaterial({ ...additive, opacity: .69 }));
  const noteHalos = !low && batch(ground, new THREE.MeshBasicMaterial({ ...additive, opacity: .68, map: glowMap }));
  const whaleRings = batch(ring || new THREE.RingGeometry(.88, 1, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ ...additive, opacity: .89 }));
  const whaleArcs = !low && batch(new THREE.RingGeometry(.86, 1, 24, 1, 0, Math.PI * 1.44).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ ...additive, opacity: .68 }));
  const whale = unitMesh(scene, plane, '#fff', 0, 5, -81, 30, 12.2, 1, {
    map: whaleSilhouette(), transparent: true, opacity: .72, depthWrite: false, fog: false,
  });
  const trail = !low && createGlow('#afa5ff', { opacity: .2 });
  if (trail) {
    trail.scale.set(39, 4.7, 1);
    scene.add(trail);
  }
  const noteBatches = [heads, caps, bands, bandCores, noteHalos, whaleRings, whaleArcs].filter(Boolean);
  let noteCursor = 0, released = false;

  const sparkCount = low ? 0 : high ? 28 : 14;
  const sparkGeometry = new THREE.BufferGeometry();
  const sparks = new Float32Array(4 * sparkCount * 3);
  const sparkColors = new Float32Array(sparks.length);
  if (sparkCount) {
    sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparks, 3).setUsage(THREE.DynamicDrawUsage));
    sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3).setUsage(THREE.DynamicDrawUsage));
    const dots = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({
      ...additive, size: .12, map: glowMap, vertexColors: true,
    }));
    dots.frustumCulled = false;
    scene.add(dots);
  }

  let pixelRatio = 0, lastWidth = 0, lastHeight = 0;
  function resize() {
    const width = container.clientWidth || 1, height = container.clientHeight || 1;
    const ratio = Math.min(devicePixelRatio, high ? 1.5 : low ? 1 : 1.25);
    if (ratio === pixelRatio && width === lastWidth && height === lastHeight) return;
    pixelRatio = ratio;
    lastWidth = width;
    lastHeight = height;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const distance = Math.max(0, 1.06 / camera.aspect - 1);
    camera.position.set(0, 3.95 + distance * 2.7, 13.4 + distance * 10);
    camera.lookAt(0, .85, -13.1);
    camera.updateProjectionMatrix();
  }

  function instance(mesh, x, y, z, width, height, depth, tint, strength = 1, rotation = 0) {
    if (!mesh || mesh.count >= CAPACITY) return;
    dummy.position.set(x, y, z);
    dummy.scale.set(width, height, depth);
    dummy.rotation.y = rotation;
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, dummy.matrix);
    mesh.setColorAt(mesh.count, color.set(tint).multiplyScalar(strength));
    mesh.count++;
  }

  function upload(mesh) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function renderBeats(quarter) {
    beats.count = 0;
    const first = Math.ceil(quarter);
    const count = Math.ceil(TRACK_LENGTH / SPEED / BEAT);
    for (let i = 0; i < count; i++) {
      const phase = first + i;
      const strong = phase % 4 === 0;
      const z = HIT_Z - (phase - quarter) * SPEED * BEAT;
      if (z < 8 - TRACK_LENGTH) break;
      instance(beats, 0, .009, z, 9.69, 1, strong ? .102 : .056,
        strong ? '#c2afef' : '#7f97c9', strong ? .58 : .34);
    }
    upload(beats);
  }

  function renderNotes(time, notes, states, reduced) {
    for (const mesh of noteBatches) mesh.count = 0;
    activeHolds.fill(0);
    while (noteCursor < notes.length && notes[noteCursor].t + 2.2 < time) noteCursor++;
    let whaleTime = Infinity;
    for (let i = noteCursor; i < notes.length; i++) {
      const { id, t, lane, hold, whale: gold } = notes[i];
      if (t - time > VISIBLE_SECONDS) break;
      if (gold && t - time >= -.95) whaleTime = Math.min(whaleTime, t);
      if (states[id] === 2) continue;
      const held = states[id] === 1;
      const x = laneX(lane);
      const tint = gold ? '#ffc15e' : LANE_COLORS[lane];
      const z = HIT_Z - SPEED * (t - time);
      if (hold > 0) {
        const tail = z - SPEED * hold;
        const front = Math.min(z, HIT_Z);
        if (front > tail + .015) {
          const y = .047;
          const center = (front + tail) / 2;
          const length = front - tail;
          const width = gold ? 1.18 : .78;
          instance(bands, x, y, center, width, 1, length, tint, held ? 1.55 : .81);
          instance(bandCores, x, y + .01, center, width * .21, 1, length, tint, held ? 1.61 : 1.03);
          if (held) activeHolds[lane] = gold ? 2 : 1;
        }
      }
      if (held || z > HIT_Z + 4) continue;
      const approach = Math.max(0, 1 - Math.abs(t - time) * 2.9);
      const size = 1 + approach * .13;
      const width = (gold ? 2.14 : 1.62) * size;
      const depth = (gold ? 1.16 : .72) * size;
      const top = gold ? .55 : .37;
      instance(heads, x, top / 2, z, width, top, depth, tint, .93 + approach * .33);
      instance(caps, x, top + .002, z, width * .68, 1, depth * .38, tint, 1.45 + approach * .44);
      instance(noteHalos, x, .069, z, gold ? 4.48 : 3.26, 1, gold ? 5.6 : 3.04, tint, .87 + approach * .37);
      if (gold) {
        instance(whaleRings, x, .23, z, 1.38 * size, 1, 1.38 * size, '#ffdd95', 1.4);
        const turn = reduced ? .2 : time * 1.1;
        instance(whaleArcs, x, .18, z, 1.69 * size, 1, 1.69 * size, '#ffd379', 1.4, turn);
      }
    }
    for (const mesh of noteBatches) upload(mesh);
    whale.visible = Number.isFinite(whaleTime);
    if (trail) trail.visible = whale.visible;
    if (whale.visible) {
      const beginning = Math.max(-.1, whaleTime - VISIBLE_SECONDS);
      const progress = Math.max(0, (time - beginning) / (whaleTime + .95 - beginning));
      const x = 55 - progress * 110;
      // 侧影从顶部状态栏下方经过，留出画面中部给倒数和判定。
      const y = 5 + Math.sin(progress * Math.PI) * 2;
      const fade = Math.max(0, Math.min(1, progress * 6, (1 - progress) * 6));
      whale.position.set(x, y, -81);
      whale.rotation.z = -.04 + progress * .09;
      whale.material.opacity = (reduced ? .57 : .84) * fade;
      if (trail) {
        trail.position.set(x + 19.5, y - .5, -81.6);
        trail.material.opacity = .20 * fade;
      }
    }
    return whale.visible && time > whaleTime - 1.2;
  }

  function effects(time, pressed, reduced) {
    let offset = 0;
    for (let lane = 0; lane < 4; lane++) {
      const tint = activeHolds[lane] === 2 ? '#ffcb74' : LANE_COLORS[lane];
      const age = time - impacts[lane];
      const opacity = age >= 0 && age < .39 ? 1 - age / .39 : 0;
      const held = activeHolds[lane] && pressed?.[lane];
      keys[lane].material.color.set(tint).multiplyScalar(pressed?.[lane] ? 1.65 : .76);
      labels[lane].material.color.setScalar(pressed?.[lane] ? 1.25 : 1);
      if (low) continue;
      const halo = rings[lane], beam = beams[lane];
      halo.visible = opacity > 0;
      halo.material.opacity = opacity * (reduced ? .43 : .80);
      halo.scale.setScalar(.42 + 1.69 * (1 - opacity));
      beam.visible = opacity > 0 || held;
      const height = Math.max(held ? 1.13 : .05, .13 + (1 - opacity) * 2.2);
      beam.scale.y = height;
      beam.position.y = .15 + height / 2;
      beam.material.opacity = Math.max(opacity * .57, held ? .20 : 0) * (reduced ? .52 : 1);
      if (!opacity && !held) continue;
      color.set(tint);
      for (let j = 0; j < sparkCount; j++) {
        const angle = j * 2.39996;
        const life = held ? ((time * 1.8 + j * .618) % 1 + 1) % 1 * .42 : age;
        const spread = life * (.8 + j % 5 * .42);
        sparks[offset] = laneX(lane) + Math.cos(angle) * spread;
        sparks[offset + 1] = .18 + life * (1.3 + j % 7 * .56) - life * life * 2;
        sparks[offset + 2] = HIT_Z + Math.sin(angle) * spread;
        const energy = (1 - life / .43) * (reduced ? .64 : 1);
        sparkColors[offset++] = color.r * energy;
        sparkColors[offset++] = color.g * energy;
        sparkColors[offset++] = color.b * energy;
      }
    }
    if (low) return;
    sparkGeometry.setDrawRange(0, offset / 3);
    if (offset > 0) {
      sparkGeometry.attributes.position.needsUpdate = true;
      sparkGeometry.attributes.color.needsUpdate = true;
    }
  }

  return {
    reset() { noteCursor = 0; impacts.fill(-Infinity); },
    impact(lane, time) { impacts[lane] = time; },
    draw(time, notes, states, pressed, reduced) {
      resize();
      const quarter = (time - LEAD_IN) / BEAT;
      const fraction = quarter - Math.floor(quarter);
      const pulse = (1 - fraction) ** 2 * (Math.floor(quarter) % 4 === 0 ? 1 : .48);
      renderBeats(quarter);
      const approaching = renderNotes(time, notes, states, reduced);
      city.update(time, pulse, approaching, reduced);
      effects(time, pressed, reduced);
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
        if (object.geometry && !object.isSprite) geometries.add(object.geometry);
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
