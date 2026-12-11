import * as THREE from 'three';
import { mediaUrls } from '../../cinema/catalog.js';
import { characterCanvas, posterCanvas } from '../../cinema/poster.js';
import { bake, lightPool } from '../../world/kit.js';
import { disposeMarket, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { lang } from '../../world/i18n-city.js';
import { addAudience, firstRow, rise, rows, tread } from './audience.js';

const grade = { exposure: 1.09, bloom: [.27, .4, .91], vig: .36, contrast: 1.03, grain: .009 };
const screenZ = -15, screenY = 9.72, screenW = 29.6, screenH = screenW * 9 / 16;
const curveDepth = 1.46;
const { lerp, smoothstep } = THREE.MathUtils;
const projectorX = 6.25;
const pulse = progress => progress > 0 && progress < 1 ? Math.sin(Math.PI * progress) ** 2 : 0;

function curvedScreen(width, height) {
  const geometry = new THREE.PlaneGeometry(width, height, 40, 1);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) position.setZ(i, curveDepth * (position.getX(i) / (width / 2)) ** 2);
  geometry.computeVertexNormals();
  return geometry;
}

function aisleCarpet() {
  const { texture } = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#442c42'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = y % 8; x < w; x += 8) {
      ctx.fillStyle = '#684258'; ctx.fillRect(x, y, 2, 1);
    }
    ctx.fillStyle = '#9c6464';
    for (const x of [5, 121]) ctx.fillRect(x, 0, 2, h);
  });
  texture.anisotropy = 4;
  return surface('#9d777e', { map: texture });
}

function projectorBeam(scene) {
  const from = new THREE.Vector3(projectorX, 9.1, 21.6);
  const target = new THREE.Vector3(0, screenY + 1.05, screenZ + .56);
  const { texture } = canvasTexture(64, 128, (ctx, w, h) => {
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, '#adcbff00'); fade.addColorStop(.25, '#adcbff1e');
    fade.addColorStop(.78, '#adcbff0b'); fade.addColorStop(1, '#adcbff00');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h);
  });
  const depth = from.distanceTo(target);
  const geometry = new THREE.CylinderGeometry(.12, 1, depth, 16, 1, true);
  geometry.scale(3.65, 1, 1.6);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) {
      position.setX(i, position.getX(i) * .19);
      position.setZ(i, position.getZ(i) * .42);
    }
  }
  const beam = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, opacity: .45,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }));
  beam.position.copy(from).lerp(target, .5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(target).normalize());
  scene.add(beam);
  return beam.material;
}

