import * as THREE from 'three';
import { t } from '../../world/i18n-city.js';
import { canvasTexture } from '../scene-kit.js';
import { BOARD_X } from './hall.js';
import { formatFxRate } from '../amount.js';
import { ohlc } from './report.js';
import { CANDLE_MS } from './rules.js';

const WIDTH = 10.6, HEIGHT = 3.05, Y = 5.21, Z = -3.58;
const CELLS = 8, W = .53, H = .87;
const CHARACTERS = '0123456789.— ';
const CENTER = -1.84;
const blank = '—'.repeat(CELLS);
const actor = new THREE.Object3D();

export function buildBoard(scene) {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + .24, HEIGHT + .24, .23),
    new THREE.MeshStandardMaterial({ color: '#ac7d42', roughness: .33, metalness: .57 }));
  frame.position.set(BOARD_X, Y, Z - .13);
  scene.add(frame);
  const panel = canvasTexture(2048, 594);
  panel.texture.anisotropy = 8;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT),
    new THREE.MeshBasicMaterial({ map: panel.texture, toneMapped: false }));
  front.position.set(BOARD_X, Y, Z);
  scene.add(front);

  const { texture } = canvasTexture(CHARACTERS.length * 128, 192, (ctx, width, height) => {
    for (let i = 0; i < CHARACTERS.length; i++) {
      const x = i * 128;
      const shade = ctx.createLinearGradient(x, 0, x, height);
      shade.addColorStop(0, '#242c2a'); shade.addColorStop(.49, '#111a1d');
      shade.addColorStop(.51, '#283030'); shade.addColorStop(1, '#14191a');
      ctx.fillStyle = shade; ctx.fillRect(x + 3, 2, 122, 188);
      ctx.font = 'bold 146px monospace';
      ctx.fillStyle = '#ffe3a2'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.fillText(CHARACTERS[i], x + 64, 102);
      ctx.fillStyle = '#0a1010'; ctx.fillRect(x + 1, 94, 126, 4);
      ctx.fillStyle = '#907245'; ctx.fillRect(x + 3, 90, 5, 9); ctx.fillRect(x + 120, 90, 5, 9);
    }
  });
  texture.anisotropy = 8;
  const geometry = new THREE.PlaneGeometry(W, H / 2);
  const atlas = new THREE.InstancedBufferAttribute(new Float32Array(CELLS * 3 * 2), 2);
  geometry.setAttribute('atlasCell', atlas);
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 atlasCell;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vMapUv = vec2((atlasCell.x + uv.x) / ${CHARACTERS.length.toFixed(1)}, (atlasCell.y + uv.y) * 0.5);
    `);
  };
  const flaps = new THREE.InstancedMesh(geometry, material, CELLS * 3);
  flaps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flaps.frustumCulled = false;
  scene.add(flaps);

  let current = blank, target = blank, start = -Infinity, play = false, nextClick = 0;
  let painted = '', replayLabel = '', turning = false, samePrice = false;
  function place(index, digit, char, upper, angle, movable) {
    actor.rotation.set(angle, 0, 0);
    actor.scale.set(1, 1, 1);
    const dy = (upper ? 1 : -1) * H / 4;
    actor.position.set(BOARD_X + CENTER + digit * .57,
      Y + .19 + dy * Math.cos(angle), Z + (movable ? .040 : .019) + dy * Math.sin(angle));
    actor.updateMatrix();
    flaps.setMatrixAt(index, actor.matrix);
    atlas.setXY(index, Math.max(0, CHARACTERS.indexOf(char)), Number(upper));
  }

  function update(ms, click) {
    for (let i = 0; i < CELLS; i++) {
      const p = THREE.MathUtils.clamp((ms - start - i * 82) / 380, 0, 1);
      const old = current[i], next = target[i], moves = old !== next || (samePrice && next !== '.');
      const flipping = moves && p < 1;
      place(i * 3, i, next, true, 0);
      place(i * 3 + 1, i, flipping ? old : next, false, 0);
      if (flipping && p <= .5) place(i * 3 + 2, i, old, true, p * Math.PI, true);
      else if (flipping) place(i * 3 + 2, i, next, false, -(1 - p) * Math.PI, true);
      else place(i * 3 + 2, i, next, true, 0);
      if (play && p > .46 && i >= nextClick && moves) click();
      if (p > .46) nextClick = Math.max(nextClick, i + 1);
    }
    flaps.instanceMatrix.needsUpdate = atlas.needsUpdate = true;
    if (ms - start > 1000) { current = target; turning = false; }
  }

  function setPrice(rate, ms, animate) {
    const value = Number.isFinite(rate) ? rate.toFixed(5).padEnd(blank.length, ' ') : blank;
    if (target === value && !animate) return;
    samePrice = animate && target === value;
    current = animate ? target : value;
    target = value;
    nextClick = 0;
    start = animate ? ms : -Infinity;
    turning = true;
    play = animate;
    update(ms, () => {});
  }

  function paint(summary, replay, idleMinutes, force = false) {
    const title = t('cityPlace_fx'), idle = idleMinutes == null ? t('fxNoLast') : t('fxIdle', { n: idleMinutes });
    const values = ohlc.map(([key, field]) => [t(key), formatFxRate(summary?.[field])]);
    const candles = summary?.candles ?? [];
    const key = JSON.stringify([title, replay, idle, values, candles]);
    if (key === painted && !force) return;
    painted = key;
    replayLabel = replay ? t('fxReplay') : '';
    panel.redraw((ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#152527'); bg.addColorStop(1, '#0e191d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b6935e'; ctx.lineWidth = 3; ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.strokeStyle = '#bea17060'; ctx.beginPath(); ctx.moveTo(40, 139); ctx.lineTo(w - 40, 139);
      ctx.moveTo(40, 365); ctx.lineTo(w - 40, 365); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f4d9a1';
      ctx.font = '700 72px Georgia,"Songti SC",serif'; ctx.fillText(title, w / 2, 83, 1420);
      if (candles.length && !replay) {
        const low = summary.low, high = summary.high, range = Math.max(high - low, .000002);
        const left = w - 331, top = 171, width = 264, height = 148;
        const y = rate => top + 90 - 72 * (rate - (high + low) / 2) / range;
        ctx.strokeStyle = '#bea17055';
        ctx.strokeRect(left, top, width, height);
        ctx.fillStyle = '#c9b486';
        ctx.font = '500 26px monospace';
        ctx.fillText('5m', left + 26, top + 20);
        for (const candle of candles) {
          const x = left + 11 + (candle.at - summary.start) / CANDLE_MS * 22;
          const center = y((candle.open + candle.close) / 2);
          const bodySize = Math.max(23, Math.abs(y(candle.open) - y(candle.close)));
          const wickTop = Math.min(y(candle.high), center - bodySize / 2 - 8);
          const wickBottom = Math.max(y(candle.low), center + bodySize / 2 + 8);
          ctx.fillStyle = candle.close >= candle.open ? '#a5cf9c' : '#e0a384';
          ctx.fillRect(x - 2, wickTop, 4, wickBottom - wickTop);
          ctx.fillRect(x - 7, center - bodySize / 2, 14, bodySize);
        }
      }
      ctx.textAlign = 'left'; ctx.font = 'bold 55px monospace'; ctx.fillText('1 EURC ≈', 102, 258);
      ctx.fillText('USDC', 1550, 258, 130);
      if (replay) {
        ctx.fillStyle = '#e1ae59'; ctx.fillRect(w - 329, 217, 220, 78);
        ctx.fillStyle = '#11232b'; ctx.textAlign = 'center';
        ctx.font = 'bold 47px system-ui,sans-serif'; ctx.fillText(replayLabel, w - 219, 256, 191);
      }
      values.forEach(([label, rate], i) => {
        const x = 265 + i * 506;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#c9b486'; ctx.font = '500 43px system-ui,sans-serif'; ctx.fillText(label, x, 411, 469);
        ctx.fillStyle = '#ffe2a1'; ctx.font = 'bold 55px monospace'; ctx.fillText(rate, x, 482, 478);
      });
      ctx.fillStyle = '#c6b89a'; ctx.font = '600 39px system-ui,sans-serif'; ctx.fillText(idle, w / 2, 543, 1530);
    });
  }

  update(0, () => {});
  return { setPrice, paint, frame(ms, click) { if (turning) update(ms, click); }, get turning() { return turning; }, get replayLabel() { return replayLabel; } };
}
