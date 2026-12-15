// 图集和来历卡复用 128 × 128 的透明小画片。用大色面保留远看时的轮廓。
export function drawHeirloom(ctx, id) {
  const ivory = '#fff4cf', white = '#fffefa', red = '#bb3440', dark = '#592e24';
  const gold = '#e6a43c', straw = '#ffd874', pine = '#257365', blue = '#5097ae';
  const tau = Math.PI * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 128, 128);
  ctx.clip();
  ctx.lineJoin = ctx.lineCap = 'round';

  function paint(fill, edge, width) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = width; ctx.stroke(); }
  }
  function oval(x, y, w, h, fill, edge, width = 2, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, angle, 0, tau);
    paint(fill, edge, width);
  }
  function path(points, fill, edge, width) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (fill) ctx.closePath();
    paint(fill, edge, width);
  }
  const poly = (fill, points, edge, width = 2) => path(points, fill, edge, width);
  const line = (edge, width, ...points) => path(points, null, edge, width);
  function glaze(x, y, size, light, mid, shadow) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, size);
    g.addColorStop(0, light);
    g.addColorStop(.58, mid);
    g.addColorStop(1, shadow);
    return g;
  }
  function glint(x, y, size = 1) {
    oval(x, y, 4 * size, 9 * size, '#ffffffd9', null, 0, .58);
    oval(x + 8 * size, y - 9 * size, 2.8 * size, 2.8 * size, white);
  }
  function flake(x, y, r, color, w) {
    for (let k = 0; k < 6; k++) {
      const a = k * tau / 6, dx = Math.sin(a) * r, dy = Math.cos(a) * r;
      line(color, w, x, y, x + dx, y + dy);
      for (const side of [-.24, .24]) {
        line(color, w * .72, x + dx * .54, y + dy * .54, x + dx * .76 + dy * side, y + dy * .76 - dx * side);
      }
    }
  }

  if (id !== 1) {
    oval(64, 16, 8, 12, null, '#8a5525', 4);
    oval(64, 16, 8, 12, null, straw, 2);
    line(gold, 3, 64, 25, 64, 47);
  }
  switch (id) {
    case 1:
    case 17: {
      const bird = id === 1;
      const coat = bird ? glaze(37, 34, 69, '#d4f7f1', '#57b9b7', '#184d70') : '#785240';
      line(gold, 4, 50, 89, 50, 103, 43, 106);
      line(gold, 4, 65, 90, 67, 102, 60, 106);
      if (bird) {
        line('#bc8749', 7, 40, 108, 83, 101);
        line(ivory, 2, 40, 106, 83, 99);
      }
      poly(bird ? '#2c879a' : dark, [67, 73, 121, 44, 110, 69, 120, 76, 69, 87], ivory);
      oval(57, 70, 39, 28, coat, ivory, 2, .22);
      oval(38, 48, 22, 23, coat);
      oval(41, 71, 20, 24, bird ? ivory : '#ef5b37', null, 0, -.46);
      poly(gold, [21, 44, 5, 50, 22, 55], dark, 1);
      oval(31, 43, 4.5, 4.5, dark, ivory);
      oval(30, 42, 1.7, 1.7, white);
      poly(bird ? '#247c8b' : '#54372e', [46, 65, 64, 57, 104, 70, 82, 82, 57, 83], straw, 2);
      line(bird ? '#bdf6e7' : '#d6a16e', 3, 55, 68, 65, 74, 86, 73);
      if (bird) glint(43, 35, .72);
      break;
    }
    case 2:
      oval(42, 48, 26, 26, red);
      oval(86, 48, 26, 26, ivory);
      poly(red, [22, 65, 64, 30, 106, 65, 64, 111]);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = 64 + (i - j) * 11, y = 24 + (i + j) * 11;
        poly((i + j) % 2 ? red : ivory, [x, y, x + 11, y + 11, x, y + 22, x - 11, y + 11], '#92332c55', 1);
      }
      break;
    case 3:
      oval(64, 65, 33, 44, '#62768a', ivory);
      for (let row = 5; row >= 0; row--) {
        const count = [2, 3, 4, 3, 2, 1][row];
        for (let k = 0; k < count; k++) {
          const x = 64 + (k - (count - 1) / 2) * 17, y = 27 + row * 14;
          poly('#92afbd', [x - 11, y, x + 11, y, x + 7, y + 13, x, y + 20, x - 8, y + 12], ivory);
          line(white, 3, x - 5, y + 5, x, y + 12);
        }
      }
      break;
    case 4:
      poly('#7dc5ed', [48, 22, 80, 22, 86, 41, 65, 121, 43, 41], white, 3);
      poly('#e0fbff', [53, 25, 67, 25, 60, 44, 65, 115, 47, 42]);
      poly('#3a7baf', [67, 47, 82, 36, 66, 108]);
      line(white, 3, 51, 34, 73, 41, 54, 57, 72, 65, 60, 77);
      break;
    case 5:
      line(straw, 11, 37, 74, 34, 105);
      line(straw, 11, 82, 75, 88, 105);
      line(gold, 8, 50, 77, 48, 104);
      line(gold, 8, 73, 78, 70, 104);
      poly(straw, [10, 52, 33, 33, 51, 59, 92, 57, 106, 45, 96, 81, 37, 84, 28, 56, 14, 64], '#a56322');
      line(gold, 6, 28, 39, 32, 22, 53, 15, 68, 26);
      line(straw, 5, 34, 37, 40, 24, 57, 21);
      line(red, 6, 28, 60, 46, 46);
      for (const x of [50, 77]) line(red, 6, x, 61, x, 81);
      oval(27, 47, 2, 2, dark);
      break;
    case 6:
      poly('#c37437', [17, 69, 46, 58, 55, 38, 96, 32, 109, 78, 99, 94, 38, 100, 12, 89], straw, 3);
      oval(74, 40, 22, 8, dark, gold, 4, -.2);
      line(straw, 5, 17, 84, 40, 93, 96, 87);
      flake(71, 67, 13, ivory, 3);
      break;
    case 7:
      poly(red, [24, 44, 104, 44, 104, 94, 64, 108, 24, 94], gold, 5);
      line(ivory, 4, 25, 90, 36, 52, 50, 99, 64, 56, 78, 99, 94, 52, 103, 90);
      oval(64, 43, 40, 12, ivory, gold, 5);
      line(dark, 4, 36, 20, 71, 43);
      line(dark, 4, 89, 18, 51, 41);
      oval(71, 43, 5, 5, gold);
      oval(51, 41, 5, 5, gold);
      break;
    case 8:
    case 24: {
      const silver = id === 8;
      const color = silver ? glaze(45, 45, 73, white, '#a8c5d2', '#4e6677') : glaze(44, 47, 73, '#ffad85', red, '#721831');
      poly(gold, [53, 20, 75, 20, 79, 35, 49, 35], ivory);
      oval(64, 70, 43, 43, color, straw, 2);
      if (silver) {
        for (let k = 0; k < 23; k++) {
          const a = k * 2.4, r = 32 + k % 8;
          oval(64 + r * Math.cos(a), 70 + r * Math.sin(a), k % 3 + 1, 2, k % 2 ? '#847463' : ivory);
        }
        flake(64, 70, 24, white, 3);
      } else {
        line(gold, 3, 24, 58, 64, 64, 104, 58);
        line(gold, 3, 26, 86, 64, 90, 102, 86);
        ctx.font = 'bold 21px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = straw;
        ctx.fillText('192…', 64, 82);
      }
      glint(42, 48);
      break;
    }
    case 9:
      line(dark, 10, 54, 85, 54, 112, 47, 112);
      line(dark, 10, 74, 85, 74, 112, 81, 112);
      oval(64, 42, 17, 18, '#dba972');
      poly(pine, [44, 19, 84, 19, 81, 39, 47, 39], gold);
      line(dark, 5, 44, 38, 84, 38);
      for (const x of [58, 70]) oval(x, 45, 2, 2, dark);
      poly(red, [41, 58, 87, 58, 92, 86, 36, 86], straw);
      line(ivory, 5, 49, 58, 77, 85);
      line(dark, 5, 46, 80, 82, 80);
      break;
    case 10:
      oval(64, 68, 45, 45, ivory, '#c96624', 6);
      for (let k = 0; k < 10; k++) {
        const p = t => [64 + Math.sin(t * tau / 10) * 40, 68 + Math.cos(t * tau / 10) * 40];
        poly(k % 2 ? '#eb8d24' : '#d86a1d', [64, 68, ...p(k), ...p(k + .5), ...p(k + 1)], ivory, 2);
      }
      oval(64, 68, 6, 6, ivory);
      break;
    case 11:
      line(ivory, 19, 36, 52, 41, 34, 60, 27, 74, 35, 78, 47, 53, 109);
      line(red, 8, 30, 43, 46, 49);
      line(red, 8, 50, 24, 55, 39);
      line(red, 8, 69, 44, 83, 35);
      for (let k = 0; k < 4; k++) line(red, 8, 66 - 6 * k, 53 + k * 15, 80 - 6 * k, 59 + k * 15);
      break;
    case 12:
      line('#ac5525', 21, 23, 47, 38, 67, 62, 63, 101, 62);
      line('#ac5525', 23, 42, 108, 63, 79, 86, 108);
      oval(63, 41, 20, 20, '#bf6a30', ivory);
      oval(63, 74, 19, 23, '#bf6a30');
      for (const x of [56, 70]) oval(x, 37, 2.8, 2.8, white);
      line(ivory, 3, 56, 47, 63, 50, 70, 47);
      for (const y of [66, 79]) oval(63, y, 4, 4, red, ivory);
      break;
    case 13:
      oval(64, 98, 12, 12, '#995624', gold, 3);
      poly(glaze(48, 45, 54, ivory, gold, '#ac5e20'), [20, 91, 34, 77, 39, 43, 53, 26, 75, 26, 89, 43, 94, 77, 108, 91], straw, 3);
      line(straw, 6, 22, 92, 106, 92);
      line('#87411d', 3, 32, 82, 96, 82);
      glint(52, 46);
      break;
    case 14:
      oval(67, 60, 29, 36, red, ivory);
      line(red, 19, 48, 77, 25, 56);
      poly(red, [38, 63, 95, 62, 89, 101, 44, 101]);
      flake(68, 57, 20, ivory, 3);
      line(ivory, 18, 44, 99, 89, 99);
      for (let x = 47; x < 90; x += 8) line(gold, 2, x, 94, x, 104);
      break;
    case 15:
      flake(64, 68, 48, '#90bfd1', 10);
      flake(64, 68, 48, white, 6);
      oval(64, 68, 14, 14, null, ivory, 5);
      break;
    case 16:
      oval(64, 73, 28, 37, glaze(48, 51, 54, straw, '#c77328', '#66341e'), gold);
      poly(dark, [29, 56, 36, 35, 54, 26, 74, 26, 92, 35, 99, 56], straw);
      for (let k = 0; k < 4; k++) line(gold, 3, 39 + k * 12, 41, 45 + k * 12, 49, 51 + k * 12, 41);
      glint(49, 70, .82);
      break;
    case 18:
      for (const y of [74, 95]) line(red, 7, 14, y - 12, 25, y + 2, 107, y + 2);
      for (const x of [38, 86]) line(dark, 7, x, 57, x, 94);
      for (let k = 0; k < 3; k++) line(k % 2 ? gold : '#b06432', 10, 21 + k * 5, 39 + k * 12, 92 + k * 5, 39 + k * 12);
      line(ivory, 2, 26, 39, 64, 24, 100, 61);
      break;
    case 19:
      oval(64, 67, 35, 43, glaze(45, 41, 64, ivory, gold, '#a45c1d'), straw);
      line('#93551d', 4, 64, 25, 61, 43, 66, 67, 60, 90, 64, 109);
      for (const side of [-1, 1]) {
        for (const y of [43, 66, 86]) line('#a66421', 4, 64 + side * 12, y + 7, 64 + side * 17, y - 5, 64 + side * 23, y);
      }
      glint(48, 40, .76);
      break;
    case 20:
      oval(64, 83, 21, 29, ivory, gold);
      poly(glaze(43, 36, 59, '#ff9471', red, '#822735'), [17, 68, 28, 44, 52, 25, 76, 25, 100, 44, 111, 68, 64, 75], ivory, 3);
      for (const [x, y] of [[38, 56], [58, 38], [70, 60], [86, 47]]) oval(x, y, 5, 5, ivory);
      break;
    case 21:
      ctx.beginPath();
      ctx.moveTo(93, 25);
      ctx.bezierCurveTo(9, 5, 5, 124, 85, 111);
      ctx.quadraticCurveTo(105, 106, 112, 91);
      ctx.bezierCurveTo(55, 115, 42, 37, 93, 25);
      paint(glaze(40, 37, 72, white, straw, gold), ivory, 3);
      glint(44, 42, .86);
      break;
    case 22:
      oval(64, 69, 40, 47, blue, ivory, 3);
      oval(64, 87, 24, 23, white);
      oval(64, 53, 18, 18, white);
      for (const x of [57, 70]) oval(x, 49, 2, 2, dark);
      poly('#df6f26', [64, 54, 82, 59, 63, 60]);
      line(red, 8, 46, 68, 78, 68, 83, 88);
      for (const y of [81, 94]) oval(64, y, 3, 3, dark);
      break;
    case 23:
      line('#265f37', 40, 68, 44, 76, 63, 70, 81, 52, 95);
      line('#66a645', 33, 66, 41, 73, 60, 67, 77, 49, 92);
      for (const [x, y] of [[62, 40], [77, 52], [63, 65], [78, 73], [64, 84], [48, 94]]) oval(x, y, 4, 4, '#add66a', '#458136');
      glint(56, 41, .74);
      break;
  }
  ctx.restore();
}
