import { lang } from '../../world/i18n-city.js';
import { LinearFilter, NearestFilter } from 'three';
import { BEAT, CENTER_LANE, LANES } from '../../minigames/beat/chart.js';
import { canvasTexture } from '../scene-kit.js';

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function type(ctx, value, x, y, size, color, maxWidth = 440) {
  ctx.fillStyle = color;
  ctx.font = '800 ' + size + 'px ui-monospace, "PingFang SC", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(value, x, y, maxWidth);
}

// “▶ PLAY”的五列等宽点阵，三角形与字母共用像素网格。
const playGlyphs = [
  [16, 24, 28, 30, 28, 24, 16],
  [30, 17, 17, 30, 16, 16, 16],
  [16, 16, 16, 16, 16, 16, 31],
  [14, 17, 17, 31, 17, 17, 17],
  [17, 17, 10, 4, 4, 4, 4],
];

function playPrompt(ctx, color) {
  ctx.save();
  ctx.fillStyle = ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  for (const [index, glyph] of playGlyphs.entries()) {
    // 每个像素 6 px，整行宽 214 px，居中于屏幕底栏。
    const left = 133 + 40 * index + (index ? 24 : 0);
    for (const [row, bits] of glyph.entries()) {
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) ctx.fillRect(left + col * 6, 270 + row * 6, 6, 6);
      }
    }
  }
  ctx.restore();
}

function polygon(ctx, color, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function roadster(ctx, t) {
  const phase = t % 10;
  const orbit = Math.max(0, Math.min(1, (phase - 2) / 4, (10 - phase) / 1.6));
  rect(ctx, '#201635', 0, 0, 480, 320);
  for (let y = 45; y < 165; y += 4) {
    const depth = (y - 45) / 120;
    rect(ctx, `rgb(${66 + depth * 121 - orbit * 54}, ${36 + depth * 28 - orbit * 25}, ${69 + orbit * 12})`, 0, y, 480, 4);
  }
  ctx.globalAlpha = orbit;
  for (let i = 0; i < 36; i++) {
    const size = i % 6 === 0 ? 4 : 2;
    rect(ctx, i % 3 ? '#abccf2' : '#ffd2af', (41 + i * 173) % 480, 51 + (i * 53) % 100, size, size);
  }
  ctx.globalAlpha = 1 - orbit * .84;
  for (let i = 0; i < 12; i++) rect(ctx, i % 3 === 0 ? '#fba675' : '#ffc383', 339 + Math.abs(5 - i) * 3, 86 + i * 6, 66 - Math.abs(5 - i) * 6, 5);
  polygon(ctx, '#824352', [[0, 136], [48, 115], [77, 117], [127, 138], [154, 119], [173, 123],
    [233, 159], [298, 143], [419, 116], [449, 120], [480, 142], [480, 226], [0, 226]]);
  ctx.globalAlpha = 1;
  const horizon = 153, floor = 261, center = 240 + Math.sin(t * .75) * 26;
  rect(ctx, `rgb(${113 - orbit * 90}, ${59 - orbit * 29}, ${84 - orbit * 15})`, 0, horizon + 13, 480, floor - horizon);
  polygon(ctx, '#32405d', [[center - 9, horizon], [center + 9, horizon], [454, floor], [26, floor]]);
  polygon(ctx, '#cad0d9', [[center - 8, horizon], [center + 8, horizon], [440, floor], [40, floor]]);
  polygon(ctx, '#25243d', [[center - 6, horizon], [center + 6, horizon], [432, floor], [48, floor]]);
  const distance = phase * (.9 + phase * .19);
  for (let i = 0; i < 7; i++) {
    const p = ((i + distance) % 7) / 7;
    const width = 2 + 13 * p;
    const x = center + (240 - center) * p;
    rect(ctx, '#f8bc81', Math.round(x - width / 2), horizon + 112 * p ** 2, width, 2 + p ** 2 * 11);
  }
  const car = Math.round(240 + Math.sin(t * 1.1) * 26);
  const boost = 14 + 9 * Math.sin(t * 17) + phase * 1.2;
  rect(ctx, '#fb5c8b', car - 30, 243, 10, boost);
  rect(ctx, '#ffdf86', car + 20, 243, 10, boost * .8);
  rect(ctx, '#170e25', car - 53, 221, 106, 27);
  rect(ctx, '#ee597b', car - 46, 218, 92, 21);
  rect(ctx, '#ff9e8d', car - 36, 211, 72, 11);
  rect(ctx, '#83d5e1', car - 23, 202, 46, 12);
  rect(ctx, '#ffe2ad', car - 41, 227, 14, 6);
  rect(ctx, '#ffe2ad', car + 27, 227, 14, 6);
  type(ctx, 'MARS ROADSTER', 240, 36, 39, '#ffe8cf');
}

function yarrow(ctx, t, language) {
  rect(ctx, '#161c20', 0, 0, 480, 320);
  for (let x = 24; x < 480; x += 24) rect(ctx, '#252c2c', x, 55, 1, 214);
  for (let y = 72; y < 274; y += 22) rect(ctx, '#252c2c', 0, y, 480, 1);
  type(ctx, language === 'zh' ? '三易' : 'YARROW', 240, 37, 40, '#ffe6b4');
  rect(ctx, '#7c2a29', 33, 79, 105, 105);
  rect(ctx, '#ba483e', 41, 87, 89, 89);
  ctx.strokeStyle = '#f4ae86';
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 92, 79, 79);
  type(ctx, language === 'zh' ? '易' : '☷', 85, 153, 61, '#ffe5b0');
  const phase = t % 9;
  for (let i = 0; i < 23; i++) {
    const split = Math.max(0, Math.min(1, phase * .86 - i * .043));
    const initial = (i - 11) * 2.3;
    const pile = (i % 2 ? 42 : -42) + (Math.floor(i / 2) - 5.5) * 3.7;
    const x = 239 + initial + (pile - initial) * split;
    rect(ctx, i % 4 ? '#c8b16f' : '#ffe1a6', Math.round(x), 116 + (i * 13) % 23, 3, 59 + i % 7);
  }
  for (let i = 0; i < 6; i++) {
    const y = 224 - i * 23;
    const visible = phase >= 1.7 + i * .55;
    const color = visible ? '#eedc9b' : '#383c35';
    if (i === 0 || i === 3 || i === 4) {
      rect(ctx, color, 349, y, 32, 9);
      rect(ctx, color, 389, y, 32, 9);
    } else rect(ctx, color, 349, y, 72, 9);
  }
  rect(ctx, '#b15e45', 32, 236, 416 * phase / 9, 3);
}

