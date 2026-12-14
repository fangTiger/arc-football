import * as THREE from 'three';
import { t } from '../../world/i18n-city.js';
import { dressing, lightPool } from '../interior-dressing.js';
import { furnishGalleryHall } from '../gallery-hall.js';
import { lit, sign, surface } from '../market-scene.js';
import { CURRENCIES } from './station.js';

export const POST_CLOCK = [-1.30, 12.15, 1.13];
export const POST_HALL = { width: 23.4, back: -6.38, front: 25, height: 14.2, gallery: 5.94 };

export function dressCentralPost(scene, { plaster, green, dark, gold, wood }) {
  const hall = new THREE.Group();
  hall.name = '中央邮政大厅';
  scene.add(hall);
  const warm = lit('#d4a771');
  furnishGalleryHall(hall, { ...POST_HALL, trim: gold, walls: plaster, wood: dark, warm, lampZ: [7.85], lampX: 5.12 });
  const brass = surface('#a17d4e', { metalness: .34, roughness: .44 });
  const lacquer = surface('#463226', { roughness: .44 });
  const slate = surface('#304743', { emissive: '#233e39', emissiveIntensity: .28 });
  const cream = surface('#aa9375');
  const flagCloth = surface('#34564e', { side: THREE.DoubleSide, roughness: .95 });
  dressing(hall, ({ box, panel, graphic, ground }) => {
    // 上层按现有邮袋顺序分区，地面的开户信格仍负责处理实时投递。
    box(lacquer, 0, 9.44, -4.74, 17.9, 4.86, .48);
    box(cream, 0, 11.95, -4.44, 18.88, .44, .68);
    box(brass, 0, 7.15, -4.4, 18.22, .15, .48);
    for (const [i, currency] of CURRENCIES.entries()) {
      const x = (i - 2) * 3.50;
      box(wood, x, 9.02, -4.43, 3.34, 3.64, .48);
      box(brass, x - 1.72, 9.41, -4.13, .11, 4.47, .13);
      for (let row = 0; row < 7; row++) for (let col = 0; col < 7; col++) {
        const cx = x + (col - 3) * .443, y = 7.51 + row * .47;
        box(dark, cx, y, -4.174, .384, .346, .04);
        box(brass, cx, y - .144, -4.09, .383, .051, .15);
        box((row + col + i) % 4 ? slate : cream, cx + .095, y - .065, -4.139, .141, .039, .047);
      }
      sign(hall, 2.46, .57, x, 11.25, -4.40, { fill: '#253c34', border: '#a4865a', size: 124 })
        .paint(() => currency === 'other' ? t('postOther') : currency);
    }
    box(brass, 8.74, 9.41, -4.13, .11, 4.47, .13);

    const flag = graphic(256, 348, (ctx, w, h) => {
      ctx.fillStyle = '#274842'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#bd9d63'; ctx.lineWidth = 5;
      ctx.strokeRect(14, 11, w - 28, h - 22);
      ctx.beginPath(); ctx.arc(128, 150, 61, 0, Math.PI * 2); ctx.stroke();
      // 菱形封签与两道折线组成原创邮政旗徽。
      ctx.fillStyle = '#d3b881';
      ctx.beginPath(); ctx.moveTo(128, 112); ctx.lineTo(180, 150); ctx.lineTo(128, 188); ctx.lineTo(76, 150); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#294942'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(81, 148); ctx.lineTo(128, 166); ctx.lineTo(175, 148); ctx.stroke();
      ctx.fillStyle = '#bd9d63'; ctx.fillRect(36, 261, 184, 4); ctx.fillRect(57, 276, 142, 3);
    });
    for (const side of [-1, 1]) for (const z of [-1.9, 7.3, 16.5]) {
      const x = side * 8.93;
      box(brass, x, 7.31, z, 2.22, .075, .093);
      box(flagCloth, x, 6.25, z, 1.94, 2.07, .046);
      panel(flag, x, 6.25, z + .025, 1.92, 2.06);
      box(brass, x, 5.205, z, 1.95, .082, .051);
    }

    // 连续台面向后延伸，柜台外的走道留给原有邮差动画。
    const counterX = -8.38;
    box(wood, counterX, 1.33, 4.22, 1.56, .17, 13.76);
    box(brass, counterX + .75, 1.20, 4.22, .072, .074, 13.7);
    box(lacquer, counterX, .13, 4.22, 1.49, .24, 13.7);
    for (let i = 0; i < 6; i++) {
      const z = -1.28 + i * 2.2;
      box(wood, counterX, .65, z, 1.37, 1.22, 2.19);
      box(green, counterX + .69, .69, z, .10, .72, 1.95);
      box(brass, counterX + .743, .69, z, .025, .036, 1.52);
      box(slate, counterX - .39, 1.58, z, .21, .36, .61);
      box(cream, counterX + .29, 1.434, z - .43, .29, .037, .45);
    }
    const [clockX, clockY, clockZ] = POST_CLOCK;
    box(gold, clockX, (POST_HALL.height + clockY) / 2, clockZ, .074, POST_HALL.height - clockY, .074);
    const stoneInlay = graphic(512, 512, (ctx, w, h) => {
      const center = w / 2;
      ctx.translate(center, center);
      ctx.fillStyle = '#35463f';
      ctx.beginPath(); ctx.arc(0, 0, 237, 0, Math.PI * 2); ctx.fill();
      for (const [radius, color, stroke] of [[234, '#b3976a', 9], [211, '#a7926c', 2], [185, '#857550', 4], [77, '#b3976a', 3]]) {
        ctx.strokeStyle = color; ctx.lineWidth = stroke;
        ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();
      }
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = i % 2 ? '#9a815f' : '#bfaa83';
        ctx.beginPath(); ctx.moveTo(0, 176); ctx.lineTo(-24, 62); ctx.lineTo(0, 79); ctx.lineTo(24, 62); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#c0a779'; ctx.lineWidth = 7;
      ctx.strokeRect(-31, -23, 62, 46);
      ctx.beginPath(); ctx.moveTo(-30, -21); ctx.lineTo(0, 3); ctx.lineTo(30, -21); ctx.stroke();
    }, { transparent: true });
    ground(stoneInlay, -1.30, .005, 9, 5.7, 5.7);
    const reflected = graphic(128, 128, lightPool, { transparent: true });
    for (const [x, z, w, d] of [[-1.3, .47, 8.6, 11.6], [-6.9, 6.15, 3.6, 11.2], [6.1, 7.7, 4.0, 9.8]]) {
      ground(reflected, x, .007, z, w, d);
    }
  });
}
