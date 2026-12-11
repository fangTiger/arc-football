import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, disk, lightPool, neon, panel, prism, signTex, tex } from '../../world/kit.js';

function finish(color, glow, intensity, metalness = .15) {
  return new THREE.MeshStandardMaterial({ color, roughness: .58, metalness, emissive: glow, emissiveIntensity: intensity });
}
const plinth = finish('#776352', '#7f553b', .28);
const stone = finish('#a39a84', '#9f7454', .32);
const carved = finish('#bead91', '#ae845f', .38);
const dark = finish('#3e352d', '#856247', .17);
const gilded = finish('#b78e56', '#af7b43', .42, .51);
const amber = neon('#f3c795', .69);
const windowLight = neon('#c6945e', .54);
const font = 'system-ui,"PingFang SC",sans-serif';
const serif = 'Georgia,"Songti SC",serif';

function domeMaterial() {
  const [art, ctx] = canvas(1024, 256);
  const patina = ctx.createLinearGradient(0, 0, 0, 256);
  patina.addColorStop(0, '#f1ce94');
  patina.addColorStop(.3, '#bb8450');
  patina.addColorStop(.72, '#946b4a');
  patina.addColorStop(1, '#664a3b');
  ctx.fillStyle = patina;
  ctx.fillRect(0, 0, 1024, 256);
  for (let x = 0; x < 1024; x += 64) {
    ctx.fillStyle = '#31221b6e';
    ctx.fillRect(x, 0, 10, 256);
    ctx.fillStyle = '#f8d49c74';
    ctx.fillRect(x + 10, 0, 3, 256);
    ctx.fillStyle = '#e2bd7b27';
    ctx.fillRect(x + 17, 0, 45, 256);
  }
  for (const y of [54, 103, 147, 188, 225, 250]) {
    ctx.fillStyle = '#513a2c43';
    ctx.fillRect(0, y, 1024, 2);
    ctx.fillStyle = '#ffe1ab45';
    ctx.fillRect(0, y + 2, 1024, 1);
  }
  const map = tex(art);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#d8b890', emissiveIntensity: .59,
    roughness: .46, metalness: .46 });
}

function addDome(group) {
  group.add(cyl(17.8, 18.5, 2.7, carved, 0, 38.3, -6, 40),
    cyl(16.9, 16.9, 7.1, plinth, 0, 41, -6, 40),
    cyl(17.95, 17.6, 1.5, carved, 0, 47.4, -6, 40));
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const x = Math.sin(angle), z = Math.cos(angle);
    const pane = box(2.3, 4.35, .26, windowLight, 16.92 * x, 42.08, -6 + 16.92 * z);
    pane.rotation.y = angle;
    const trim = box(1.15, 6.3, 1.27, carved, 16.9 * x, 41.2, -6 + 16.9 * z);
    trim.rotateY(angle + .15);
    trim.position.x += Math.cos(angle) * 2.55;
    trim.position.z -= Math.sin(angle) * 2.55;
    group.add(pane, trim);
  }

  const profile = [[17.5, 0], [17.5, .9], [17.1, 4.3], [15.9, 7.8], [13.7, 11.4], [10.5, 14.5],
    [6.4, 16.4], [3.35, 17.2], [0, 17.5]];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 96), domeMaterial());
  // 放射肋直接压进穹顶网格，远处也能看到金属明暗的节奏。
  const points = dome.geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), z = points.getZ(i);
    const rib = 1 + .036 * Math.max(0, Math.cos(Math.atan2(x, z) * 16)) ** 2;
    points.setX(i, x * rib);
    points.setZ(i, z * rib);
  }
  dome.geometry.computeVertexNormals();
  dome.name = 'fx-dome';
  dome.position.set(0, 48.8, -6);
  group.add(dome, cyl(3.5, 4.4, 1.5, carved, 0, 65.5, -6),
    cyl(2.05, 2.05, 5, amber, 0, 66.7, -6, 12),
    cyl(.47, 3.55, 2.4, gilded, 0, 71.6, -6, 20),
    cyl(.07, .31, 3.1, gilded, 0, 73.9, -6, 12));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    group.add(cyl(.24, .31, 5.2, carved, 2.8 * Math.cos(a), 66.4, -6 + 2.8 * Math.sin(a), 8));
  }
}

function addClock(group) {
  const [art, ctx] = canvas(256, 256);
  ctx.fillStyle = '#251b18';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#d4ac72';
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(i * Math.PI / 6);
    ctx.lineWidth = i % 3 ? 3 : 8;
    ctx.beginPath();
    ctx.moveTo(0, -105);
    ctx.lineTo(0, -88);
    ctx.stroke();
    ctx.restore();
  }
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(88, 92);
  ctx.lineTo(128, 128);
  ctx.lineTo(185, 89);
  ctx.stroke();

  const face = disk(1, 36);
  const positions = face.attributes.position;
  const uv = [];
  for (let i = 0; i < positions.count; i++) uv.push(.5 + positions.getX(i) * .5, .5 + positions.getY(i) * .5);
  face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const clock = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: tex(art) }));
  clock.position.set(0, 36.8, 19.16);
  clock.scale.setScalar(2.55);
  const rim = cyl(3.05, 3.05, .55, gilded, 0, 36.525, 18.85, 36);
  rim.rotation.x = Math.PI / 2;
  group.add(rim, clock);
}