function officeWorker(ctx, x, y, { facing, shirt, hair, promoted }) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing, 1);
  rect(ctx, '#192a3b', -25, 46, 50, 5);
  rect(ctx, '#16202d', -16, 25, 14, 20);
  rect(ctx, '#16202d', 3, 25, 14, 20);
  rect(ctx, '#111925', -20, 40, 17, 5);
  rect(ctx, '#111925', 4, 40, 19, 5);
  rect(ctx, '#1a2838', -25, -13, 50, 43);
  rect(ctx, shirt, -21, -10, 42, 34);
  rect(ctx, '#f5c599', -25, 9, 8, 10);
  rect(ctx, '#f5c599', 17, 9, 8, 10);
  rect(ctx, '#fbf3da', -13, -10, 26, 6);
  rect(ctx, promoted ? '#e49b32' : '#4b6582', -2, -4, 5, 20);
  rect(ctx, '#203f57', 7, 3, 11, 12);
  rect(ctx, '#e7ffe7', 9, 5, 7, 6);
  rect(ctx, '#263142', -24, -51, 48, 38);
  rect(ctx, '#f5c599', -20, -42, 40, 29);
  rect(ctx, '#ffdfb6', -16, -34, 32, 16);
  rect(ctx, hair, -24, -53, 44, 13);
  rect(ctx, hair, -24, -42, 10, 13);
  rect(ctx, '#2d2934', 2, -29, 4, 5);
  rect(ctx, '#2d2934', 13, -29, 4, 5);
  rect(ctx, '#c98071', 11, -20, 8, 3);
  if (promoted) rect(ctx, '#ffdf83', -17, -53, 24, 5);
  ctx.restore();
}

