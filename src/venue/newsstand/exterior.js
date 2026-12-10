import * as THREE from 'three';
import { lang, t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, lightPool, neon, panel, signTex, tex, torus } from '../../world/kit.js';
import { facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

const messages = {
  zh: '不夜城晚报　·　港口今夜灯火通明　·　钟楼准点报时　·　夜市新摊开张　·　跨海大桥车流平稳',
  en: 'NIGHT CITY EVENING EDITION  ·  Harbor lights shine tonight  ·  The clock tower strikes on time  ·  New stalls open at the night market  ·  Traffic flows steadily across the bay',
};

function ticker() {
  const width = 2048, height = 64;
  const [surface, ink] = canvas(width, height);
  const map = tex(surface);
  map.wrapS = THREE.RepeatWrapping;
  let language;
  function localize() {
    const next = lang();
    if (language === next) return;
    language = next;
    ink.fillStyle = '#342327';
    ink.fillRect(0, 0, width, height);
    ink.fillStyle = '#9f6e4b';
    ink.fillRect(0, 2, width, 2);
    ink.fillRect(0, height - 4, width, 2);
    ink.fillStyle = '#ffdb9a';
    ink.font = `700 ${next === 'zh' ? 41 : 33}px system-ui,sans-serif`;
    ink.textAlign = 'left';
    ink.textBaseline = 'middle';
    ink.fillText(messages[next] + '　·', 24, height / 2, width - 48);
    map.needsUpdate = true;
  }
  localize();
  map.userData.localize = localize;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(6.64, 6.64, 1.18, 8, 1, true, Math.PI / 8),
    new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(1.16) }));
  mesh.position.y = 7.21;
  mesh.userData.sign = 1.16;
  mesh.userData.dynamic = true;
  mesh.name = '环形字幕';
  mesh.raycast = () => {};
  return mesh;
}

function pavilionFaces(group, timber, bronze, brass, amber, window) {
  const galleryLight = neon('#c48650', .47);
  const paper = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(), 8 * 4 * 4 * 3);
  paper.name = '报架和橱窗封面';
  paper.raycast = () => {};
  const pose = new THREE.Object3D(), tint = new THREE.Color();
  let sheet = 0;
  const paperColors = ['#e1bc8c', '#e6d4b2', '#b58279', '#93afaa', '#c49c73'];
  for (let face = 0; face < 8; face++) {
    const angle = face * Math.PI / 4;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    function setAt(position, x, z) {
      position.x = x * cos + z * sin;
      position.z = z * cos - x * sin;
    }
    function block(w, h, d, material, x, y, z) {
      const mesh = box(w, h, d, material, 0, y);
      setAt(mesh.position, x, z);
      mesh.rotation.y = angle;
      group.add(mesh);
    }
    block(3.72, 3.29, .33, bronze, 0, 2.13, 5.62);
    block(3.38, 2.77, .18, window, 0, 2.43, 5.82);
    block(4.11, .31, .89, bronze, 0, 2.10, 5.82);
    block(.14, 2.71, .16, timber, 0, 2.44, 5.96);
    block(4.34, .56, 1.54, bronze, 0, 5.53, 6.02);
    block(4.12, .12, .23, amber, 0, 5.54, 6.82);
    block(.35, 3.57, .42, bronze, -2.1, 8.0, 4.97);
    block(2.68, 2.47, .10, galleryLight, 0, 8.31, 3.58);
    block(4, .16, .20, timber, 0, 9.07, 5.24);
    block(3.97, .11, .16, timber, 0, 8.19, 5.26);
    for (const x of [-1.39, -.70, 0, .70, 1.39]) {
      block(.10, .86, .14, timber, x, 8.26, 5.28);
    }

    // 每面各有两层街边报架和两层橱窗内陈列，共用封面批次。
    block(3.65, 1.68, .55, timber, 0, .43, 6.13);
    for (const [row, y] of [.72, 1.41, 2.84, 3.89].entries()) {
      const inWindow = row >= 2;
      const depth = inWindow ? 5.97 : 6.56;
      block(inWindow ? 3.3 : 3.65, .12, inWindow ? .23 : .76,
        inWindow ? timber : brass, 0, y - .12, depth - (inWindow ? .025 : .38));
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * .83;
        for (const [w, h, d, dy, z, color] of [
          [.66, .53, .07, .27, depth, paperColors[(face + i + row) % paperColors.length]],
          [.50, .095, .02, .39, depth + .044, '#ead4ae'],
          [.42, .038, .02, .24, depth + .044, '#6c514c'],
        ]) {
          setAt(pose.position, x, z);
          pose.position.y = y + dy;
          pose.rotation.y = angle;
          pose.scale.set(w, h, d);
          pose.updateMatrix();
          paper.setMatrixAt(sheet, pose.matrix);
          paper.setColorAt(sheet++, tint.set(color).multiplyScalar(inWindow ? .7 : 1));
        }
      }
    }
  }
  group.add(paper);
}

