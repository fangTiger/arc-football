import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, glowTex, lightPool, neon, panel, signTex, tex } from '../../world/kit.js';
import { facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

export function buildDock(quality) {
  const group = new THREE.Group();
  const stone = facadeMaterial('#45464e', '#504247');
  const steel = facadeMaterial('#353940', '#4a3e42', .62);
  const copper = facadeMaterial('#956848', '#744e36', .56);
  const glass = neon('#ffc389', .51), brass = neon('#c49562', .75);
  const gold = neon('#ffca86', 1.26), tint = neon('#82c1be', .73);
  const crownLight = neon('#fff0d4', 1.16);
  const crownGlow = new THREE.MeshBasicMaterial({
    map: glowTex(), color: new THREE.Color('#ffc188').multiplyScalar(.47),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  group.add(box(80, .19, 25.6, stone, 0, .4, 6.4));
  for (const x of [-31.7, 31.7]) {
    // 灯冠以退进的暖光窗、深色竖梃和外缘亮线围住塔顶。
    group.add(box(12.4, 2.1, 12.3, steel, x, .59, 1),
      box(10.7, 31.9, 10.6, stone, x, 2.69, 1),
      box(12.3, .64, 11.8, copper, x, 34.54, 1),
      box(9.7, 5.8, 9.55, crownLight, x, 35.12, 1),
      box(13, 1.04, 12.2, steel, x, 40.9, 1),
      box(12.7, .24, 11.92, copper, x, 41.94, 1));
    for (const side of [-1, 1]) {
      group.add(box(.49, 30.4, .48, copper, x + side * 4.74, 3.6, 6.3),
        box(.28, 30.1, .24, gold, x + side * 4.74, 4.4, 6.73),
        box(.23, 30.1, .27, gold, x + 5.48, 4.4, 1 + side * 4.43),
        box(11.35, .22, .24, gold, x, 35.29, 1 + side * 5.38),
        box(.24, .22, 10.76, gold, x + side * 5.55, 35.29, 1),
        box(13.2, .24, .24, gold, x, 41.94, 1 + side * 6.05),
        box(.24, .24, 12.1, gold, x + side * 6.48, 41.94, 1));
      for (const angle of [0, Math.PI / 2]) {
        const wash = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 9.2), crownGlow);
        wash.rotation.y = angle + (side < 0 ? Math.PI : 0);
        wash.position.set(x + side * Math.sin(angle) * 5.11, 37.45, 1 + side * Math.cos(angle) * 5.05);
        wash.raycast = () => {};
        group.add(wash);
      }
      for (const shift of [-4.9, -2.45, 0, 2.45, 4.9]) {
        group.add(box(.36, 5.88, .25, copper, x + shift, 35.08, 1 + side * 4.84),
          box(.25, 5.88, .36, copper, x + side * 4.92, 35.08, 1 + shift));
      }
    }
    for (const y of [13, 20.1, 27.2]) {
      group.add(box(6.1, 3.5, .19, steel, x, y, 6.33),
        box(4.9, 2.77, .15, glass, x, y + .34, 6.47),
        box(.24, 2.84, .23, copper, x, y + .32, 6.53));
    }
    // 塔脚前的登记厅与中央通道共用门前铺地。
    group.add(box(16.2, 7.45, 8.6, steel, x, .59, 10.05),
      box(16.8, .53, 9.18, copper, x, 8.04, 10.15),
      box(16.4, .17, .22, gold, x, 8.19, 14.79),
      box(14.4, 4.54, .32, copper, x, 1.86, 14.31),
      box(13.65, 3.94, .16, glass, x, 2.15, 14.53));
    for (const shift of [-4.55, 0, 4.55]) {
      group.add(box(.24, 4.05, .23, steel, x + shift, 2.13, 14.62));
    }
    const pool = lightPool('#ffbd83', 3.6, .93);
    pool.position.set(x, .61, 16.9);
    pool.raycast = () => {};
    group.add(pool);
  }
  // 横梁前后各一排斜撑，和主体一并合批。招牌挂在下弦而让出上方的桁架孔。
  for (const z of [-2.75, 4.65]) {
    for (const y of [18.4, 26.8]) group.add(box(58.5, 1, 1.05, steel, 0, y, z));
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 7.05;
      const brace = box(11.67, .66, .68, copper, x, 22.67, z);
      const edge = box(11.38, .22, .14, gold, x, 22.89, z + .38);
      brace.rotation.z = edge.rotation.z = (i % 2 ? -1 : 1) * .89;
      group.add(brace, edge);
    }
  }
  group.add(box(42, 5.93, .7, copper, 0, 15.58, 5.21),
    box(41.2, .12, .16, tint, 0, 21.22, 5.64),
    box(41.4, .18, .23, brass, 0, 15.44, 5.42));
  const sign = panel(signTex([{ text: () => t('cityPlace_dock'), color: '#ffe2ae' }],
    { w: 768, h: 118, font: '750 103px system-ui,"PingFang SC",sans-serif', bg: '#211d20', border: '#82c1be', glow: 0 }),
  41, 5.4, 1.12);
  sign.position.set(0, 18.55, 5.62);

  const [strip, ink] = canvas(128, 8);
  const fade = ink.createLinearGradient(0, 0, 128, 0);
  for (const [at, alpha] of [[0, 0], [.3, .12], [.5, 1], [.7, .12], [1, 0]]) {
    fade.addColorStop(at, 'rgba(255,224,170,' + alpha + ')');
  }
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 128, 8);
  const map = tex(strip);
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = 2;
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(41.4, .52), new THREE.MeshBasicMaterial({
    map, color: new THREE.Color().setScalar(1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  stream.name = '码头流光';
  stream.position.set(0, 15.52, 5.72);
  stream.userData.dynamic = true;
  stream.raycast = () => {};
  for (const x of [-15, 0, 15]) {
    const pool = lightPool('#ffbf83', 10, .7);
    pool.position.set(x, .61, 7.2);
    pool.raycast = () => {};
    group.add(pool, box(.19, .028, 23.4, brass, x + 4.2, .59, 6.65));
  }
  // 横梁保留静态底边，贴图光带随近景组隐藏。
  const flowDetail = new THREE.Group();
  flowDetail.add(stream);
  group.add(sign, flowDetail);
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -28, y: .59, z: 16.2, yaw: .7, stride: .33, coat: '#68657c', skin: '#b88771' },
    { x: 26.7, y: .59, z: 17.55, yaw: -.8, coat: '#657775', skin: '#c99376' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 44, 4), hub: new THREE.Vector3(0, 16, 4), frontage: 6,
    update(time, { reduced } = {}) {
      if (!flowDetail.parent.visible) return;
      map.offset.x = reduced ? 0 : -(time * .16 % 1);
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
