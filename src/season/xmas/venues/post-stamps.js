// 邮票底层沿用原贺卡及邮戳的位置，币种决定正面的插图。
const colors = { EUR: '#844953', GBP: '#3b6658', USD: '#3a6176', SGD: '#776248' };

export function seasonalPostage(ctx, { currency }) {
  const key = currency?.slice(0, 3);
  ctx.save();
  ctx.translate(505, 44);
  ctx.fillStyle = '#fff3d4';
  ctx.fillRect(-6, -6, 77, 81);
  ctx.fillStyle = colors[key] ?? '#4c6472';
  ctx.fillRect(0, 0, 65, 69);
  ctx.fillStyle = '#e6d7ad';
  ctx.strokeStyle = '#f2dfb4';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  if (key === 'EUR' || key === 'USD') {
    ctx.beginPath(); ctx.moveTo(8, 33); ctx.lineTo(30, 14); ctx.lineTo(55, 34); ctx.closePath(); ctx.fill();
    ctx.fillRect(14, 34, 34, 23);
    ctx.fillStyle = colors[key];
    ctx.fillRect(27, 43, 9, 14);
    if (key === 'EUR') for (const x of [8, 17, 26, 35, 44, 53]) ctx.fillRect(x, 34, 3, 6);
    else {
      ctx.fillStyle = '#f2dfb4';
      for (let i = 0; i < 9; i++) ctx.fillRect(6 + i * 8 % 53, 6 + i * 7 % 53, 2.5, 2.5);
    }
  } else if (key === 'GBP') {
    ctx.beginPath(); ctx.ellipse(31, 39, 17, 15, .42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b65b51';
    ctx.beginPath(); ctx.ellipse(39, 38, 11, 14, -.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(42, 26, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e3025';
    ctx.fillRect(44, 24, 3, 3);
    ctx.fillRect(51, 26, 8, 2);
  } else if (key === 'SGD') {
    ctx.beginPath(); ctx.moveTo(30, 57); ctx.quadraticCurveTo(35, 35, 31, 22);
    for (const dx of [-24, -16, 6, 24]) {
      ctx.moveTo(31, 22); ctx.quadraticCurveTo(31 + dx * .6, 12, 31 + dx, 30);
    }
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? '#f1ba75' : '#d36b65';
      ctx.beginPath(); ctx.arc(12 + i * 6, 27 + i % 3 * 4, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.translate(32.5, 34.5);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 21);
      ctx.moveTo(-5, 12); ctx.lineTo(0, 17); ctx.lineTo(5, 12); ctx.stroke();
    }
  }
  ctx.restore();
}
