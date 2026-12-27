// 路面图集的绘制。只用画布和普通数组，页面和后台线程共用。
export const PADDING = 4;
const JOIN_RADIUS = 2;

function tracePaths(ctx, roads, channel, expand = 0) {
  for (const { w, type, lines } of roads) {
    ctx.strokeStyle = channel ? ['#ff0000', '#00ff00', '#0000ff'][channel - 1]
      : 'rgb(' + Array(3).fill(Math.round(type * 255)).join(',') + ')';
    ctx.lineWidth = channel ? [w * .91, w * .91 + .75, w + 2.35][channel - 1] + expand : w + 2.35;
    ctx.beginPath();
    for (let i = 0; i < lines.length; i += 4) { ctx.moveTo(lines[i], lines[i + 1]); ctx.lineTo(lines[i + 2], lines[i + 3]); }
    ctx.stroke();
  }
}

/**
 * 两通道图集：从步道到沥青的分段覆盖值，以及俯瞰使用的道路等级。
 * @param {{width: number, height: number, tiles: {pixels: number, metre: number, left: number, top: number, u: number, v: number, roads: {w: number, type: number, lines: Float64Array}[]}[]}} layout
 * @param {HTMLCanvasElement|OffscreenCanvas} canvas
 */
export function paintAtlas({ tiles, width, height }, canvas) {
  const data = new Uint8Array(width * height * 2), ctx = canvas.getContext('2d', { willReadFrequently: true });
  // 整像素比较：大半是空地或路面中央，不必逐通道计算。
  const [empty, solid] = new Uint32Array(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]).buffer);
  for (const { pixels: n, metre, left, top, u, v, roads } of tiles) {
    if (canvas.width !== n) { canvas.width = canvas.height = n; }
    const setPass = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, n, n);
      ctx.globalCompositeOperation = 'lighten'; ctx.lineCap = 'round';
      ctx.setTransform(1 / metre, 0, 0, 1 / metre, PADDING - left / metre, PADDING - top / metre);
    };
    const close = metre === 1 ? JOIN_RADIUS : 0;
    setPass();
    for (const channel of [1, 2, 3]) tracePaths(ctx, roads, channel, close * 2);
    const mask = ctx.getImageData(0, 0, n, n).data, whole = new Uint32Array(mask.buffer);
    setPass();
    tracePaths(ctx, roads, 0);
    const type = ctx.getImageData(0, 0, n, n).data;
    const shifts = [-2, 2, -2 * n, 2 * n, -n - 1, -n + 1, n - 1, n + 1];
    for (let y = 0; y < n; y++) {
      const row = close && y >= 2 && y < n - 2;
      let dst = ((v + y) * width + u) * 2;
      for (let x = 0, p = y * n; x < n; x++, p++, dst += 2) {
        data[dst + 1] = type[p * 4];
        const pixel = whole[p];
        if (pixel === empty) continue;
        // 先外扩再缩回，给交汇处的内角留圆弧。分块边缘使用同一世界坐标及留白。
        const shrink = row && x >= 2 && x < n - 2;
        if (pixel === solid && (!shrink || shifts.every(offset => whole[p + offset] === solid))) { data[dst] = 255; continue; }
        let field = 0;
        for (let c = 0; c < 3; c++) {
          let value = mask[p * 4 + c];
          if (value && shrink) for (const offset of shifts) value = Math.min(value, mask[(p + offset) * 4 + c]);
          field += value * (c === 2 ? .4 : .3);
        }
        data[dst] = Math.round(field);
      }
    }
  }
  return data;
}