export function createCinemaScene(frameScreen) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17121c');
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 80);
  const cube = new THREE.BoxGeometry(), plane = new THREE.PlaneGeometry();
  const shell = new THREE.Group();
  scene.add(shell);
  shell.scale.x = 1.38;
  const box = (mat, x, y, z, w, h, d) => mesh(shell, cube, mat, x, y, z, w, h, d);
  const wall = surface('#39313e'), trim = surface('#28242b'), bronze = surface('#946e5d', { metalness: .22 });
  const fabric = [surface('#423343'), surface('#503748'), surface('#383447')];
  const steps = surface('#393747'), carpet = aisleCarpet(), stage = surface('#574450');
  const amber = lit('#b77d57'), lamp = lit('#e0a879'), cool = lit('#8baabf');
  const light = new THREE.DirectionalLight('#c4ddff', 1.34);
  light.position.set(-2, 7, -12);
  const backLight = new THREE.DirectionalLight('#ffc4a1', .94);
  backLight.position.set(2, 10, 18);
  const roomLight = new THREE.HemisphereLight('#a7bfd6', '#766071', 1.55);
  scene.add(roomLight, light, backLight);
  const lightColors = [amber, lamp, cool].map(material => [material, material.color.clone()]);

  box(wall, 0, 10, -15.9, 28, 20, .42);
  box(wall, 0, 10, 22.4, 28, 20, .42);
  box(trim, 0, 20, 3.45, 28, .34, 38.6);
  box(steps, 0, -.23, 3.45, 28, .46, 38.6);
  box(stage, 0, .35, -12.6, 27, .70, 6.5);
  box(bronze, 0, .62, -9.35, 27, .075, .13);
  box(trim, 0, .25, -9.34, 27, .29, .12);
  for (const side of [-1, 1]) {
    box(wall, side * 13.9, 10, 3.35, .46, 20, 38);
    // 软包按进深分段，铜包边和壁灯沿台阶上升。
    for (let bay = 0; bay < 9; bay++) {
      const z = -13.35 + bay * 4.22;
      const base = Math.max(.4, (z - firstRow) / tread * rise);
      box(trim, side * 13.61, base + 6.7, z, .33, 13.2, 4.05);
      for (let strip = 0; strip < 3; strip++) {
        box(fabric[(bay + strip) % 3], side * 13.36, base + 6.7, z + (strip - 1) * 1.28, .26, 12.93, 1.20);
      }
      box(bronze, side * 13.19, base + 2.34, z, .075, .07, 3.85);
      box(trim, side * 13.10, base + 3.45, z, .25, 1.38, .42);
      box(amber, side * 12.96, base + 3.45, z, .05, 1.11, .09);
      box(lamp, side * 12.94, base + 4.04, z, .15, .054, .23);
      box(lamp, side * 12.94, base + 2.85, z, .15, .054, .23);
    }
    box(trim, side * 12.58, 1.55, -14.82, 2.05, 3.1, .50);
    box(bronze, side * 12.58, 1.55, -14.53, 1.76, 2.9, .10);
    box(wall, side * 12.58, 1.55, -14.45, 1.6, 2.78, .12);
    box(amber, side * 12.58, 1.40, -14.36, 1.27, .055, .07);
  }
  for (let i = 0; i < 6; i++) {
    const z = -12.25 + i * 6;
    box(trim, 0, 19.27, z, 27.3, .74, .70);
    box(bronze, 0, 18.92, z, 27.3, .07, .26);
    for (const x of [-10.45, 0, 10.45]) box(amber, x, 18.86, z, x ? 4.1 : 1.6, .025, .08);
  }

  for (let i = 0; i < rows; i++) {
    const y = (i + 1) * rise, z = firstRow + i * tread;
    box(steps, 0, y / 2, z, 27.3, y, tread + .015);
    for (const [x, width] of [[0, 2.10], [-12.15, 1.6], [12.15, 1.6]]) {
      mesh(shell, plane, carpet, x, y + .009, z, width, tread).rotation.x = -Math.PI / 2;
      box(bronze, x, y - .016, z - tread / 2, width, .036, .047);
      for (const edge of [-1, 1]) box(lamp, x + edge * width * .42, y + .014, z - tread / 2 + .052, .16, .023, .065);
    }
  }
  box(steps, 0, rows * rise / 2, 19.1, 27.3, rows * rise, 5.9);
  box(trim, projectorX, 9.13, 22.04, 4.25, 1.66, .44);
  box(bronze, projectorX, 9.13, 21.78, 3.25, 1.08, .22);
  box(wall, projectorX, 9.13, 21.65, 3.02, .87, .18);
  box(cool, projectorX, 9.10, 21.53, .44, .23, .15);
  bake(shell);

  const exits = [-1, 1].map(side => sign(scene, 1.54, .39, side * 17.36, 3.38, -14.31,
    { aspectCorrect: true, fill: '#21433a', ink: '#aaffca', border: '#74a791', size: 132 }));
  const front = new THREE.Mesh(curvedScreen(screenW + .48, screenH + .46), bronze);
  front.position.set(0, screenY, screenZ - .088);
  const bezel = new THREE.Mesh(curvedScreen(screenW + .25, screenH + .26), trim);
  bezel.position.set(0, screenY, screenZ - .044);
  const projection = lit('#7faca6');
  const screen = new THREE.Mesh(curvedScreen(screenW, screenH), projection);
  screen.position.set(0, screenY, screenZ);
  scene.add(front, bezel, screen);

  let poolTexture;
  const hostTrim = trim.clone(), hostBronze = bronze.clone();
  hostTrim.transparent = hostBronze.transparent = true;
  const stands = [-1, 1].map(side => {
    const group = new THREE.Group();
    group.position.set(side * 16.35, 0, -12.05);
    scene.add(group);
    const pool = lightPool('#f5a36d', 3.25, .30);
    poolTexture ??= pool.material.map.clone();
    pool.material.map = poolTexture;
    pool.position.set(0, .723, .35);
    group.add(pool);
    mesh(group, cube, hostTrim, 0, .81, 0, 2.12, .23, 1.42);
    mesh(group, cube, hostBronze, 0, .93, 0, 1.85, .075, 1.12);
    const height = side < 0 ? 3.62 : 3.43;
    const art = mesh(group, plane, new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .08 }),
      0, .93 + height / 2, 0, height, height);
    art.visible = false;
    const label = sign(group, 1.85, .37, 0, .98, .74, { aspectCorrect: true, fill: '#312736', ink: '#ffe0ba', size: 132 });
    label.face.material.transparent = true;
    return { group, side, art, height, label, nextGesture: 5 + side + Math.random(), frames: [] };
  });
  const beam = projectorBeam(scene);
  const animate = addAudience(scene, cube);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const point = new THREE.Vector3();
  const videoMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(.85) });
  let disposed = false, selected, language, aspect, request = 0;
  let screening = false, move = 1, from = 0, framing = 0;
  let stageTime = 0, presentUntil = 0, returnedAt = -1, wasReduced = reduced.matches;

  function frameHosts(amount) {
    for (const { group, side } of stands) {
      group.position.x = side * (16.35 + 3 * amount);
      group.position.y = -.78 * amount;
      group.visible = amount < .98;
      for (const { material } of group.children) material.opacity = 1 - amount;
    }
  }

  function poseHosts(dt) {
    const still = reduced.matches;
    if (still && wasReduced) return;
    wasReduced = still;
    if (still) { presentUntil = 0; returnedAt = -1; }
    else stageTime += dt;
    const present = presentUntil - stageTime;
    const land = .22 * pulse((stageTime - returnedAt) / .4);
    for (const host of stands) {
      const { art, side, height, frames } = host;
      const elapsed = stageTime - host.nextGesture;
      const gesture = still ? 0 : pulse(elapsed / .55);
      if (elapsed >= .55) host.nextGesture = stageTime + 3.45 + 3 * Math.random();
      const phase = stageTime * (1.9 + .2 * side) + side * .8;
      const breath = still ? 0 : .018 * Math.sin(phase);
      const sway = still ? 0 : .027 * Math.sin(phase * .77);
      const wobble = side > 0 ? .075 * gesture * Math.cos(elapsed * 12) : 0;
      const tilt = sway + wobble + side * .108 * pulse(present / 1.2);
      const hop = side < 0 ? .19 * gesture : 0;
      // 倾斜和呼吸时以立牌脚底为支点。
      art.scale.y = height * (1 + breath);
      const half = art.scale.y / 2;
      art.position.x = -half * Math.sin(tilt);
      art.position.y = .93 + half * Math.cos(tilt) + Math.max(hop, land);
      art.rotation.z = tilt;
      const frame = frames[Number(present > 0)];
      if (frame && art.material.map !== frame) art.material.map = frame;
    }
  }

  function attachVideo(video) {
    videoMaterial.map?.dispose();
    // 普通贴图在渲染帧里更新，避免 Three.js 的 VideoTexture 并入首包。
    videoMaterial.map = video ? new THREE.Texture(video) : null;
    if (video) {
      // 普通贴图用元素的宽高分配显存，CSS 单独控制视频元素的显示尺寸。
      video.width = video.videoWidth;
      video.height = video.videoHeight;
      videoMaterial.map.colorSpace = THREE.SRGBColorSpace;
      videoMaterial.map.generateMipmaps = false;
      videoMaterial.map.minFilter = THREE.LinearFilter;
    }
    videoMaterial.needsUpdate = true;
    screen.material = video ? videoMaterial : projection;
  }

  function setScreening(active) {
    if (screening === active) return;
    screening = active;
    from = framing;
    move = 0;
    if (active) presentUntil = 0;
    if (reduced.matches) frameHosts(Number(active));
  }

  function apply(material, canvas) {
    material.map?.dispose();
    material.map = new THREE.CanvasTexture(canvas);
    material.map.colorSpace = THREE.SRGBColorSpace;
    material.color.set('#ffffff');
    material.needsUpdate = true;
  }

  function select(ep, present = true) {
    if (present && !screening && !reduced.matches) presentUntil = stageTime + 1.2;
    selected = ep;
    const key = ++request;
    const current = lang();
    void posterCanvas(ep, current).then(canvas => {
      if (disposed || key !== request) return;
      apply(projection, canvas);
      const cover = mediaUrls(ep)?.poster;
      if (!cover) return;
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = cover;
      void image.decode().then(() => {
        if (!disposed && key === request) apply(projection, image);
      }, () => {});
    });
  }

  return {
    scene, camera, grade, select, attachVideo, setScreening,
    hostStats: () => ({ hosts: stands.every(({ group }) => !group.visible) ? 'hidden' :
      screening ? 'leaving' : stands[0].group.position.y < 0 ? 'returning' : 'stage' }),
    update(dt, now) {
      const video = videoMaterial.map?.image;
      if (video && video.readyState >= video.HAVE_CURRENT_DATA) {
        if (video.width !== video.videoWidth || video.height !== video.videoHeight) attachVideo(video);
        videoMaterial.map.needsUpdate = true;
      }
      if (!reduced.matches) animate(now / 1000);
      const moving = move < 1;
      if (moving) {
        const previous = framing;
        move = reduced.matches ? 1 : Math.min(1, move + dt / .85);
        framing = lerp(from, Number(screening), smoothstep(move, 0, 1));
        frameHosts(framing);
        if (previous > 0 && framing === 0 && !reduced.matches) returnedAt = stageTime + dt;
      }
      if (!screening && framing === 0) poseHosts(dt);
      if (aspect === camera.aspect && !moving) return;
      aspect = camera.aspect;
      const compact = innerWidth <= 760;
      const fitFov = width => THREE.MathUtils.radToDeg(2 * Math.atan(screenW / ((21 - screenZ - curveDepth) * width * aspect * 2)));
      const watchFov = Math.max(40, fitFov(.80));
      const fit = Math.max(screenW / (.80 * aspect), screenH / .75);
      const distance = fit / (2 * Math.tan(THREE.MathUtils.degToRad(watchFov / 2))) + curveDepth;
      camera.fov = lerp(Math.max(46, compact ? fitFov(.70) : 0), watchFov, framing);
      camera.position.set(0, lerp(8.85, 8.25, framing), lerp(21, screenZ + distance, framing));
      camera.lookAt(0, lerp(8.02, 8.30, framing), screenZ);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      const heightAt = (x, y, z) => (1 - point.set(x, y, z).project(camera).y) / 2;
      frameScreen(heightAt(0, screenY, screenZ), Math.max(
        heightAt(0, screenY - screenH / 2, screenZ),
        heightAt(screenW / 2, screenY - screenH / 2, screenZ + curveDepth)));
      roomLight.intensity = lerp(1.55, .43, framing);
      light.intensity = lerp(1.34, .30, framing);
      backLight.intensity = lerp(.94, .24, framing);
      for (const [material, color] of lightColors) material.color.copy(color).multiplyScalar(lerp(1, .25, framing));
      beam.opacity = lerp(.45, .065, framing);
    },
    localize() {
      const next = lang();
      if (language === next) return;
      language = next;
      const zh = next === 'zh';
      exits.forEach(exit => exit.paint(zh ? '出口' : 'EXIT'));
      stands.forEach(host => {
        const { art, side, label, height } = host;
        const teacher = side < 0;
        label.paint(teacher ? (zh ? 'U 老师' : 'Prof. U') : (zh ? '小 402' : '402'));
        const role = teacher ? 'teacher' : 'student';
        void Promise.all([teacher ? 'explain' : 'idle', 'happy'].map(mood => characterCanvas(role, next, mood))).then(canvases => {
          if (disposed || language !== next) return;
          host.frames.forEach(texture => texture.dispose());
          host.frames = canvases.map(canvas => new THREE.CanvasTexture(canvas));
          for (const texture of host.frames) texture.colorSpace = THREE.SRGBColorSpace;
          art.material.map = host.frames[Number(!screening && !reduced.matches && presentUntil > stageTime)];
          art.material.needsUpdate = true;
          art.scale.x = height * canvases[0].width / canvases[0].height;
          art.visible = true;
        }).catch(error => console.warn('放映厅立牌绘制失败：', error));
      });
      if (selected) select(selected, false);
    },
    dispose() {
      disposed = true;
      attachVideo(null);
      disposeMarket(scene, [cube, plane, videoMaterial, ...stands.flatMap(host => host.frames)]);
    },
  };
}