function niuma(ctx, t, language, title) {
  const zh = language === 'zh';
  const phase = t % 6;
  const merged = phase >= 2.3;
  const approach = Math.max(0, Math.min(1, (phase - .55) / 1.75));
  const distance = 111 * (1 - approach ** 2) + 21;
  const step = Math.round(Math.abs(Math.sin(phase * 10)) * 6 * approach);
  rect(ctx, '#203043', 0, 0, 480, 320);
  rect(ctx, '#32485c', 0, 48, 480, 139);
  for (let x = 20; x < 480; x += 116) {
    rect(ctx, '#25394e', x, 60, 96, 69);
    rect(ctx, '#59838b', x + 5, 65, 86, 59);
    rect(ctx, '#466a7d', x + 5, 96, 86, 28);
    rect(ctx, '#30495d', x + 45, 65, 5, 59);
    rect(ctx, '#c79a63', x + 8, 134, 80, 6);
  }
  rect(ctx, '#294153', 0, 179, 480, 72);
  for (let x = 0; x < 480; x += 24) rect(ctx, '#365367', x, 195, 12, 2);
  type(ctx, title, 240, 36, 36, '#fff1cf');

  if (merged) {
    const burst = phase - 2.3;
    officeWorker(ctx, 240, 157 - Math.round(28 * Math.max(0, 1 - burst * 2.1)), {
      facing: 1, shirt: '#f9f0d1', hair: '#574047', promoted: true,
    });
    if (burst < 1.6) {
      for (let i = 0; i < 14; i++) {
        const angle = i * Math.PI * 2 / 14;
        const spread = 22 + 71 * burst;
        rect(ctx, i % 2 ? '#ffe18a' : '#8ff3d6', Math.round(240 + Math.cos(angle) * spread),
          Math.round(141 + Math.sin(angle) * spread * .60), 5 + 2 * (i % 3), 5);
      }
      rect(ctx, '#23313e', 118, 54, 244, 38);
      type(ctx, zh ? '升职！' : 'PROMOTED!', 240, 84, 32, '#ffe18a');
    }
    if (burst < .27) {
      ctx.globalAlpha = .75 * (1 - burst / .27);
      rect(ctx, '#fff3be', 0, 48, 480, 162);
      ctx.globalAlpha = 1;
    }
  } else {
    officeWorker(ctx, 240 - distance, 157 - step, { facing: 1, shirt: '#e3eaff', hair: '#422d3b' });
    officeWorker(ctx, 240 + distance, 157 - step, { facing: -1, shirt: '#d0f2e1', hair: '#4c3740' });
  }
  rect(ctx, merged ? '#ffda83' : '#96e4dc', 133, 222, 214, 30);
  type(ctx, merged ? (zh ? '试用期' : 'New Hire') : (zh ? '实习生' : 'Intern'), 240, 245, 23, '#23313e');
}

function sorter(ctx, t, language, title) {
  const progress = (t % 5) / 5;
  rect(ctx, '#11232c', 0, 0, 480, 320);
  rect(ctx, '#233846', 0, 50, 480, 202);
  for (let x = 18; x < 480; x += 75) {
    rect(ctx, '#42616a', x, 65, 60, 38);
    rect(ctx, '#84b0ab', x, 65, 60, 4);
    rect(ctx, '#e5b477', x + 7, 86, 14, 6);
    rect(ctx, '#e5b477', x + 29, 86, 14, 6);
    rect(ctx, '#a0a8a0', x, 159, 31, 3);
  }
  rect(ctx, '#647a80', 0, 112, 480, 4);
  rect(ctx, '#647a80', 0, 222, 480, 4);
  // 青车先横穿车道，红车头撞到它身后的信，翻滚时自己的整串信向两侧散开。
  function van(x, y, angle, color) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(angle);
    rect(ctx, '#101a28', -12, -12, 23, 24);
    rect(ctx, color, -17, -9, 35, 18);
    rect(ctx, '#294662', 4, -6, 7, 12);
    rect(ctx, '#fff1be', 15, -7, 3, 4);
    ctx.restore();
  }
  function letter(x, y, color) {
    rect(ctx, color, Math.round(x) - 7, Math.round(y) - 4, 14, 9);
    rect(ctx, '#634c59', Math.round(x) - 3, Math.round(y) - 2, 6, 2);
  }
  const crossing = Math.min(1, progress / .55);
  const after = Math.max(0, (progress - .55) / .45);
  const front = 123 + 165 * crossing + after * 95;
  const lane = x => 191 - 65 * Math.max(0, Math.min(1, (x - 170) / 95));
  for (let i = 8; i > 0; i--) letter(front - i * 16, lane(front - i * 16), '#88f1e1');
  van(front, lane(front), -.19, '#67e4d5');
  const rival = 48 + 158 * crossing;
  for (let i = 1; i <= 7; i++) {
    const spread = Math.sin(i * 6.9) * after;
    letter(rival - i * 17 + after * 22 * Math.cos(i), 171 + spread * 49, '#ffd6ad');
  }
  van(rival + Math.sin(after * Math.PI) * 21, 171 - Math.sin(after * Math.PI) * 27, after * Math.PI, '#ff976f');
  type(ctx, title, 240, 37, 36, '#fff1cf');
}

