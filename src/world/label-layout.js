export function fitsLabel({ left, right, top, bottom }, occupied, width, height) {
  return left >= 4 && right <= width - 4 && top >= 4 && bottom <= height - 4
    && !occupied.some(box => left < box.right && right > box.left && top < box.bottom && bottom > box.top);
}

export function layoutLabels(candidates, occupied) {
  // 批量显示并量尺寸，避免逐项触发布局。
  for (const label of candidates) if (!label.width) label.el.hidden = false;
  for (const label of candidates) {
    if (label.width) continue;
    label.width = label.el.offsetWidth;
    label.height = label.el.offsetHeight;
  }
  for (const label of candidates) {
    const { el, x, y, width, height, district } = label;
    // 撞到界面或标注时，先在附近（以上移为主）找空位，找不到才隐藏。
    const step = height + 4, side = width / 2 + 10;
    const tries = district ? [[0, 0]] : [[0, 0], [0, -step], [0, -2 * step], [side, 0], [-side, 0],
      [side, -step], [-side, -step], [0, -3 * step], [side, -2 * step], [-side, -2 * step]];
    label.rect = null;
    for (const [dx, dy] of tries) {
      const cx = x + dx, cy = y + dy;
      const rect = { left: cx - width / 2, right: cx + width / 2, top: cy - height, bottom: cy };
      if (fitsLabel(rect, occupied, innerWidth, innerHeight)) { label.rect = rect; break; }
    }
    el.hidden = !label.rect;
    if (!label.rect) continue;
    const { left, right, bottom } = label.rect;
    occupied.push(label.rect);
    el.style.left = ((left + right) / 2).toFixed(1) + 'px';
    el.style.top = bottom.toFixed(1) + 'px';
  }
}