export function buildNewsstand(quality) {
  const group = new THREE.Group(), detail = new THREE.Group();
  group.add(detail);
  const timber = facadeMaterial('#35282d', '#3c2e2e');
  const stone = facadeMaterial('#514640', '#483735', .65);
  const bronze = facadeMaterial('#886348', '#705244', .6);
  const brass = neon('#be8c58', .76), amber = neon('#ffce91', 1.13);
  const window = neon('#e3a76f', .53);
  const roof = facadeMaterial('#8f6a3c', '#8f6a3c', .22);
  const ribLight = neon('#ffdb9f', 1.38);
  function octagon(top, base, h, y, material) {
    const tier = cyl(top, base, h, material, 0, y, 0, 8);
    tier.rotation.y = Math.PI / 8;
    group.add(tier);
    return tier;
  }
  octagon(10.45, 10.45, .26, 0, stone);
  octagon(10.05, 10.05, .08, .26, bronze);
  octagon(6.37, 6.83, .29, .34, bronze);
  octagon(6.05, 6.05, 5.0, .63, timber);
  octagon(6.77, 7.27, .83, 5.78, bronze);
  octagon(6.59, 6.59, 1.27, 6.57, timber);
  octagon(6.68, 6.68, .13, 6.57, brass);
  octagon(6.65, 6.8, .21, 7.80, brass);
  octagon(3.86, 3.86, 3.55, 8, timber);
  octagon(5.86, 6.17, .38, 11.48, bronze).name = '楼阁上檐';
  octagon(5.91, 5.96, .16, 11.86, bronze);
  const rim = new THREE.Mesh(torus(5.97, .083, 8, 8), ribLight);
  rim.name = '穹顶灯环';
  rim.rotation.set(-Math.PI / 2, Math.PI / 8, 0, 'YXZ');
  rim.position.y = 11.99;
  group.add(rim);
  const tiers = [[5.54, 5.86, 1.05, 12.02], [4.52, 5.54, 1.33, 13.07],
    [2.83, 4.52, 1.23, 14.4], [.92, 2.83, .92, 15.63]];
  for (const [top, base, h, y] of tiers) {
    octagon(top, base, h, y, roof);
    for (let i = 0; i < 8; i++) {
      const angle = Math.PI / 8 + i * Math.PI / 4;
      const r = (top + base) / 2;
      const rib = box(.116, Math.hypot(h, base - top), .14, ribLight,
        (r + .07) * Math.sin(angle), y, (r + .07) * Math.cos(angle));
      rib.position.y = y + h / 2;
      rib.rotation.set(-Math.atan2(base - top, h), angle, 0, 'YXZ');
      group.add(rib);
    }
  }
  octagon(.20, .72, .54, 16.55, brass);
  octagon(.13, .24, .28, 17.09, amber);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 6), amber);
  finial.position.y = 17.43;
  group.add(finial);

  pavilionFaces(group, timber, bronze, brass, amber, window);
  const ribbon = ticker();
  detail.add(ribbon);
  const sign = panel(signTex([{ text: () => t('cityPlace_newsstand'), color: '#ffe3ad' }],
    { w: 480, h: 100, bg: '#3b2a2b', border: '#b4845d', font: '740 62px system-ui,sans-serif', glow: 0 }),
  4.72, .98, 1.12);
  sign.position.set(0, 6.04, 6.85);
  group.add(sign);

  for (const [x, z] of [[-7.15, 5.56], [7.15, 5.56], [0, -8.45]]) {
    group.add(cyl(.32, .48, .26, bronze, x, .34, z, 8),
      cyl(.11, .19, 2.60, timber, x, .6, z, 8),
      cyl(.29, .34, .65, amber, x, 3.08, z, 8),
      cyl(.14, .43, .25, bronze, x, 3.73, z, 8));
    const pool = lightPool('#ffbd82', 3.3, .82);
    pool.position.set(x, .38, z);
    group.add(pool);
  }
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -3.6, y: .34, z: 7.55, yaw: .8, stride: .37, coat: '#815961', skin: '#bc8e73' },
    { x: 2.9, y: .34, z: 7.1, yaw: 2.93, coat: '#53696d', skin: '#ac8069' },
    { x: 7.15, y: .34, z: -2.6, yaw: -1.3, coat: '#92765d', skin: '#936e5f' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 13, 0), hub: new THREE.Vector3(0, 3, 4),
    update(time, { reduced } = {}) {
      if (!detail.parent.visible) return;
      ribbon.material.map.offset.x = reduced ? 0 : (time * .042) % 1;
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