function beat(ctx, t, language) {
  const pulse = t / BEAT;
  const sky = ctx.createLinearGradient(0, 0, 0, 164);
  sky.addColorStop(0, '#10203b');
  sky.addColorStop(1, '#52355d');
  rect(ctx, sky, 0, 0, 480, 320);
  for (let i = 0; i < 27; i++) {
    const x = i * 18, y = 133 - (i * 37 % 44);
    rect(ctx, '#15182e', x, y, 15, 150 - y);
    ctx.globalAlpha = .38 + .26 * (1 - (pulse + i / 5) % 1);
    rect(ctx, '#e7b0b3', x + 4, y + 6, 2, 14);
    ctx.globalAlpha = 1;
  }
  const colors = ['#9ee6ee', '#baa1f1', '#fff1cc', '#f3a9bb', '#ffa951'];
  const point = (lane, depth) => {
    const offset = lane - CENTER_LANE;
    return 240 + (offset + Math.sign(offset) * .175) * (12 + 45 * depth);
  };
  for (let lane = 0; lane < LANES; lane++) {
    const center = lane === CENTER_LANE;
    const scale = center ? 1.35 : 1;
    const near = point(lane, 1), far = point(lane, 0);
    const nearWidth = 26 * scale, farWidth = 5.5 * scale;
    polygon(ctx, center ? '#43354a' : '#222740',
      [[far - farWidth, 129], [far + farWidth, 129], [near + nearWidth, 250], [near - nearWidth, 250]]);
    if (center) {
      polygon(ctx, '#b68c57', [[far - 1, 129], [far + 2, 129], [near + 5, 250], [near - 4, 250]]);
    }
    polygon(ctx, colors[lane], [[far, 129], [far + 1, 129], [near + 2, 250], [near, 250]]);
    const fall = pulse / 2.5 + lane / 8;
    for (let i = 0; i < 3; i++) {
      const travel = ((fall + i / 3) % 1) ** 1.6;
      const whale = center && i === 0 && Math.floor(fall) % 3 === 0;
      const w = ((whale ? 14 : 8) + 30 * travel) * scale;
      rect(ctx, whale ? '#ffd286' : colors[lane], point(lane, travel) - w / 2, 127 + 107 * travel, w, whale ? 12 : 5);
    }
    ctx.globalAlpha = .35 + .65 * (1 - (pulse + lane / LANES) % 1) ** 2;
    rect(ctx, colors[lane], near - nearWidth + 2, 244, nearWidth * 2 - 4, 6);
    ctx.globalAlpha = 1;
  }
  type(ctx, language === 'zh' ? '链上节拍' : 'CHAIN BEAT', 240, 46, 44, '#fce4ef');
}

function standby(ctx, color) {
  rect(ctx, '#101624', 0, 0, 480, 320);
  ctx.strokeStyle = '#415166';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, 436, 276);
  ctx.beginPath();
  ctx.arc(240, 112, 20, 0, Math.PI * 2);
  ctx.moveTo(240, 99);
  ctx.lineTo(240, 125);
  ctx.strokeStyle = color;
  ctx.stroke();
  type(ctx, lang() === 'zh' ? '请投币' : 'INSERT COIN', 240, 193, 48, color);
  for (let y = 0; y < 320; y += 4) rect(ctx, '#070a16a0', 0, y, 480, 1);
}

export function createScreen(entry, color) {
  const screen = canvasTexture(480, 320);
  screen.texture.magFilter = NearestFilter;
  screen.texture.minFilter = LinearFilter;
  screen.texture.generateMipmaps = false;

  if (!entry) {
    const localize = () => screen.redraw(ctx => standby(ctx, color));
    screen.texture.userData.localize = localize;
    localize();
    return { texture: screen.texture, entry, paint() {} };
  }
  return { texture: screen.texture, entry, paint(t, language, showPlay) {
    screen.redraw(ctx => {
      if (entry.screen === 'roadster') roadster(ctx, t);
      else if (entry.screen === 'niuma') niuma(ctx, t, language, entry.name[language]);
      else if (entry.screen === 'sorter') sorter(ctx, t, language, entry.name[language]);
      else if (entry.screen === 'yarrow') yarrow(ctx, t, language);
      else if (entry.screen === 'beat') beat(ctx, t, language);
      else if (entry.screen === 'orbit-blades') orbitBlades(ctx, t, entry.name[language]);
      else if (entry.screen === 'bridge-hold') bridgeHold(ctx, t, language);
      else {
        rect(ctx, '#211b30', 0, 0, 480, 320);
        type(ctx, entry.name[language], 240, 151, 44, color);
      }
      // 可玩时底栏只放操作提示，避免与字幕挤在一起。
      rect(ctx, '#161426', 0, showPlay ? 258 : 262, 480, showPlay ? 62 : 37);
      if (showPlay) {
        if (t % 1 < .6) {
          if (language === 'zh') type(ctx, '▶ 开始', 240, 290, 31, color);
          else playPrompt(ctx, color);
        }
      } else type(ctx, entry.subtitle?.[language] ?? entry.kind[language], 240, 289, 24, '#fff1dd');
      for (let y = 1; y < 320; y += 4) rect(ctx, '#08051928', 0, y, 480, 1);
    });
  } };
}

