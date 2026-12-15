import * as THREE from 'three';
import { canvasTexture } from '../scene-kit.js';
import { cube, mesh, surface } from '../market-scene.js';

const colors = {
  pos: '#9c4f38', epos: '#3c677e', atm: '#527352', bank: '#806132',
  push: '#775b8e', ramp: '#367d77', other: '#716d5b',
};

function postage(ctx, category) {
  ctx.save();
  ctx.translate(505, 44);
  ctx.fillStyle = '#fff3d4';
  ctx.fillRect(-6, -6, 77, 81);
  ctx.fillStyle = colors[category] ?? colors.other;
  ctx.fillRect(0, 0, 65, 69);
  ctx.strokeStyle = ctx.fillStyle = '#fff0cf';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (category) {
    case 'pos':
      ctx.roundRect(13, 21, 39, 27, 4);
      ctx.moveTo(14, 30); ctx.lineTo(51, 30);
      break;
    case 'epos':
      ctx.rect(13, 16, 39, 29);
      ctx.moveTo(33, 45); ctx.lineTo(33, 54);
      ctx.moveTo(23, 54); ctx.lineTo(43, 54);
      break;
    case 'atm':
      ctx.rect(14, 12, 37, 46);
      ctx.rect(20, 19, 25, 13);
      ctx.moveTo(21, 43); ctx.lineTo(44, 43);
      break;
    case 'bank':
      ctx.moveTo(11, 27); ctx.lineTo(33, 14); ctx.lineTo(55, 27); ctx.closePath();
      for (const x of [20, 33, 46]) { ctx.moveTo(x, 30); ctx.lineTo(x, 50); }
      ctx.moveTo(11, 53); ctx.lineTo(55, 53);
      break;
    case 'push':
      ctx.roundRect(13, 36, 37, 21, 3);
      ctx.moveTo(23, 16); ctx.lineTo(51, 16); ctx.lineTo(44, 9);
      ctx.moveTo(51, 16); ctx.lineTo(44, 23);
      break;
    case 'ramp':
      ctx.moveTo(32, 13); ctx.lineTo(32, 41);
      ctx.moveTo(21, 31); ctx.lineTo(32, 43); ctx.lineTo(43, 31);
      ctx.moveTo(14, 44); ctx.lineTo(14, 55); ctx.lineTo(50, 55); ctx.lineTo(50, 44);
      break;
    default:
      ctx.arc(33, 35, 17, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

export function makeLetter(scene, { textureScale = 1, paper = false } = {}) {
  const root = new THREE.Group();
  scene.add(root);
  const texture = canvasTexture(640 * textureScale, 400 * textureScale);
  texture.texture.anisotropy = 8;
  const face = mesh(root, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: texture.texture, toneMapped: false, side: THREE.DoubleSide,
  }), 0, 0, .013, 1.35, .844);
  mesh(root, cube, surface('#9f7c59'), 0, 0, 0, 1.36, .852, .024);
  root.visible = false;
  return { root, face, paint(action, marked, holidayPostage) {
    texture.redraw((ctx, w, h) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.scale(textureScale, textureScale);
      w /= textureScale; h /= textureScale;
      ctx.fillStyle = action.live ? '#e8aa3d' : '#f4dfb4'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = action.live ? '#ad6424' : '#c4ab8b'; ctx.fillRect(16, 16, w - 32, h - 32);
      ctx.fillStyle = action.live ? '#ffe093' : '#f9e9c8'; ctx.fillRect(23, 23, w - 46, h - 46);
      if (action.live) {
        const shine = ctx.createLinearGradient(40, 0, 570, 370);
        shine.addColorStop(0, '#dfa02f66');
        shine.addColorStop(.48, '#fff6b9');
        shine.addColorStop(1, '#d9912e66');
        ctx.fillStyle = shine; ctx.fillRect(23, 23, w - 46, h - 46);
      }
      if (paper) {
        ctx.fillStyle = '#986d4a18';
        for (let i = 0; i < 360; i++) {
          ctx.fillRect(24 + i * 137 % 589, 24 + i * (73 + i % 13) % 348, 1 + i % 3, 1);
        }
      }
      ctx.strokeStyle = '#b6927244'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(24, 382); ctx.lineTo(276, 222); ctx.lineTo(617, 382); ctx.stroke();
      if (holidayPostage) holidayPostage(ctx, action);
      else postage(ctx, action.category);
      if (!marked) {
        ctx.fillStyle = '#b3977f';
        for (const [i, width] of [255, 205, 134].entries()) ctx.fillRect(94, 154 + i * 41, width, 5);
        return;
      }
      ctx.save();
      ctx.translate(265, 205);
      ctx.rotate(-.10);
      ctx.strokeStyle = ctx.fillStyle = '#813c2f';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(0, 0, 182, 117, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 169, 102, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.font = '900 132px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(action.currency, 0, -5, 302);
      ctx.lineWidth = 5;
      for (const y of [-14, 8, 30]) {
        ctx.beginPath(); ctx.moveTo(181, y); ctx.bezierCurveTo(222, y + 35, 244, y - 35, 297, y); ctx.stroke();
      }
      ctx.restore();
    });
  } };
}

export function letterScale(amount) {
  if (amount < 20n * 10n ** 18n) return .93 * 1.6;
  if (amount < 200n * 10n ** 18n) return 1.11 * 1.6;
  return 1.31 * 1.6;
}
