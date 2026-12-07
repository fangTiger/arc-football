import { CylinderGeometry } from 'three';
import { batch, cube, instance, lit, mesh, surface } from '../../venue/market-scene.js';
import { stampPress } from '../../venue/post/station.js';

export function dressWorkroom(scene, { frame, gold, wood, green, dark }, quality) {
  const box = (mat, x, y, z, w, h, d) => mesh(scene, cube, mat, x, y, z, w, h, d);
  const plaster = surface('#a49678');
  box(plaster, -.5, 2.8, -4.78, 18, 5.6, .24);
  box(green, -.5, .97, -4.60, 18, 1.94, .16);
  box(wood, -.5, .13, -4.48, 18, .25, .13);
  box(gold, -.5, 1.93, -4.48, 18, .06, .13);
  box(plaster, -6.6, 2.8, -.8, .24, 5.6, 8);
  box(green, -6.42, .97, -.8, .16, 1.94, 8);

  // 分拣格的背板、隔板和信堆分别批量绘制。
  const rackX = -.65, rackZ = -4.19, rackY = 1.86, columns = 11, rows = 3;
  const cellW = .83, cellH = .49, rackW = columns * cellW, rackH = rows * cellH;
  box(dark, rackX, rackY + rackH / 2, rackZ - .29, rackW + .16, rackH + .18, .15);
  const shelves = batch(scene, cube, wood, columns + rows + 2);
  const tabs = batch(scene, cube, gold, columns * rows);
  const papers = batch(scene, cube, surface('#fff1d2'), columns * rows + 13);
  for (let row = 0; row <= rows; row++) {
    instance(shelves, row, rackX, rackY + row * cellH, rackZ, rackW + .19, .075, .64);
  }
  for (let col = 0; col <= columns; col++) {
    instance(shelves, rows + 1 + col, rackX - rackW / 2 + col * cellW, rackY + rackH / 2,
      rackZ, .058, rackH, .59);
  }
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const x = rackX + (col - (columns - 1) / 2) * cellW, y = rackY + row * cellH;
    instance(tabs, tabs.count, x, y, rackZ + .328, .18, .038, .02);
    if ((row + col * 2) % 5 < 2) continue;
    instance(papers, papers.count, x - .10, y + .092, rackZ + .10,
      .48, .035 + (row + col) % 3 * .025, .36, col % 3 ? '#ddbd97' : '#d4decb', Math.sin(col) * .11);
  }

  const pressX = -5.15;
  const press = stampPress(scene, frame, gold, green, [pressX, 1.24, -.29]);
  const knob = new CylinderGeometry(.5, .5, 1, quality === 'high' ? 28 : 16);
  mesh(press, knob, lit('#e5aa61'), 0, 1.17, 0, .26, .10, .26);
  for (const [x, z, rotation, count] of [[4.29, -.29, .055, 7], [3.25, -.29, -.09, 6]]) {
    box(gold, x, 1.272, z, .97, .055, .61);
    for (const side of [-1, 1]) box(wood, x + side * .47, 1.337, z, .056, .13, .63);
    box(wood, x, 1.337, z - .31, .97, .13, .055);
    for (let i = 0; i < count; i++) {
      instance(papers, papers.count, x + (i % 2 ? -.027 : .02), 1.31 + i * .019, z + .02,
        .76, .016, .49, i % 3 ? '#fce4bb' : '#b6c7b3', rotation + i * .022);
    }
  }
}
