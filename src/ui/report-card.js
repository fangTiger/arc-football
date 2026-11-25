// 本地 Canvas 战报：系统字体、纯布局与注入测量，不加载任何外部资源。
import { TEAM } from '../config.js';
import { FORM } from '../render/players.js';
import { roleOf } from '../match/rules.js';
import { shortA, fmtUsd, fmtInt } from './format.js';

const FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
const INK = '#eef5f7', MUTED = '#a2b4bd';

/** 按实际测量宽度截断；区域连省略号都放不下时返回空串。 */
export function fitText(measure, text, maxWidth) {
  const value = String(text);
  if (measure(value) <= maxWidth) return value;
  if (measure('…') > maxWidth) return '';
  const chars = Array.from(value);
  let lo = 0, hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(chars.slice(0, mid).join('') + '…') <= maxWidth) lo = mid; else hi = mid - 1;
  }
  return chars.slice(0, lo).join('') + '…';
}

/** 复用 FORM，与查地址球场相同地同时镜像横纵坐标，保持青左橙右。 */
export function reportLayout(report) {
  const pitch = { x: 716, y: 216, width: 440, height: 300 };
  const max = Math.max(1, ...report.slots.map(x => x.count));
  const slots = report.slots.map(slot => {
    const [x, y] = FORM[slot.idx], sign = slot.team ? -1 : 1;
    return { ...slot, x: pitch.x + pitch.width / 2 + x / 100 * (pitch.width - 24) * sign,
      y: pitch.y + pitch.height / 2 + y / 64 * (pitch.height - 24) * sign,
      r: 4 + 3 * Math.sqrt(slot.count / max) };
  });
  return { width: 1200, height: 675, pitch, slots, left: { x: 40, width: 624 }, footer: { x: 40, y: 626, width: 1120 } };
}

