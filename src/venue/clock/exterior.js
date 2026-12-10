import * as THREE from 'three';
import { box, boxOutline, canvas, cyl, disk, glowTex, lightPool, neon, tex } from '../../world/kit.js';
import { entranceSteps, facadeMaterial } from '../../world/landmark-frontage.js';

export function buildClock(quality) {
  // 每一节石板代表一个区块。塔身逐节扭转，面板保持面向鸟瞰机位的仰角。
  const g = new THREE.Group(), gold = '#ffcc8e';
  const paving = facadeMaterial('#302c2e', '#40332c', .38);
  const base = facadeMaterial('#524641', '#533c32', .46);
  const darkFrame = facadeMaterial('#3b3234', '#44322c', .38);
  const brass = neon('#b78d5e', .69);
  const lamp = neon('#ffdaad', 1.32);
  const plaza = new THREE.Mesh(disk(46, 96), paving);
  // 城市地表在 .4 米处，铺面和细线依次抬高，保持原线宽。
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = .44; g.add(plaza);
  for (const [radius, width, strength] of [[45.6, .35, .98], [36, .23, .86]]) {
    const rim = new THREE.Mesh(new THREE.RingGeometry(radius, radius + width, 96), neon(gold, strength));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = .51;
    g.add(rim);
  }
  const spoke = neon('#fff0db', .45);
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(9, .12), spoke);
    line.rotation.set(-Math.PI / 2, 0, -angle);
    line.position.set(Math.cos(angle) * 31, .52, Math.sin(angle) * 31);
    g.add(line);
  }
  g.add(box(28, .32, 28, paving), box(27.4, 1.36, 27.4, base, 0, .32),
    box(21.8, .51, 21.8, darkFrame, 0, 1.68), box(21.36, .21, 21.36, base, 0, 2.19));
  for (let side = 0; side < 4; side++) {
    const steps = new THREE.Group();
    steps.rotation.y = side * Math.PI / 2;
    entranceSteps(steps, base, brass, 18.8, 22.2, 12.9);
    g.add(steps);
  }
  for (const x of [-11.9, 11.9]) for (const z of [-11.9, 11.9]) {
    g.add(box(1.43, .44, 1.43, base, x, 1.68, z),
      cyl(.30, .43, 5.1, darkFrame, x, 2.12, z, 8),
      cyl(.42, .42, .94, lamp, x, 7.22, z, 8),
      cyl(.54, .47, .17, brass, x, 8.16, z, 8));
    for (const side of [-1, 1]) {
      g.add(box(.12, 4.64, .1, brass, x, 2.41, z + side * .35),
        box(.10, 4.64, .12, brass, x + side * .35, 2.41, z));
    }
  }
  const slabM = facadeMaterial('#484146', '#483831', .44);
  const seamM = neon(gold, .97), edge = neon('#b58b61', .52);
  let y = 2.4;
  for (let i = 0; i < 9; i++) {
    const w = 12 - i * .35, h = 6.4, rot = i * .07;
    const sl = box(w, h, w, slabM, 0, y, 0); sl.rotation.y = rot; g.add(sl);
    const se = box(w - 1.6, .7, w - 1.6, seamM, 0, y + h, 0); se.rotation.y = rot; g.add(se);
    const lip = box(w + .09, .12, w + .09, edge, 0, y + h - .43, 0);
    lip.rotation.y = rot;
    g.add(lip);
    y += h + .7;
  }
  // 塔顶钟面后仰 13°，保留原尺寸与读数位置。
  const head = new THREE.Group(); head.position.set(0, y + 15, 0); head.rotation.x = -.23; head.userData.dynamic = true; g.add(head);
  const S = 28.6;
  head.add(new THREE.Mesh(new THREE.BoxGeometry(S + 2, S + 2, 2.4), darkFrame));
  const frame = new THREE.LineSegments(boxOutline(S + 2.05, S + 2.05, 2.45), new THREE.LineBasicMaterial({ color: new THREE.Color(gold).multiplyScalar(1.16) })); head.add(frame);
  const [c, x] = canvas(1024, 1024);
  x.fillStyle = '#141015'; x.fillRect(0, 0, 1024, 1024);
  x.strokeStyle = 'rgba(231,176,108,.35)'; x.lineWidth = 3; x.beginPath(); x.arc(512, 512, 440, 0, 7); x.stroke();
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2 - Math.PI / 2, r0 = i % 5 ? 420 : 400; x.strokeStyle = i % 5 ? 'rgba(255,239,216,.58)' : 'rgba(255,201,138,.94)'; x.lineWidth = i % 5 ? 3 : 6; x.beginPath(); x.moveTo(512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0); x.lineTo(512 + Math.cos(a) * 436, 512 + Math.sin(a) * 436); x.stroke(); }
  const marks = x.getImageData(0, 0, 1024, 1024);
  const faceM = new THREE.MeshBasicMaterial({ map: tex(c), color: new THREE.Color().setScalar(1.3) });
  let tick = 0;
  function setHead(height, label, seconds, animate = true) {
    if (animate) tick = (tick + 1) % 60;
    x.putImageData(marks, 0, 0);
    const a = tick * Math.PI / 30 - Math.PI / 2;
    x.strokeStyle = gold; x.lineWidth = 16; x.beginPath(); x.arc(512, 512, 466, a, a + .08); x.stroke();
    x.textAlign = 'center'; x.fillStyle = gold; x.font = '54px sans-serif'; x.fillText(label, 512, 355, 740);
    x.fillStyle = '#fff3e0'; x.font = 'bold 110px monospace'; x.fillText(height ? '#' + height.toLocaleString() : '—', 512, 565, 790);
    x.fillStyle = gold; x.font = '52px monospace'; x.fillText(seconds ?? '—', 512, 725, 720);
    faceM.map.needsUpdate = true;
  }
  for (const side of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(S, S), faceM); f.position.z = side * 1.25; if (side < 0) f.rotation.y = Math.PI; head.add(f); }
  // 支撑：塔顶到面板的两根细杆 + 顶部细针与航灯
  for (const dx of [-4, 4]) head.add(box(.5, 10, .5, darkFrame, dx, -S / 2 - 11, 0));
  head.add(cyl(.12, .12, 14, neon('#fff4df', 1.24), 0, S / 2 + 1, 0, 6));
  if (quality !== 'low') {
    const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex(), color: new THREE.Color('#ff3b30').multiplyScalar(1.6),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    beacon.position.y = S / 2 + 15.4;
    beacon.scale.set(3, 3, 1);
    beacon.raycast = () => {};
    head.add(beacon);
  }
  // 广场洗地灯缓慢扫过铺地。链头读数与钟面刻度仍只响应真实区块。
  const wash = lightPool('#ffecd3', 43, .42);
  g.add(wash);
  return { group: g, anchor: new THREE.Vector3(0, y + 15 + S / 2 + 22, 0),
    hub: new THREE.Vector3(0, y + 15, 0), setHead,
    update(time, { reduced } = {}) {
      const angle = reduced ? 0 : time * .54;
      wash.position.set(21 * Math.cos(angle), .66, 21 * Math.sin(angle));
    },
  };
}
