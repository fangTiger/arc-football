import * as THREE from 'three';
import { lang, t } from '../../world/i18n-city.js';
import { formatGoldPrice } from './rules.js';
import { cube, lit, mesh } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

const labels = ['goldOpen', 'goldHigh', 'goldLow', 'goldClose'];

export function createGoldBoard(scene, brass, wood) {
  const group = new THREE.Group();
  group.position.set(0, 5.53, -5.55);
  group.scale.setScalar(1.24);
  scene.add(group);
  mesh(group, cube, brass, 0, 0, 0, 9.7, 3.28, .24);
  mesh(group, cube, wood, 0, 0, .14, 9.52, 3.08, .12);
  const header = canvasTexture(1600, 540);
  const faceMaterial = new THREE.MeshBasicMaterial({ map: header.texture });
  mesh(group, new THREE.PlaneGeometry(9.4, 3), faceMaterial, 0, 0, .206);
  const seam = lit('#110b09');

  const geometry = new THREE.PlaneGeometry(.595, .81);
  function createCell() {
    const root = new THREE.Group();

    group.add(root);
    const art = canvasTexture(160, 184);
    const mat = new THREE.MeshBasicMaterial({ map: art.texture, side: THREE.DoubleSide });
    mesh(root, geometry, mat, 0, 0, 0);
    mesh(root, cube, seam, 0, 0, .012, .595, .031, .008);
    return { root, art, value: '', next: '', start: 0, end: 0 };
  }

  const cells = [];
  let previous, score, target, display;
  function paintCell(cell, value) {
    if (value === cell.value) return;
    cell.value = value;
    cell.art.redraw((ctx, w, h) => {
      ctx.fillStyle = '#241b16';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#382a1d';
      ctx.fillRect(0, 1, w, h / 2);
      ctx.fillStyle = '#fff1bc';
      ctx.font = '700 134px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value, w / 2, h * .52);
    });
  }

  function paintHeader() {
    if (!score) return;
    const language = lang();
    const values = [score.open, score.high, score.low, score.close].map(formatGoldPrice);
    const key = language + values.join('/');
    if (key === previous) return;
    previous = key;
    header.redraw((ctx, w, h) => {
      ctx.fillStyle = '#171310';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ebc27b';
      ctx.textAlign = 'center';
      ctx.font = '700 61px Georgia, "PingFang SC", serif';
      ctx.font = '600 41px ui-monospace, monospace';
      ctx.fillText('1 cirBTC ≈', 168, 277, 260);
      ctx.fillText('USDC', w - 164, 277);
      ctx.fillText(t('goldPrice'), w / 2, 106);
      ctx.strokeStyle = '#7f6542';
      ctx.beginPath();
      ctx.moveTo(48, 373);
      ctx.lineTo(w - 48, 373);
      ctx.stroke();
      values.forEach((value, i) => {
        const x = w * (.1375 + i * .242);
        ctx.fillStyle = '#e0b878';
        ctx.font = '600 35px system-ui, sans-serif';
        ctx.fillText(t(labels[i]), x, 420);
        ctx.fillStyle = '#fff2d4';
        ctx.font = '600 45px ui-monospace, monospace';
        ctx.fillText(value, x, 485, w * .225);
      });
    });
  }

  function set(next, now, animate) {
    score = next;
    paintHeader();
    display = formatGoldPrice(score.price);
    if (display === target) return false;
    target = display;
    while (cells.length < display.length) {
      const cell = createCell();
      paintCell(cell, ' ');
      cells.push(cell);
    }
    const width = Math.min(.65, 6 / display.length);
    cells.forEach((cell, i) => {
      cell.root.visible = i < display.length;
      cell.root.position.set((i - (display.length - 1) / 2) * width, .12, .29);
      cell.root.scale.set(width / .635, 1.16, 1);
      cell.next = display[i] ?? '';
      if (!animate || cell.value === cell.next) {
        paintCell(cell, cell.next);
        cell.root.rotation.x = 0;
        cell.end = 0;
      } else {
        cell.start = now + i * 38;
        cell.end = cell.start + 340;
      }
    });
    return animate;
  }

  return {
    set,
    update(now) {
      for (const cell of cells) {
        if (!cell.end || now < cell.start) continue;
        const progress = Math.min(1, (now - cell.start) / (cell.end - cell.start));
        cell.root.rotation.x = Math.PI * Math.sin(progress * Math.PI) * .49;
        if (progress >= .5) paintCell(cell, cell.next);
        if (progress === 1) cell.end = 0;
      }
    },
    localize() { if (score) set(score, 0, false); },
    get display() { return display; },
  };
}
