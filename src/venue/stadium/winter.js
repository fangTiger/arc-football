import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { rng } from '../../render/textures.js';
import { createCarolSynth } from '../../season/xmas/audio/synth.js';

const copy = (zh, en) => lang() === 'zh' ? zh : en;

export function mountStadiumWinter({ scene, players, stadium, audio }) {
  const root = new THREE.Group(), random = rng(26);
  root.name = 'stadium-winter';
  root.visible = false;
  scene.add(root);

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
  // 白气与雪花共用柔边圆点，否则近看是方块
  breath.material.map = flakes;
  breath.material.needsUpdate = true;
  cannon.name = 'winter-cannon';
  cannon.frustumCulled = false;
  cannon.visible = false;
  root.add(cannon);

  let burst, side, count = 0, boxing = false, played = 0, synth, output;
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
    count = played = 0;
    stadium.led.clearWinter();
  }
  return {
    get active() { return root.visible; },
    setActive,
    prewarm(renderer) {
      renderer.initTexture(flakes);
    },
    warmDraw(draw) {
      // 首次绘制还会查询程序并上传几何，离屏时把隐藏的布置也绘制一遍。
      const { visible } = root, cannonVisible = cannon.visible;
      root.visible = cannon.visible = true;
      try { draw(); }
      finally {
        root.visible = visible;
        cannon.visible = cannonVisible;
      }
    },
    update(now, isBoxing) {
      if (boxing !== isBoxing) {
        boxing = isBoxing;
        if (boxing) stadium.led.push(copy('节礼日赛', 'Boxing Day Fixture'), '#ffc979', true);
      }
      for (const { mesh, head } of hats) {
        // 真人门将的头发和体型与人偶不同，不戴这顶帽子
        mesh.visible = !players.real;
        head.getWorldPosition(mesh.position);
        mesh.position.y += .14;
        head.getWorldQuaternion(mesh.quaternion);
      }
      let i = 0;
      for (const player of players.players.flat()) {
        player.neck.getWorldPosition(point);
        // 真人比原人偶矮，嘴的位置按比例下移
        if (players.real) point.y = (point.y + .24) * .8 - .12;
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
    state: () => ({ boxing, cannon: cannon.visible, goals: played }),
    dispose() {
      setActive(false);
      off();
      root.removeFromParent();
      for (const resource of [hatGeometry, ...hatMaterials, breathGeometry,
        breath.material, cannonGeometry, cannon.material, flakes]) resource.dispose();
    },
  };
}