export function drawReport(canvas, report, { t, lang, url }) {
  const L = reportLayout(report), { pitch: p, slots } = L;
  canvas.width = L.width; canvas.height = L.height;
  const g = canvas.getContext('2d');
  g.fillStyle = '#0b1620'; g.fillRect(0, 0, L.width, L.height);
  g.textBaseline = 'middle';
  const text = (value, x, y, width, size = 16, color = INK, weight = 400, align = 'left') => {
    g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align;
    g.fillText(fitText(s => g.measureText(s).width, value, width), x, y);
  };
  const line = (x, y, x2, y2, color = '#29404c', width = 1) => {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
  };
  const circle = (x, y, r, color, fill = true) => {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); if (fill) { g.fillStyle = color; g.fill(); } else { g.strokeStyle = color; g.stroke(); }
  };
  text('ARC NIGHT MATCH', 40, 34, 624, 14, MUTED, 700);
  text(`${t('rpFullTime')} · ${t('matchN', { n: report.match })}`, 40, 77, 624, 32, INK, 750);
  text(t(report.net === 'testnet' ? 'netTest' : 'netMain'), 1156, 32, 450, 16, MUTED, 600, 'right');
  const date = new Date(report.endedAt).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  text(date, 1156, 62, 450, 15, MUTED, 400, 'right');
  const blocks = report.firstBlock == null ? '—' : `${fmtInt(report.firstBlock)}–${fmtInt(report.lastBlock)}`;
  text(`${t('block')} ${blocks}`, 1156, 90, 450, 14, MUTED, 400, 'right');
  line(40, 111, 1156, 111);

  text(t('team0'), 40, 173, 155, 25, TEAM[0].color, 700);
  text(`${report.score[0]} : ${report.score[1]}`, 350, 170, 300, 64, INK, 800, 'center');
  text(t('team1'), 664, 173, 155, 25, TEAM[1].color, 700, 'right');
  const stats = [
    ['rpPasses', `${report.passes[0]} : ${report.passes[1]}`], ['rpPossession', `${report.possession[0]}% : ${report.possession[1]}%`],
    ['rpSteals', fmtInt(report.steals)], ['rpShots', fmtInt(report.shots)],
    ['rpOnPitch', fmtInt(report.seen)], ['rpVolume', `${fmtUsd(report.volume)} USDC`],
    ['rpBiggest', `${fmtUsd(report.biggest)} USDC`],
  ];
  stats.forEach(([key, value], i) => {
    const col = i % 2, row = Math.floor(i / 2), x = 40 + col * 324, y = 242 + row * 35;
    text(t(key), x, y, 128, 14, MUTED);
    text(value, x + 300, y, 164, 16, INK, 600, 'right');
    line(x, y + 17, x + 300, y + 17);
  });
  text(t('rpGoals'), 40, 392, 624, 16, MUTED, 700);
  if (!report.goals.length) text(t('rpNoGoals'), 40, 427, 624, 16, MUTED);
  report.goals.forEach((goal, i) => {
    const y = 420 + i * 20;
    text(`${goal.minute}' · ${t('team' + goal.team)} · ${shortA(goal.addr)}`, 40, y, 340, 14, TEAM[goal.team].color);
    text(`${fmtUsd(goal.amount)} USDC · ${t('hashEnds', { h: goal.hash.slice(-1) })}`, 664, y, 270, 13, MUTED, 400, 'right');
  });
  line(40, 581, 664, 581);
  const star = report.star;
  text(t('rpStar'), 40, 601, 145, 14, MUTED, 600);
  const starText = star ? `${shortA(star.addr)} · ${t('team' + star.team)} · ${t('role_' + roleOf(star.idx))}${star.idx ? ' ' + star.idx : ''} · ${t(star.count === 1 ? 'rpTouch' : 'rpTouches', { n: star.count })}` : '—';
  text(starText, 664, 601, 470, 15, star ? TEAM[star.team].color : MUTED, 500, 'right');

  text(t('rpPassMap'), p.x, 167, p.width, 20, INK, 650);
  g.fillStyle = '#0f3d2a'; g.fillRect(p.x, p.y, p.width, p.height);
  g.fillStyle = '#164b35';
  for (const x of [p.x + p.width * 0.2, p.x + p.width * 0.6]) g.fillRect(x, p.y, p.width * 0.2, p.height);
  g.strokeStyle = '#91b5a5'; g.lineWidth = 1; g.strokeRect(p.x, p.y, p.width, p.height);
  line(p.x + p.width / 2, p.y, p.x + p.width / 2, p.y + p.height, '#91b5a5');
  circle(p.x + p.width / 2, p.y + p.height / 2, 40, '#91b5a5', false);
  for (const side of [0, 1]) g.strokeRect(p.x + (side ? p.width - 66 : 0), p.y + 66, 66, p.height - 132);
  const maxLink = Math.max(1, ...report.links.map(x => x.count));
  for (const link of report.links) {
    const a = slots.find(x => x.team === link.from[0] && x.idx === link.from[1]);
    const b = slots.find(x => x.team === link.to[0] && x.idx === link.to[1]);
    const color = TEAM[a.team].color;
    g.globalAlpha = 0.55; g.lineWidth = 1 + 4 * Math.sqrt(link.count / maxLink);
    if (a === b) circle(a.x, a.y - a.r - 5, a.r + 5, color, false);
    else {
      // 箭头在接球点圆周外停止，双向连线各自向左弯曲。
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), bend = Math.min(18, d * 0.16);
      const cx = (a.x + b.x) / 2 - dy / d * bend, cy = (a.y + b.y) / 2 + dx / d * bend;
      const angle = Math.atan2(b.y - cy, b.x - cx), endX = b.x - Math.cos(angle) * (b.r + 3), endY = b.y - Math.sin(angle) * (b.r + 3);
      g.strokeStyle = color; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(cx, cy, endX, endY); g.stroke();
      g.fillStyle = color; g.beginPath(); g.moveTo(endX, endY);
      g.lineTo(endX - 6 * Math.cos(angle - 0.5), endY - 6 * Math.sin(angle - 0.5));
      g.lineTo(endX - 6 * Math.cos(angle + 0.5), endY - 6 * Math.sin(angle + 0.5)); g.closePath(); g.fill();
    }
  }
  g.globalAlpha = 1;
  for (const n of slots) {
    circle(n.x, n.y, n.r + 2, '#0b1620'); circle(n.x, n.y, n.r, TEAM[n.team].color);
    text(n.idx, n.x, n.y + n.r + 12, 26, 11, INK, 600, 'center');
  }
  text(t('rpMapLegend'), p.x, 548, p.width, 13, MUTED);
  circle(p.x + 5, 580, 5, TEAM[0].color);
  text(t('team0'), p.x + 18, 580, 170, 14, TEAM[0].color);
  circle(p.x + 205, 580, 5, TEAM[1].color);
  text(t('team1'), p.x + 218, 580, 170, 14, TEAM[1].color);

  line(40, 620, 1156, 620);
  // 输入可以是完整页面 URL；图片始终去掉地址查询参数和锚点。
  const pageUrl = String(url).split(/[?#]/)[0];
  text(pageUrl, L.footer.x, 636, L.footer.width, 14, MUTED);
  text(t('rpDisclaimer'), L.footer.x, 659, L.footer.width, 13, MUTED);
}
