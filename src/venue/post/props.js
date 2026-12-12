import * as THREE from 'three';
import { batch, cube, instance, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { rng } from '../../render/textures.js';
import { lang } from '../../world/i18n-city.js';
import { dressing } from '../interior-dressing.js';

export const SCALE_PAN = [-2.97, 1.49, 2.49];
export const SCALE_TRAVEL = .046;

const plane = new THREE.PlaneGeometry();
const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 16);
const wheel = new THREE.CylinderGeometry(.5, .5, 1, 12).rotateZ(Math.PI / 2);
const box = (root, material, x, y, z, w, h, d) => mesh(root, cube, material, x, y, z, w, h, d);
const cubes = (root, material, pieces) => {
  const group = batch(root, cube, material, pieces.length);
  pieces.forEach((piece, i) => instance(group, i, ...piece));
};

function paper(root, width, height, x, y, z, paint) {
  const art = canvasTexture(640, Math.round(640 * height / width));
  art.texture.anisotropy = 8;
  mesh(root, plane, new THREE.MeshBasicMaterial({ map: art.texture, toneMapped: false }), x, y, z, width, height);
  return () => art.redraw(paint);
}

function postalScale(scene, green, iron, gold) {
  const [x, top, z] = SCALE_PAN;
  const base = 1.24;
  box(scene, iron, x, base + .025, z, 1.08, .05, .71);
  box(scene, green, x, base + .089, z, 1.02, .13, .66);
  const pan = new THREE.Group();
  pan.position.set(x, top, z);
  scene.add(pan);
  box(pan, gold, 0, -.031, 0, 1.05, .05, .66);
  box(pan, surface('#8a9285', { metalness: .32, roughness: .48 }), 0, -.007, 0, .975, .014, .585);
  mesh(scene, cylinder, iron, x, base + .165, z, .17, .09, .17);

  // 表盘只显示秤的行程，避免把交易金额解释成实际重量。
  const dial = new THREE.Group();
  dial.position.set(x, 1.39, z + .34);
  dial.rotation.x = -.49;
  scene.add(dial);
  const bezel = new THREE.CylinderGeometry(.5, .5, 1, 20).rotateX(Math.PI / 2);
  mesh(dial, bezel, iron, 0, 0, 0, .31, .31, .09);
  mesh(dial, bezel, gold, 0, 0, .048, .281, .281, .014);
  const { texture } = canvasTexture(192, 192, (ctx, w) => {
    ctx.translate(w / 2, w / 2);
    ctx.fillStyle = '#c9ac7d';
    ctx.fillRect(-w / 2, -w / 2, w, w);
    ctx.strokeStyle = '#514737';
    for (let i = 0; i <= 8; i++) {
      const angle = (i - 4) * Math.PI / 10;
      ctx.beginPath();
      ctx.moveTo(70 * Math.sin(angle), -70 * Math.cos(angle));
      ctx.lineTo(84 * Math.sin(angle), -84 * Math.cos(angle));
      ctx.lineWidth = i % 4 ? 3 : 5;
      ctx.stroke();
    }
  });
  mesh(dial, new THREE.CircleGeometry(.5, 20), new THREE.MeshBasicMaterial({ map: texture }), 0, 0, .058, .262, .262);
  const pivot = new THREE.Group();
  dial.add(pivot);
  box(pivot, surface('#793d30'), 0, .051, .063, .014, .12, .007);
  mesh(dial, bezel, iron, 0, 0, .067, .033, .033, .013);
  return load => {
    pan.position.y = top - SCALE_TRAVEL * load;
    pivot.rotation.z = 1.24 - 2.09 * load;
  };
}

