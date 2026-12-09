import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { lang } from '../../world/i18n-city.js';
import { batch, instance, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { EQUIPMENT_MS, counterEquipmentPose } from './settlement-props.js';

const cities = [
  ['布鲁塞尔', 'Brussels', 'Europe/Brussels'],
  ['纽约', 'New York', 'America/New_York'],
  ['新加坡', 'Singapore', 'Asia/Singapore'],
  ['伦敦', 'London', 'Europe/London'],
].map(([zh, en, timeZone]) => ({
  zh, en, clock: new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }),
}));

export function addCarpet(scene) {
  const random = rng(197);
  const { texture } = canvasTexture(1024, 640, (ctx, w, h) => {
    ctx.fillStyle = '#223338';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 ? '#0002' : '#fff1';
      ctx.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 6500; i++) {
      ctx.fillStyle = random() < .5 ? '#c79a5c22' : '#0a121b44';
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1);
    }
    for (const [inset, color, width] of [[14, '#927456', 3], [25, '#354749', 16], [36, '#927456', 2]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    }
    ctx.fillStyle = '#a28767';
    const diamond = (x, y) => {
      ctx.beginPath();
      ctx.moveTo(x, y - 5); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 7, y);
      ctx.closePath(); ctx.fill();
    };
    for (let x = 25; x < w - 15; x += 22) {
      diamond(x, 25);
      diamond(x, h - 25);
    }
    for (let y = 47; y < h - 30; y += 22) {
      diamond(25, y);
      diamond(w - 25, y);
    }
  });
  texture.anisotropy = 8;
  mesh(scene, new THREE.PlaneGeometry(12.72, 7.6).rotateX(-Math.PI / 2),
    surface('#c1c3c0', { map: texture, roughness: .98 }), -2.25, .017, 4.64);
}

export function addWallDisplays(scene, add, brass, ebony) {
  // 右组挂在主牌和门廊之间，给展开的成交流水留出空间。
  const layouts = [[-9.59, 4.49, 3.37, 2.09, 0], [4.61, 5.67, 2.77, 1.72, 2]];
  const panels = layouts.map(([x, y, width, height, first], index) => {
    // 钟面和牌价共用一张纹理，外框进入大厅的黄铜与木饰面实例。
    add(brass, x, y, -4.06, width, height, .23);
    add(ebony, x, y, -3.924, width - .09, height - .09, .06);
    const art = canvasTexture(768, 468);
    art.texture.anisotropy = 8;
    mesh(scene, new THREE.PlaneGeometry(width - .16, height - .13),
      new THREE.MeshBasicMaterial({ map: art.texture, toneMapped: false }), x, y, -3.891);
    return { art, first, inverse: index === 1 };
  });

  return function paint(now, rate) {
    const zh = lang() === 'zh';
    for (const { art, first, inverse } of panels) {
      art.redraw((ctx, w, h) => {
        ctx.fillStyle = '#172322';
        ctx.fillRect(0, 0, w, h);
        for (let col = 0; col < 2; col++) {
          const city = cities[first + col];
          const x = (col + .5) * w / 2, y = 155;
          const [hour, minute] = city.clock.formatToParts(now).filter(part => part.type !== 'literal').map(part => Number(part.value));
          for (const [radius, color] of [[115, '#99764c'], [107, '#121b20']]) {
            ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fillStyle = color; ctx.fill();
          }
          for (let i = 0; i < 12; i++) {
            const a = i * Math.PI / 6;
            ctx.beginPath();
            ctx.moveTo(x + Math.sin(a) * 94, y - Math.cos(a) * 94);
            ctx.lineTo(x + Math.sin(a) * 83, y - Math.cos(a) * 83);
            ctx.strokeStyle = i % 3 ? '#b09c77' : '#e3c592';
            ctx.lineWidth = i % 3 ? 3 : 5; ctx.stroke();
          }
          for (const [a, length, width] of [[(hour + minute / 60) / 12, 48, 9], [minute / 60, 75, 5]]) {
            ctx.beginPath(); ctx.moveTo(x, y);
            ctx.lineTo(x + Math.sin(a * Math.PI * 2) * length, y - Math.cos(a * Math.PI * 2) * length);
            ctx.strokeStyle = '#e3c592'; ctx.lineWidth = width; ctx.stroke();
          }
          ctx.textAlign = 'center'; ctx.font = '600 62px Georgia, "PingFang SC", serif';
          ctx.fillStyle = '#e3c592'; ctx.fillText(zh ? city.zh : city.en, x, 337, 340);
        }
        ctx.fillStyle = '#10191c';
        ctx.fillRect(12, 364, w - 24, 94);
        ctx.strokeStyle = '#806947'; ctx.lineWidth = 3;
        ctx.strokeRect(12, 364, w - 24, 94);
        const quote = Number.isFinite(rate) && rate > 0 ? (inverse ? 1 / rate : rate).toFixed(5) : '—';
        const [base, target] = inverse ? ['USDC', 'EURC'] : ['EURC', 'USDC'];
        ctx.fillStyle = '#8cc5b4'; ctx.font = '600 54px monospace';
        ctx.fillText(zh ? '牌价' : 'Rate', 102, 430, 148);
        ctx.fillText('1 ' + base + ' ≈ ' + quote + ' ' + target, 468, 430, 530);
      });
    }
  };
}