function addRateBoard(group) {
  const [art, ctx] = canvas(1024, 292);
  const texture = tex(art);
  const board = panel(texture, 24, 6.85, .96);
  board.name = 'fx-rate-board';
  board.position.set(-28.5, 5.4, 30.3);
  group.add(box(25, 7.85, 1.1, dark, -28.5, 1.47, 29.68), board);
  let printed, rate = '—', detail = '';
  function paint() {
    const title = t('citySignFxRate') + (detail ? '   /   ' + detail : '');
    const key = title + '\n' + rate;
    if (key === printed) return;
    printed = key;
    ctx.fillStyle = '#211c19';
    ctx.fillRect(0, 0, 1024, 292);
    ctx.strokeStyle = '#a27b47';
    ctx.lineWidth = 7;
    ctx.strokeRect(9, 9, 1006, 274);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '650 43px ' + font;
    ctx.fillStyle = '#dbb786';
    ctx.fillText(title, 512, 61, 925);
    const slots = Math.max(8, rate.length), width = 907 / slots;
    for (let i = 0; i < slots; i++) {
      const x = 58.5 + i * width;
      ctx.fillStyle = '#342b23';
      ctx.fillRect(x, 112, width - 3, 130);
      ctx.fillStyle = '#211b18';
      ctx.fillRect(x, 176, width - 3, 2);
    }
    ctx.fillStyle = '#f0d4a0';
    ctx.font = '700 72px ui-monospace,monospace';
    ctx.fillText(rate, 512, 179, 881);
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return (nextRate, nextDetail) => {
    rate = nextRate;
    detail = nextDetail;
    paint();
  };
}

function addHint(group) {
  const [art, ctx] = canvas(1024, 224);
  const hint = panel(tex(art), 22, 4.8, 1);
  hint.position.set(0, 14.6, 17.4);
  hint.visible = false;
  group.add(hint);
  let printed;
  return (text, strength) => {
    hint.visible = strength > 0;
    if (!hint.visible) return;
    if (text !== printed) {
      printed = text;
      const image = signTex([{ text, color: '#ecd4a4', font: '700 78px ' + font }],
        { w: 1024, h: 224, border: '#c3945c', bg: '#372619', glow: 3 });
      ctx.drawImage(image.image, 0, 0);
      image.dispose();
      hint.material.map.needsUpdate = true;
    }
    hint.material.color.setScalar(.85 + strength * .37);
  };
}

export function buildFx() {
  const group = new THREE.Group();
  const piece = (...args) => group.add(box(...args));
  piece(91, .6, 61, plinth, 0, 0, 4.5);
  piece(89, 5.1, 42.3, plinth, 0, .6, -3.5);
  piece(90, .48, 42.7, carved, 0, 5.55, -3.5);
  for (let i = 0; i < 10; i++) {
    piece(54 - i * .45, .66 + .48 * i, 18 - i * 1.64, i % 2 ? stone : carved, 0, .6, 25.4 - i * .82);
  }
  piece(59.6, 30.3, 31, stone, 0, 6, -9);
  piece(62, 1.9, 33, carved, 0, 36.1, -9);
  piece(59, 1.08, 32, plinth, 0, 37.95, -9);
  piece(57.4, 19.4, .42, dark, 0, 6, 6.85);
  for (const x of [-16, 0, 16]) {
    const width = x ? 8.2 : 10.8;
    piece(width + 1.05, 16, .58, gilded, x, 6, 7.15);
    piece(width, 15.3, .33, dark, x, 6.4, 7.53);
    for (let i = 0; i < 4; i++) {
      piece(width / 4 - .21, 13.7, .13, windowLight, x + (i - 1.5) * width / 4, 7.05, 7.77);
    }
  }

  // 巨柱从高台基连续撑到檐部，柱槽建入圆柱曲面。
  const shaft = new THREE.CylinderGeometry(.97, 1.34, 18.2, 64, 1);
  const points = shaft.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), z = points.getZ(i);
    const flute = 1 - .095 * Math.max(0, Math.cos(Math.atan2(x, z) * 16));
    points.setX(i, x * flute);
    points.setZ(i, z * flute);
  }
  shaft.computeVertexNormals();
  const wash = lightPool('#f8bd7a', 5.1, .78);
  const uplights = new THREE.InstancedMesh(wash.geometry, wash.material, 10);
  uplights.userData.dynamic = true;
  const placement = new THREE.Matrix4().makeScale(.52, 1, 1);
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 5.94;
    piece(3.9, .71, 3.9, plinth, x, 6, 15.1);
    group.add(cyl(1.73, 1.9, .52, carved, x, 6.71, 15.1, 20));
    const column = new THREE.Mesh(shaft, carved);
    column.name = 'fx-column';
    column.position.set(x, 16.32, 15.1);
    group.add(column, cyl(1.66, 1.09, .96, stone, x, 25.37, 15.1, 20));
    piece(3.48, .78, 3.48, carved, x, 26.24, 15.1);
    piece(1.38, .2, .7, amber, x, 6.62, 17.34);
    uplights.setMatrixAt(i, placement.setPosition(x, 8.2, 16.48));
  }
  group.add(uplights);
  piece(61, 1.05, 14, carved, 0, 26.78, 12.05);
  piece(59.6, 3.05, 13.3, dark, 0, 27.8, 12.05);
  piece(63.2, 1.17, 14.85, stone, 0, 30.78, 12.05);
  piece(62, .24, .3, amber, 0, 31.62, 19.58);
  const sign = panel(signTex([{ text: () => t('citySignFx'), color: '#e4b973', blur: 0 }],
    { w: 1024, h: 105, font: '700 79px ' + serif, bg: '#2d2521', border: '#8f6742', glow: 0 }), 32, 3.28, 1);
  sign.position.set(0, 29.32, 18.8);
  group.add(sign);

  const pediment = new THREE.Mesh(prism([[-31.7, 0], [31.7, 0], [0, 12.1]], 6.6), stone);
  pediment.position.set(0, 31.9, 12.1);
  group.add(pediment);
  for (const side of [-1, 1]) {
    const rake = box(34, 1.16, 7, carved, side * 15.75, 37.85, 15.5);
    rake.rotation.z = side * -.365;
    group.add(rake);
    for (let i = 0; i < 7; i++) {
      const x = side * (4.5 + i * 2.36), y = 34.2 - i * .18;
      for (const offset of [-1, 1]) {
        const leaf = new THREE.Mesh(prism([[-.32, 0], [.32, 0], [.53, .87], [0, 1.78], [-.53, .87]], .29), gilded);
        leaf.position.set(x, y, 18.89);
        leaf.rotation.z = side * (offset * .88 - .53);
        group.add(leaf);
      }
    }
  }
  addClock(group);
  addDome(group);

  // 两翼以暖色拱窗、浅浮雕墙垛和低矮女儿墙收边。
  for (const side of [-1, 1]) {
    const x = side * 36.5;
    piece(17, 17.2, 35.5, stone, x, 6, -5.5);
    piece(17.6, 1.25, 36.8, carved, x, 22.7, -5.5);
    piece(17.3, 1.15, 36.5, plinth, x, 23.95, -5.5);
    for (const offset of [-5.3, 0, 5.3]) {
      const arch = [[-1.88, 0], [1.88, 0], ...Array.from({ length: 9 }, (_, i) =>
        [1.88 * Math.cos(i * Math.PI / 8), 6.1 + 1.88 * Math.sin(i * Math.PI / 8)])];
      const opening = new THREE.Mesh(prism(arch, .32), dark);
      opening.position.set(x + offset, 10, 12.3);
      group.add(opening);
      const inset = new THREE.Mesh(prism(arch, .12), windowLight);
      inset.scale.set(.81, .87, 1);
      inset.position.set(x + offset, 10.41, 12.62);
      group.add(inset);
      piece(.21, 6.8, .32, gilded, x + offset, 10.15, 12.76);
      piece(3.57, .26, .51, carved, x + offset, 10.05, 12.68);
      piece(1.15, .55, 35.1, carved, x + offset, 24.1, -5.5);
    }
    for (const z of [1, -9, -19]) {
      piece(.55, 16.2, .55, carved, side * 45.07, 6, z);
      piece(.45, 8.3, 3.35, windowLight, side * 45.04, 10, z + 3.75);
    }
  }

  for (const x of [-40.6, -21, 21, 40.6]) {
    const z = Math.abs(x) > 30 ? 26 : 33;
    piece(1.6, .82, 1.6, plinth, x, .6, z);
    group.add(cyl(.28, .6, 5.9, gilded, x, 1.42, z, 12));
    piece(1.17, 1.52, 1.17, amber, x, 7.3, z);
    group.add(cyl(.17, .93, .72, dark, x, 8.82, z, 8));
    const pool = lightPool('#eab47d', 9, .76);
    pool.position.set(x, .624, z);
    group.add(pool);
  }
  const setRate = addRateBoard(group);
  const approvalHint = addHint(group);
  return { group, anchor: new THREE.Vector3(0, 83, -6), hub: new THREE.Vector3(0, 17, 14),
    beamTarget: new THREE.Vector3(0, 74, -6), setRate, approvalHint };
}