function stampTools(scene, dark, gold, iron, wood) {
  const plinth = [];
  const handles = batch(scene, cylinder, wood, 4);
  const grips = batch(scene, new THREE.SphereGeometry(.5, 10, 6), wood, 4);
  const collars = batch(scene, cylinder, gold, 4);
  for (let i = 0; i < 4; i++) {
    const x = -.26 + i * .246, z = 2.38, base = 1.278, height = .12 + i % 2 * .035;
    plinth.push([x, base + .023, z, .158, .046, .136]);
    instance(collars, i, x, base + .054, z, .094, .033, .094);
    instance(handles, i, x, base + .048 + height / 2, z, .073, height, .073);
    instance(grips, i, x, base + .06 + height, z, .118, .085, .108);
  }
  plinth.push([.115, 1.259, 2.38, .98, .038, .29]);
  cubes(scene, dark, plinth);
  cubes(scene, iron, [[.27, 1.266, 2.79, .59, .052, .31], [.27, 1.27, 2.96, .47, .058, .034]]);
  box(scene, gold, .27, 1.293, 2.79, .56, .014, .28);
  box(scene, surface('#613638', { roughness: .96 }), .27, 1.303, 2.79, .49, .018, .213);
}

function posters(scene, wood) {
  const x = 6.96, z = -5.94;
  cubes(scene, wood, [[x, 3.83, z, 2.70, 1.69, .16], [x, 2.34, z, 2.46, 1.18, .16]]);
  const postage = paper(scene, 2.56, 1.55, x, 3.83, z + .084, (ctx, w, h) => {
    const zh = lang() === 'zh';
    ctx.fillStyle = '#d4bf99';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#344a40';
    ctx.fillRect(0, 0, w, 106);
    ctx.fillStyle = '#f0dfbd';
    ctx.font = 'bold 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(zh ? '邮资表' : 'POSTAGE', w / 2, 78);
    const labels = zh ? ['信件', '明信片', '包裹'] : ['Letter', 'Postcard', 'Parcel'];
    for (let i = 0; i < labels.length; i++) {
      const y = 156 + i * 86;
      ctx.strokeStyle = '#6b7a64';
      ctx.lineWidth = 2;
      ctx.strokeRect(36, y - 30, w - 72, 72);
      ctx.fillStyle = ctx.strokeStyle = '#344a40';
      ctx.lineWidth = 5;
      ctx.strokeRect(60, y - 16, 66, 45);
      ctx.beginPath();
      if (i === 0) {
        ctx.moveTo(60, y - 16); ctx.lineTo(93, y + 8); ctx.lineTo(126, y - 16);
      } else if (i === 1) {
        ctx.rect(104, y - 10, 14, 12);
        ctx.moveTo(95, y + 19); ctx.lineTo(117, y + 19);
      } else {
        ctx.moveTo(84, y - 16); ctx.lineTo(84, y + 29);
        ctx.moveTo(102, y - 16); ctx.lineTo(102, y + 29);
      }
      ctx.stroke();
      ctx.font = '600 50px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(labels[i], 170, y + 22);
    }
  });
  const map = paper(scene, 2.32, 1.04, x, 2.34, z + .084, (ctx, w, h) => {
    ctx.fillStyle = '#cfbc98';
    ctx.fillRect(0, 0, w, h);
    const random = rng(131);
    for (let row = 0; row < 6; row++) for (let col = 0; col < 13; col++) {
      const bx = 21 + col * 46 + row % 2 * 9, by = 14 + row * 36;
      ctx.fillStyle = (row + col) % 4 === 0 ? '#7b9074' : '#ae9e7c';
      ctx.fillRect(bx, by, 28 + 9 * random(), 24 + 6 * random());
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#497980';
    ctx.lineWidth = 39;
    ctx.beginPath();
    ctx.moveTo(263, -30); ctx.bezierCurveTo(502, 68, 192, 146, 432, 210);
    ctx.bezierCurveTo(528, 242, 482, 301, 565, h + 24);
    ctx.stroke();
    ctx.strokeStyle = '#ac5c40';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(98, 74); ctx.lineTo(177, 91); ctx.lineTo(173, 203);
    ctx.lineTo(514, 184); ctx.lineTo(557, 82);
    ctx.stroke();
    ctx.fillStyle = '#8e4936';
    for (const [px, py] of [[98, 74], [173, 203], [514, 184], [557, 82]]) {
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#344a40';
    ctx.fillRect(0, h - 64, w, 64);
    ctx.fillStyle = '#f0dfbd';
    ctx.font = 'bold 49px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lang() === 'zh' ? '城市邮路图' : 'CITY POSTAL MAP', w / 2, h - 13);
  });
  return () => { postage(); map(); };
}

function floorProps(scene, iron, gold, dark) {
  const painted = surface('#753f34', { metalness: .24, roughness: .47 });
  const canvas = surface('#c1a581', { roughness: .97 });
  const wicker = surface('#a98153', { roughness: .91 });
  const paperStock = surface('#e1c9a1');
  const mailbox = [-7.65, -3.57], cart = [-6.18, -.81];
  const [mx, mz] = mailbox, [cx, cz] = cart;
  const basketPanels = [], basketSlats = [], envelopes = [];
  const wovenSides = surface('#70573e');
  const bz = -4.095;
  for (const bx of [-5.96, -4.97]) {
    // 筐口朝向通道，垒起的信件在分拣台后仍可辨认。
    basketPanels.push([bx, .065, bz, .83, .11, .44]);
    for (const side of [-1, 1]) {
      basketPanels.push([bx + side * .384, .22, bz, .062, .35, .44],
        [bx, .22, bz + side * .192, .79, .35, .056]);
      basketSlats.push([bx, .376, bz + side * .202, .85, .056, .066],
        [bx + side * .40, .376, bz, .062, .056, .44]);
    }
    for (let j = 0; j < 13; j++) {
      basketSlats.push([bx - .36 + j * .06, .222, bz + .23, .026, .30, .027]);
    }
    for (let j = 0; j < 5; j++) {
      envelopes.push([bx + (j % 2 - .5) * .29, .30 + j * .034, bz - .07 + j * .025,
        .46, .033, .25, undefined, j * .16]);
    }
  }
  cubes(scene, wovenSides, basketPanels);
  cubes(scene, wicker, basketSlats);

  const cartMetal = [
    [cx, .19, cz, 1.01, .074, .70],
    [cx + .52, .99, cz, .07, .06, .73],
    [cx, .77, cz - .34, 1.07, .052, .054], [cx, .77, cz + .34, 1.07, .052, .054],
    [cx - .50, .77, cz, .052, .052, .70], [cx + .50, .77, cz, .052, .052, .70],
  ];
  const fabric = [[cx, .26, cz, .92, .10, .60]];
  for (const side of [-1, 1]) {
    fabric.push([cx, .51, cz + side * .306, .98, .48, .055], [cx + side * .471, .51, cz, .059, .48, .57]);
    for (const end of [-1, 1]) {
      const y = end === 1 ? .59 : .49;
      cartMetal.push([cx + end * .5, y, cz + side * .334, .047, y * 2 - .27, .048]);
    }
  }
  const wheels = batch(scene, wheel, dark, 4);
  const hubs = batch(scene, wheel, gold, 4);
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    const i = wheels.count;
    instance(wheels, i, cx + end * .365, .13, cz + side * .295, .073, .26, .26, undefined, Math.PI / 2);
    instance(hubs, i, cx + end * .365, .13, cz + side * .329, .024, .12, .12, undefined, Math.PI / 2);
  }
  const seams = [[cx, .716, cz + .34, .94, .021, .021], [cx, .418, cz + .34, .94, .021, .021],
    [cx - .17, .798, cz, .048, .023, .33], [cx + .23, .738, cz - .12, .043, .023, .30]];
  for (const dx of [-.35, .35]) seams.push([cx + dx, .52, cz + .342, .036, .41, .022]);
  cubes(scene, wicker, seams);
  cubes(scene, canvas, fabric);
  envelopes.push([cx - .17, .62, cz, .45, .34, .30, undefined, .21],
    [cx + .23, .59, cz - .12, .39, .28, .26, undefined, -.13]);
  cubes(scene, paperStock, envelopes);

  cartMetal.push([mx, .062, mz, .81, .12, .67], [mx, 1.04, mz + .281, .55, .092, .035]);
  cubes(scene, iron, cartMetal);
  box(scene, painted, mx, .64, mz, .72, 1.14, .53);
  const roof = new THREE.CylinderGeometry(.38, .38, .55, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  mesh(scene, roof, painted, mx, 1.20, mz, 1, .67, 1);
  cubes(scene, gold, [[mx, 1.102, mz + .282, .62, .047, .051], [mx, .445, mz + .287, .12, .026, .042]]);
  return paper(scene, .53, .23, mx, .75, mz + .269, (ctx, w, h) => {
    ctx.fillStyle = '#512f2b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e2c493';
    ctx.textAlign = 'center';
    ctx.font = 'bold 139px system-ui, sans-serif';
    ctx.fillText(lang() === 'zh' ? '邮筒' : 'POST', w / 2, h * .69);
  });
}

function rubberMat(scene) {
  const { texture } = canvasTexture(512, 208, (ctx, w, h) => {
    ctx.fillStyle = '#303a35';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#526056';
    ctx.lineWidth = 3;
    ctx.strokeRect(13, 12, w - 26, h - 24);
    for (let y = 24; y < h - 19; y += 8) {
      ctx.fillStyle = '#232c28';
      ctx.fillRect(22, y, w - 44, 4);
      ctx.fillStyle = '#424d45';
      ctx.fillRect(22, y + 4, w - 44, 1);
    }
  });
  texture.anisotropy = 8;
  box(scene, surface('#c1c3b6', { map: texture, roughness: 1 }), -1.63, .016, 3.74, 4.27, .032, 1.28);
}

export function addPostProps(scene, { green, dark, iron, gold, wood }) {
  const setScaleLoad = postalScale(scene, green, iron, gold);
  stampTools(scene, dark, gold, iron, wood);
  const paintPosters = posters(scene, wood);
  const paintMailbox = floorProps(scene, iron, gold, dark);
  rubberMat(scene);
  dressing(scene, ({ box, label }) => {
    // 邮袋靠墙暂存，架前保留通往柜台的排队空间。
    const canvas = surface('#8e7257', { roughness: .91 });
    const jute = surface('#a49270', { roughness: .93 });
    const leather = surface('#655544');
    const x = 8.16, z = -.66;
    box(wood, x, 1.49, z, .18, 2.65, 3.11);
    for (const y of [.23, 1.23, 2.23]) {
      box(wood, x - .36, y, z, .92, .12, 3.18);
      box(gold, x - .84, y, z, .05, .04, 3.2);
    }
    for (const dz of [-1.49, 0, 1.49]) box(dark, x - .75, 1.21, z + dz, .095, 2.43, .085);
    for (const [i, dz] of [-1.09, -.51, .48, 1.05].entries()) {
      const y = i % 2 ? 1.54 : .55;
      box(i % 2 ? canvas : jute, x - .39, y, z + dz, .55, .54, .45).rotation.x = i % 3 * .075;
      box(leather, x - .684, y, z + dz, .04, .51, .093);
      box(gold, x - .713, y + .10, z + dz, .018, .107, .15);
    }
    label(1.83, .33, x - .86, 2.69, z, '邮袋暂存', 'MAILBAG HOLD', '#294039').rotation.y = -Math.PI / 2;
  });
  let language;
  return {
    setScaleLoad,
    localize() {
      const next = lang();
      if (language === next) return;
      language = next;
      paintPosters();
      paintMailbox();
    },
  };
}
