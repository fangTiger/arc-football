export function layoutLabels(candidates, occupied) {
  // 批量显示并量尺寸，避免逐项触发布局。
  for (const label of candidates) if (!label.width) label.el.hidden = false;
  for (const label of candidates) {
    if (label.width) continue;
    label.width = label.el.offsetWidth;
    label.height = label.el.offsetHeight;
  }
  const blocked = (left, right, top, bottom) => left < 4 || right > innerWidth - 4 || top < 4 || bottom > innerHeight - 4
    || occupied.some(box => left < box.right && right > box.left && top < box.bottom && bottom > box.top);
  for (const { el, x, y, width, height, district } of candidates) {
    // 撞到界面或标注时，先在附近（以上移为主）找空位，找不到才隐藏。
    const step = height + 4, side = width / 2 + 10;
    const tries = district ? [[0, 0]] : [[0, 0], [0, -step], [0, -2 * step], [side, 0], [-side, 0],
      [side, -step], [-side, -step], [0, -3 * step], [side, -2 * step], [-side, -2 * step]];
    const spot = tries.map(([dx, dy]) => [x + dx, y + dy])
      .find(([cx, cy]) => !blocked(cx - width / 2, cx + width / 2, cy - height, cy));
    el.hidden = !spot;
    if (!spot) continue;
    const [cx, cy] = spot;
    occupied.push({ left: cx - width / 2, right: cx + width / 2, top: cy - height, bottom: cy });
    el.style.left = cx.toFixed(1) + 'px';
    el.style.top = cy.toFixed(1) + 'px';
  }
}