function orbitBlades(ctx, t, title) {
  rect(ctx, '#101b2e', 0, 0, 480, 320);
  for (let x = 0; x < 480; x += 24) rect(ctx, '#243246', x, 58, 1, 202);
  for (let y = 68; y < 260; y += 24) rect(ctx, '#243246', 0, y, 480, 1);
  for (let i = 0; i < 9; i++) {
    const x = i * 55 + 9;
    rect(ctx, '#1e3147', x, 70 + (i % 2) * 15, 34, 44);
    rect(ctx, i % 2 ? '#76dad3' : '#c978a0', x + 3, 95 + (i % 2) * 15, 22, 3);
  }
  for (let i = 0; i < 7; i++) {
    const angle = t * 2.2 + Math.PI * 2 * i / 7;
    const x = 240 + Math.cos(angle) * 113, y = 174 + Math.sin(angle) * 54;
    polygon(ctx, '#ffdda2', [[x, y], [x - Math.sin(angle) * 16, y + Math.cos(angle) * 11],
      [x - 5, y + 5], [x + 4, y + 5]]);
  }
  rect(ctx, '#b87940', 218, 149, 44, 47);
  rect(ctx, '#f8cd7d', 223, 145, 34, 47);
  rect(ctx, '#202a43', 226, 160, 13, 7);
  rect(ctx, '#202a43', 241, 160, 13, 7);
  rect(ctx, '#202a43', 239, 162, 3, 3);
  type(ctx, title, 240, 37, 37, '#ffe3b4');
}

function bridgeHold(ctx, t, language) {
  rect(ctx, '#152243', 0, 0, 480, 320);
  for (let i = 0; i < 26; i++) {
    const top = 120 - (i * 37 % 46), x = i * 19;
    rect(ctx, '#212a48', x, top, 15, 26 + 122 - top);
    rect(ctx, i % 3 ? '#9a7357' : '#69b1ba', x + 3, top + 6, 3, 10);
  }
  polygon(ctx, '#343448', [[207, 113], [273, 113], [414, 263], [66, 263]]);
  polygon(ctx, '#e7ad65', [[207, 113], [211, 113], [74, 263], [66, 263]]);
  polygon(ctx, '#e7ad65', [[269, 113], [273, 113], [414, 263], [406, 263]]);
  const gate = (t * .39) % 1;
  const half = 24 + gate * 111, y = 114 + gate * 105;
  rect(ctx, '#58ddb9aa', 240 - half, y - 24 - gate * 23, half - 2, 24 + gate * 23);
  rect(ctx, '#ec7099aa', 242, y - 24 - gate * 23, half - 2, 24 + gate * 23);
  type(ctx, '+3', 240 - half / 2, y - 7, 13 + gate * 13, '#fff3cf');
  type(ctx, '×.7', 240 + half / 2, y - 7, 13 + gate * 13, '#fff3cf');
  const player = 240 + Math.round(Math.sin(t * 1.7) * 11) * 5;
  for (let i = 0; i < 7; i++) {
    const z = (t * .73 + i * .16) % 1;
    const x = 240 + (i % 3 - 1) * (15 + z * 53);
    rect(ctx, '#ff8d92', x, 121 + z * 109, 7 + z * 9, 6 + z * 8);
  }
  for (let i = 0; i < 5; i++) {
    const z = (t * 2.1 + i * .18) % 1;
    rect(ctx, '#ffe1a0', player - 2, 221 - z * 93, 4, 10);
    rect(ctx, '#dcb776', player - 22 + i * 9, 246, 7, 8);
  }
  rect(ctx, '#72d9ff', player - 13, 222, 26, 20);
  rect(ctx, '#275a91', player - 9, 225, 18, 15);
  rect(ctx, '#ffe5ad', player - 2, 227, 4, 10);
  rect(ctx, '#7aefee', player - 13, 217, 10, 4);
  rect(ctx, '#fff2da', player - 3, 215, 10, 4);
  rect(ctx, '#ff9cd4', player + 7, 217, 8, 4);
  type(ctx, language === 'zh' ? '守桥人' : 'BRIDGE HOLD', 240, 51, 44, '#ffe1ae');
}
