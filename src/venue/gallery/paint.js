const palettes = [
  [[22, 29, 53], [241, 99, 58], [244, 193, 98], [115, 177, 220]],
  [[16, 48, 48], [232, 173, 81], [104, 202, 166], [244, 229, 177]],
  [[50, 22, 58], [209, 83, 146], [251, 177, 175], [144, 145, 223]],
  [[19, 35, 70], [51, 153, 210], [251, 208, 110], [231, 102, 92]],
  [[53, 26, 24], [222, 78, 53], [248, 225, 168], [133, 182, 142]],
  [[20, 30, 45], [116, 145, 228], [248, 168, 112], [223, 231, 211]],
  [[39, 34, 52], [197, 165, 234], [106, 203, 193], [247, 194, 104]],
  [[25, 43, 31], [161, 192, 81], [236, 114, 97], [242, 219, 165]],
];

function hash(value) {
  let seed = 2166136261;
  for (const letter of value) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  return (seed ^ (seed >>> 16)) >>> 0;
}

export function seriesStyle(series) {
  const seed = hash(series.toLowerCase());
  return { palette: palettes[seed % palettes.length], composition: (seed >>> 11) % 12 };
}

const fraction = x => x - Math.floor(x);

export function artPixels(series, tokenId, width, height) {
  const { palette, composition } = seriesStyle(series);
  const seed = hash(series.toLowerCase() + ':' + tokenId);
  let random = seed || 1;
  function next() {
    random ^= random << 13;
    random ^= random >>> 17;
    random ^= random << 5;
    return (random >>> 0) / 2 ** 32;
  }

  // 全局色板来自系列，画幅内的节奏、重心和色量来自藏品编号。
  const cx = .25 + next() * .5, cy = .24 + next() * .52;
  const angle = (next() - .5) * 2.2, cos = Math.cos(angle), sin = Math.sin(angle);
  const scale = .76 + next() * .64, count = 3 + Math.floor(next() * 5);
  const ratio = .25 + next() * .49, offset = next(), detail = .04 + next() * .09;
  const accents = next() < .5 ? [0, 1, 2, 3] : [0, 2, 1, 3];
  const pieces = composition === 5 ? Array.from({ length: count }, () => {
    const turn = next() * Math.PI;
    return { x: next() - .5, y: next() - .5, w: .10 + next() * .31, h: .07 + next() * .20,
      sin: Math.sin(turn), cos: Math.cos(turn), ink: 1 + Math.floor(next() * 3) };
  }) : [];
  const pixels = new Uint8ClampedArray(width * height * 4);

  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    const u = x / width, v = y / height, dx = (u - cx) * scale, dy = (v - cy) * scale;
    const a = dx * cos - dy * sin, b = dx * sin + dy * cos;
    const radius = Math.hypot(a, b);
    let band = 0;
    let edge = 0;

    switch (composition) {
      case 0: { // 条纹与反向色带
        const stripe = (a + .34 * Math.abs(b)) * count + offset;
        edge = fraction(stripe);
        band = edge < detail ? 3 : edge < ratio ? 1 : (Math.floor(stripe) % 3 === 0 ? 0 : 2);
        break;
      }
      case 1: { // 同心圆
        edge = fraction(radius * count * 1.4 + offset * .5);
        band = radius < .11 + ratio * .18 ? 3 : edge < ratio ? 1 : edge > .85 ? 2 : 0;
        break;
      }
      case 2: { // 网格色块
        const col = a * count + offset, row = b * (count - 1);
        const cell = fraction(Math.floor(col) * .618 + Math.floor(row) * .414 + offset);
        edge = Math.min(fraction(col), fraction(row));
        band = edge < detail ? 0 : cell < ratio ? 1 : cell < .81 ? 2 : 3;
        break;
      }
      case 3: { // 波浪
        const wave = b + .14 * Math.sin(a * (count + 2) + offset * 6);
        edge = fraction(wave * count + offset);
        band = edge < ratio ? 1 : edge < ratio + detail ? 3 : wave < 0 ? 2 : 0;
        break;
      }
      case 4: { // 放射
        const ray = (Math.atan2(b, a) / (2 * Math.PI) + offset) * (count + 5);
        edge = fraction(ray);
        band = radius < .09 + offset * .16 ? 0 : edge < ratio ? 1 : fraction(radius * count) < .6 ? 2 : 3;
        break;
      }
      case 5: { // 拼贴
        band = b < (ratio - .5) * .6 ? 1 : 0;
        for (const piece of pieces) {
          const px = a - piece.x, py = b - piece.y;
          const across = Math.abs(px * piece.cos - py * piece.sin) / piece.w;
          const down = Math.abs(px * piece.sin + py * piece.cos) / piece.h;
          if (across < 1 && down < 1) {
            edge = Math.max(across, down);
            band = edge > 1 - detail ? 0 : piece.ink;
          }
        }
        break;
      }
      case 6: { // 点阵
        const row = b * count + offset;
        const col = a * count + Math.floor(row) * .5;
        const dot = Math.hypot(fraction(col) - .5, fraction(row) - .5);
        edge = fraction(radius * 3);
        band = dot < .18 + ratio * .29 ? (edge < ratio ? 3 : 1) : a + b > (ratio - .5) * .7 ? 2 : 0;
        break;
      }
      case 7: { // 对角分割
        const seam = b + a * (.4 + offset) + ratio - .5;
        const cuts = fraction((a - b) * count);
        edge = Math.abs(seam);
        band = edge < detail ? 3 : seam > 0 ? (cuts < ratio ? 1 : 2) : (edge < .28 && cuts < ratio ? 2 : 0);
        break;
      }
      case 8: { // 三角镶嵌
        const row = b * count, col = a * count + Math.floor(row) * .5;
        const u = fraction(col), v = fraction(row);
        const split = u > .5 ? 2 * (1 - u) : u * 2;
        edge = Math.abs(split - v);
        const cell = fraction(Math.floor(col) * .618 + Math.floor(row) * .271 + offset);
        band = edge < detail ? 3 : split < v ? 0 : cell < ratio ? 1 : 2;
        break;
      }
      case 9: { // 阶梯地形
        const contour = a + Math.round(b * count) * .14;
        edge = fraction(contour * 2 + offset);
        band = edge < detail ? 3 : contour > ratio - .4 ? 1 : edge < ratio ? 2 : 0;
        break;
      }
      case 10: { // 交叠轨道
        const outer = Math.abs(Math.hypot(a + .22, b * 1.62) - (.23 + ratio * .4));
        const inner = Math.abs(Math.hypot((a - .16) * 1.4, b + .14) - (.12 + offset * .34));
        edge = Math.min(outer, inner);
        band = outer < detail && inner < detail ? 3 : outer < detail ? 1 : inner < detail ? 2 :
          fraction(radius * count) < .09 ? 3 : 0;
        break;
      }
      case 11: { // 菱形棋盘
        const row = (a + b) * count, col = (a - b) * count + offset;
        edge = Math.min(fraction(row), fraction(col));
        band = edge < detail ? 3 : (Math.floor(row) + Math.floor(col)) % 2 === 0 ? 1 : a > ratio - .5 ? 2 : 0;
        break;
      }
    }
    const grain = (Math.imul(seed ^ (x + 131 * y), 1597334677) >>> 28) - 7;
    const shade = grain + 14 * (1 - v) - 20 * radius + (edge < .04 ? 10 : 0);
    const color = palette[accents[band]];
    for (let channel = 0; channel < 3; channel++) pixels[i + channel] = color[channel] + shade;
    pixels[i + 3] = 255;
  }
  return pixels;
}

export function paintArt(ctx, width, height, series, tokenId) {
  const image = ctx.createImageData(width, height);
  image.data.set(artPixels(series, tokenId, width, height));
  ctx.putImageData(image, 0, 0);
}
