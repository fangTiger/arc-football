import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { stadiumSnowCover } from '../../world/snow-cover.js';
import { rng } from '../../render/textures.js';
import { createCarolSynth } from '../../season/xmas/audio/synth.js';

const copy = (zh, en) => lang() === 'zh' ? zh : en;

function pitchDrifts() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext('2d'), random = rng(245);
  const { width, height } = canvas;
  const snowMask = ctx.createImageData(width, height);
  const { data } = snowMask;
  // 每米对应 10 像素，积雪从边线和底线内侧 8 米处开始平滑增厚，角落再略厚一些。
  const edgeWeight = distance => {
    const t = 1 - Math.min(1, Math.max(0, distance / 80));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < height; y++) {
    const edgeZ = edgeWeight(340 - Math.abs(y + .5 - height / 2));
    for (let x = 0; x < width; x++) {
      const edgeX = edgeWeight(525 - Math.abs(x + .5 - width / 2));
      const alpha = .27 + .41 * Math.max(edgeX, edgeZ) + .04 * edgeX * edgeZ;
      const i = (y * width + x) * 4;
      data[i] = 217;
      data[i + 1] = 227;
      data[i + 2] = 237;
      data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(snowMask, 0, 0);

  // 叠加大小不一、彼此错开的软边雪团，再撒一层细碎雪粒。
  for (let i = 0; i < 36; i++) {
    const x = random() * width, y = random() * height;
    const radius = 35 + random() * 55;
    const lobes = [[x, y, radius], [x + radius * (random() - .5), y + radius * (random() - .5), radius * .65]];
    for (const [cx, cy, r] of lobes) {
      const patch = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      patch.addColorStop(0, '#eaf2ff0f');
      patch.addColorStop(1, '#eaf2ff00');
      ctx.fillStyle = patch;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
  for (let i = 0; i < 9500; i++) {
    ctx.fillStyle = i % 2 ? '#eaf2ff12' : '#8ca8c20d';
    ctx.fillRect(random() * width, random() * height, .7 + random() * 4, .6 + random() * 3);
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.translate(600, 400);
  ctx.scale(10, 10);
  ctx.lineWidth = 1.1;
  const circle = (x, z, r, start = 0, end = Math.PI * 2) => {
    ctx.beginPath(); ctx.arc(x, z, r, start, end); ctx.stroke();
  };
  ctx.strokeRect(-52.5, -34, 105, 68);
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 34); ctx.stroke();
  circle(0, 0, 9.15);
  circle(0, 0, .3);
  for (const side of [-1, 1]) {
    const goal = side * 52.5, penalty = goal - side * 11, a = Math.acos(5.5 / 9.15);
    ctx.strokeRect(Math.min(goal, goal - side * 16.5), -20.16, 16.5, 40.32);
    ctx.strokeRect(Math.min(goal, goal - side * 5.5), -9.16, 5.5, 18.32);
    circle(penalty, 0, .25);
    circle(penalty, 0, 9.15, side < 0 ? -a : Math.PI - a, side < 0 ? a : Math.PI + a);
    for (const z of [-34, 34]) circle(goal, z, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function mountStadiumWinter({ scene, players, ball, stadium, audio }) {
  const root = new THREE.Group(), random = rng(26), oldBall = ball.mesh.material.color.clone();
  root.name = 'stadium-winter';
  root.visible = false;
  scene.add(root);
  const map = pitchDrifts();
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: .97, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  pitch.position.y = .014;
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  root.add(pitch);

  const hatGeometry = new THREE.SphereGeometry(.255, 14, 8, 0, Math.PI * 2, 0, Math.PI * .57);
  const hatMaterials = ['#304c62', '#665040'].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  const hats = players.players.map((team, i) => {
    const mesh = new THREE.Mesh(hatGeometry, hatMaterials[i]);
    root.add(mesh);
    return { mesh, head: team[0].slots.find(slot => slot.userData.part === 'head') ?? team[0].neck };
  });
  const breathGeometry = new THREE.BufferGeometry(), breathCoords = new Float32Array(44 * 3);
  breathGeometry.setAttribute('position', new THREE.BufferAttribute(breathCoords, 3));
  const breath = new THREE.Points(breathGeometry, new THREE.PointsMaterial({
    size: .34, color: '#eaf2ff', transparent: true, opacity: .15, depthWrite: false,
  }));
  breath.frustumCulled = false;
  root.add(breath);

  const shots = new Float32Array(280 * 3), motion = Float32Array.from({ length: shots.length }, random);
  const cannonGeometry = new THREE.BufferGeometry();
  cannonGeometry.setAttribute('position', new THREE.BufferAttribute(shots, 3));
  const flake = document.createElement('canvas');
  flake.width = flake.height = 32;
  const brush = flake.getContext('2d');
  const falloff = brush.createRadialGradient(16, 16, 0, 16, 16, 15);
  falloff.addColorStop(0, '#ffffff');
  falloff.addColorStop(.42, '#ffffffbd');
  falloff.addColorStop(1, '#ffffff00');
  brush.fillStyle = falloff;
  brush.fillRect(0, 0, 32, 32);
  const flakes = new THREE.CanvasTexture(flake);
  const cannon = new THREE.Points(cannonGeometry, new THREE.PointsMaterial({
    map: flakes, size: .89, color: '#f6fbff', transparent: true, opacity: 0, depthWrite: false,
  }));
  cannon.frustumCulled = false;
  cannon.visible = false;
  root.add(cannon);

  let burst, side, count = 0, boxing = false, depth = 0, played = 0, synth, output;
  const point = new THREE.Vector3();
  const off = bus.on('lang', () => { if (boxing) stadium.led.redraw(); });
  function setActive(active) {
    if (root.visible === active) return;
    root.visible = active;
    stadium.winterLight(active);
    if (active) return;
    synth?.stop();
    synth = output = burst = side = undefined;
    boxing = cannon.visible = false;
    count = depth = played = 0;
    stadium.led.clearWinter();
    ball.mesh.material.color.copy(oldBall);
  }
  return {
    get active() { return root.visible; },
    setActive,
    prewarm(renderer) {
      renderer.initTexture(map);
      renderer.initTexture(flakes);
    },
    warmDraw(draw) {
      // 首次绘制还会查询程序并上传几何，离屏时把隐藏的布置也绘制一遍。
      const { visible } = root, snowVisible = pitch.visible, cannonVisible = cannon.visible;
      root.visible = pitch.visible = cannon.visible = true;
      try { draw(); }
      finally {
        root.visible = visible;
        pitch.visible = snowVisible;
        cannon.visible = cannonVisible;
      }
    },
    update(now, isBoxing) {
      depth = stadiumSnowCover.value;
      pitch.material.opacity = Math.min(1, depth);
      pitch.visible = depth > .01;
      ball.mesh.material.color.copy(oldBall);
      if (depth > .30) ball.mesh.material.color.set('#ff801f');
      if (boxing !== isBoxing) {
        boxing = isBoxing;
        if (boxing) stadium.led.push(copy('节礼日赛', 'Boxing Day Fixture'), '#ffc979', true);
      }
      for (const { mesh, head } of hats) {
        head.getWorldPosition(mesh.position);
        mesh.position.y += .14;
        head.getWorldQuaternion(mesh.quaternion);
      }
      let i = 0;
      for (const player of players.players.flat()) {
        player.neck.getWorldPosition(point);
        const phase = (now * .00048 + player.idleSeed) % 1;
        for (const drift of [0, .14]) {
          breathCoords[i++] = point.x + Math.sin(player.root.rotation.y) * (.24 + phase * .35) + drift;
          breathCoords[i++] = point.y + .12 + phase * .2;
          breathCoords[i++] = point.z + Math.cos(player.root.rotation.y) * (.24 + phase * .35);
        }
      }
      breathGeometry.attributes.position.needsUpdate = true;
      const time = (now - burst) / 1000;
      cannon.visible = time >= 0 && time < 2.25;
      if (cannon.visible) {
        for (let j = 0; j < shots.length; j += 3) {
          shots[j] = side * (55 + motion[j] * 1.2 - (1 + motion[j] * 6) * time);
          shots[j + 1] = Math.max(.1, .6 + (4 + 7 * motion[j + 1]) * time - 3.2 * time * time);
          shots[j + 2] = (j % 2 ? -1 : 1) * (5 + 1.8 * motion[j + 2]) + (motion[j + 2] - .5) * 5 * time;
        }
        cannonGeometry.attributes.position.needsUpdate = true;
        cannon.material.opacity = .82 * (1 - time / 2.25);
      }
    },
    transfer() {
      if (++count % 5 === 0) stadium.led.push(boxing ? copy('节礼日赛', 'Boxing Day Fixture')
        : copy('体育场祝您节日快乐', 'Season’s Greetings from the Stadium'), '#ffc979', true);
    },
    goal(now, direction) {
      side = direction;
      burst = now;
      played++;
      const next = audio.stadiumSfxOutput?.();
      if (!next) return;
      if (next !== output) { synth?.stop(); output = next; synth = createCarolSynth(output); }
      for (let i = 0; i < 3; i++) synth.play({ instrument: 'handbell', pitch: [74, 79, 83][i],
        at: output.context.currentTime + .11 * i, duration: .61, volume: .18 });
    },
    state: () => ({ depth, orange: depth > .30, boxing, cannon: cannon.visible, goals: played }),
    dispose() {
      setActive(false);
      off();
      root.removeFromParent();
      for (const resource of [map, pitch.geometry, pitch.material, hatGeometry, ...hatMaterials, breathGeometry,
        breath.material, cannonGeometry, cannon.material, flakes]) resource.dispose();
    },
  };
}