export function addEntryProps(add, { ebony, brass, limestone, ivory, green, column, box }) {
  const stem = surface('#455943');
  const leaf = surface('#e1e9c7', { roughness: .6, side: THREE.DoubleSide });
  // 折起叶脊，用六个三角面形成一片有厚薄明暗的叶。
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, -.24, .33, 0, -.20, .67, 0, 0, 1, 0,
    .20, .67, 0, .24, .33, 0, 0, .52, .15,
  ], 3));
  blade.setIndex([0, 6, 1, 1, 6, 2, 2, 6, 3, 3, 6, 4, 4, 6, 5, 5, 6, 0]);
  blade.computeVertexNormals();
  const random = rng(491);
  for (const [x, z] of [[4.84, -2.74], [8.99, -2.74]]) {
    add(green, x, .39, z, .70, .76, .70, column);
    add(brass, x, .75, z, .76, .09, .76, column);
    add(ebony, x, .80, z, .67, .016, .67, column);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, dx = Math.cos(a), dz = Math.sin(a);
      const height = 1.27 + random() * .52;
      add(stem, x + dx * .12, .74 + height / 2, z + dz * .12, .026, height, .026, column, 0, -a, -.14);
      for (let j = 0; j < 4; j++) {
        const yaw = -a + (j % 2 ? .64 : -.52);
        const size = .53 + random() * .31;
        add(leaf, x + dx * .18, 1.17 + j * .29 + i % 3 * .095, z + dz * .18,
          size, size, size, blade, 0, yaw, -1.02 + j * .20,
          ['#416645', '#4b714e', '#5d8052'][i % 3]);
      }
    }
  }

  const x = 6.85, z = 2.40;
  add(ebony, x, .10, z, 1.58, .19, .64);
  add(green, x, .61, z, 1.42, .93, .49);
  add(limestone, x, 1.13, z, 1.83, .18, .84);
  add(ebony, x, .91, z + .257, 1.35, .25, .041);
  add(brass, x, .92, z + .282, .42, .029, .027);
  add(ebony, x + .43, 1.244, z - .15, .59, .049, .41);
  for (const [dx, dz, yaw] of [[-.42, .06, -.10], [.41, -.15, 0]]) {
    add(ivory, x + dx, 1.275, z + dz, .39, .022, .30, box, 0, yaw);
    for (let i = 0; i < 3; i++) add(ebony, x + dx, 1.287, z + dz + i * .058 - .058, .25, .002, .009, box, 0, yaw);
  }
  add(brass, x - .12, 1.254, z + .11, .023, .18, .023, column, .65, .35, -1.14);
}

export function addCounterEquipment(scene, add, counters, { ebony, brass, enamel, ivory, column, box }) {
  const housing = surface('#899996', { roughness: .47, metalness: .24 });
  const indicator = new THREE.MeshBasicMaterial({ color: '#79b9a3' });
  const diffuser = new THREE.MeshBasicMaterial({ color: '#ddb87a' });
  const ribs = batch(scene, box, brass, counters.length * 4);
  const receipts = batch(scene, box, ivory, counters.length);
  ribs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  receipts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const previousAges = Array(counters.length);
  const paper = new THREE.Object3D();
  const printerOffset = i => i === counters.length - 1 ? -.22 : .97;
  const rollerY = 1.50, rollerZ = .385;
  for (const [i, x] of counters.entries()) {
    const counter = x - .96, printer = x + printerOffset(i);
    // 点钞机的深色凹槽露出传动滚轮，打印机的细槽朝向顾客。
    add(housing, counter, 1.495, .075, .72, .36, .53);
    add(ebony, counter, 1.504, .345, .58, .176, .046);
    add(ebony, counter, rollerY, rollerZ, .11, .45, .11, column, 0, 0, Math.PI / 2);
    add(housing, counter, 1.383, .363, .64, .105, .13);
    add(ebony, counter, 1.686, .084, .44, .025, .18, box, -.12);
    add(indicator, counter, 1.705, .086, .17, .009, .035);
    add(ivory, counter, 1.670, -.15, .43, .043, .25, box, -.26);
    add(housing, printer, 1.432, .10, .60, .24, .49);
    add(ebony, printer, 1.548, .10, .60, .075, .49);
    add(ebony, printer, 1.507, .35, .43, .034, .018);
    add(indicator, printer + .20, 1.589, .23, .09, .009, .035);

    // 结算柜台的台灯靠玻璃摆放，设备集中在队列左侧。
    const closing = i === counters.length - 1;
    const lampX = x + (closing ? -1.07 : .45), lampZ = closing ? -.29 : .11;
    add(brass, lampX, 1.343, lampZ, .24, .066, .19, column);
    add(brass, lampX, 1.56, lampZ - .01, .036, .39, .036, column, -.16);
    add(enamel, lampX, 1.764, lampZ - .034, .38, .15, .22, column);
    add(diffuser, lampX, 1.693, lampZ - .034, .29, .026, .18, column);
  }
  function frame(ms, started) {
    let printed = 0;
    counters.forEach((x, i) => {
      const age = ms - started[i];
      const current = age >= 0 && age < EQUIPMENT_MS ? age : -1;
      const changed = previousAges[i] !== current;
      if (!changed && current === -1) return;
      const { angle, feed, drop } = counterEquipmentPose(current);
      if (changed) {
        previousAges[i] = current;
        for (let j = 0; j < 4; j++) {
          const a = angle + j * Math.PI / 2;
          instance(ribs, i * 4 + j, x - .96, rollerY + Math.cos(a) * .055, rollerZ + Math.sin(a) * .055, .36, .019, .019);
        }
      }
      if (feed === 0) return;
      const length = feed * .21;
      paper.position.set(x + printerOffset(i), 1.507 - length * .08 - drop * .17, .357 + length * .48 + drop * .07);
      paper.rotation.x = .16 + drop * 1.27;
      paper.scale.set(.29, .008, length);
      paper.updateMatrix();
      receipts.setMatrixAt(printed++, paper.matrix);
    });
    if (printed) receipts.instanceMatrix.needsUpdate = true;
    receipts.count = printed;
  }
  frame(0, counters.map(() => -Infinity));
  return frame;
}
