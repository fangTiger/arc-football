import { dressing, lightPool } from '../interior-dressing.js';
import { batch, cube, instance, lit, surface } from '../market-scene.js';

export function dressRegistry(scene, { left, right, back, front, height }) {
  const pier = surface('#756f64', { emissive: '#70553d', emissiveIntensity: .19 });
  const dark = surface('#303837');
  const bronze = surface('#94724e', { metalness: .39, roughness: .46 });
  const glass = surface('#3b5157', { metalness: .23, roughness: .31, emissive: '#537378', emissiveIntensity: .30 });
  const warm = lit('#d0a472'), cool = lit('#8cabb0');
  const width = right - left, center = (left + right) / 2;
  const depth = front - back, mid = (front + back) / 2;
  const deckY = 8.16;
  const cabinetZ = back + .42;
  const archive = batch(scene, cube, lit('#ffffff'), 88);
  archive.name = '身份档案灯格';

  dressing(scene, ({ box, graphic, ground }) => {
    // 档案柜的每盏灯单独着色，实时抽屉仍在原来的地面柜内处理拾取。
    box(dark, center, 12.90, cabinetZ, width - 3.5, 8.74, .52);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 11; col++) {
      const i = row * 11 + col, x = center + (col - 5) * 2.85, y = 9.33 + row * 1.02;
      box(bronze, x, y, cabinetZ + .34, 2.63, .91, .24);
      box(dark, x, y, cabinetZ + .467, 2.49, .76, .085);
      box(pier, x, y, cabinetZ + .516, 2.34, .63, .065);
      box(bronze, x - .53, y - .037, cabinetZ + .57, .76, .077, .063);
      instance(archive, i, x + .76, y + .126, cabinetZ + .574, .31, .132, .061,
        ['#daad71', '#a1bea9', '#e5bd80', '#b69266', '#85adad'][(i * 13 + row * 3) % 5]);
    }
    box(bronze, center, 17.08, cabinetZ + .34, width - 2.52, .19, .47);
    box(warm, center, 17.22, cabinetZ + .29, width - 3.04, .065, .35);
    box(pier, center, deckY, back + .83, width, .50, 1.64);
    box(bronze, center, deckY - .20, back + 1.64, width, .12, .27);
    box(warm, center, deckY - .29, back + 1.62, width - .38, .056, .13);

    for (const side of [-1, 1]) {
      const x = (side < 0 ? left : right) - side * 1.6;
      const edge = x - side * 1.47;
      box(dark, x, deckY, mid, 3.2, .63, depth);
      box(bronze, edge, deckY - .22, mid, .16, .16, depth);
      box(warm, edge + side * .12, deckY - .36, mid, .087, .054, depth);
      box(bronze, edge, deckY + 1.36, mid, .12, .13, depth);
      box(dark, edge, deckY + .41, mid, .095, .09, depth);
      for (let z = back + .4; z < front; z += .68) box(bronze, edge, deckY + .90, z, .08, .94, .079);
      for (let z = back + 1.2; z < front; z += 6.4) {
        box(pier, edge + side * .29, 4.05, z, .70, 8.1, .84);
        box(dark, edge + side * .29, .28, z, .96, .56, 1.01);
        box(bronze, edge + side * .29, 7.67, z, .98, .23, 1.05);
        box(pier, edge + side * .29, 13.89, z, .58, 10.84, .69);
        box(glass, x + side * 1.28, 13.04, z + 2.87, .16, 5.55, 4.21);
        for (const dz of [-2.1, 0, 2.1]) box(bronze, x + side * 1.14, 13.04, z + 2.87 + dz, .14, 5.66, .09);
        for (const y of [10.24, 12.1, 14.0, 15.84]) box(bronze, x + side * 1.13, y, z + 2.87, .15, .095, 4.33);
      }
    }

    // 光井沿中轴拉开大厅纵深，斜面线脚与冷色夹层玻璃形成明暗层次。
    box(dark, center, height - .30, mid, 17.8, .50, depth);
    box(glass, center, height - .57, mid, 12.15, .08, depth - 1.3);
    for (const offset of [-8.3, -6.08, 6.08, 8.3]) {
      box(bronze, center + offset, height - .76, mid, .28, .34, depth);
      box(Math.abs(offset) > 8 ? warm : cool, center + offset, height - .94, mid, .085, .041, depth - .35);
    }
    for (let z = back + .8; z < front; z += 4.2) {
      box(pier, center, height - 1.08, z, width, .33, .40);
      box(bronze, center, height - 1.27, z, 12.3, .11, .26);
      for (const side of [-1, 1]) {
        box(dark, center + side * 11.25, height - 1.25, z + 1.84, 4.3, .38, 2.55);
        box(warm, center + side * 11.25, height - 1.45, z + 1.84, 3.85, .043, .11);
      }
    }
    for (const [x, z] of [[-8.8, -1.3], [-1.8, 2.25], [3.1, .05], [9.55, .15]]) {
      box(bronze, x, (height + 7.99) / 2, z, .057, height - 7.99, .057);
    }
    const glow = graphic(128, 128, lightPool, { transparent: true });
    for (const x of [center - 6.1, center + 6.1]) ground(glow, x, .009, 11.5, 4.3, 16.0);
  });
}
