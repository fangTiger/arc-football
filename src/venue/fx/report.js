import { t } from '../../world/i18n-city.js';
import { formatSummaryAmount as formatAmount, formatFxRate } from '../amount.js';
import { CANDLE_MS, summarize, initialFxState } from './rules.js';

export const rateText = value => Number.isFinite(value) ? value.toFixed(6) : '—';
export const timeText = value => Number.isFinite(value) ? t('fxSeconds', { n: value.toFixed(1) }) : '—';
export const seatText = seat => seat ? t('fxSeat', { n: seat }) : t('fxUnassigned');
export const ohlc = [['fxOpen', 'open'], ['fxHigh', 'high'], ['fxLow', 'low'], ['fxClose', 'close']];
export const clockText = at => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

function graph(ctx, rows, { x, y, width, height, start, end, candles }) {
  const low = Math.min(...rows.map(row => candles ? row.low : row.rate));
  const high = Math.max(...rows.map(row => candles ? row.high : row.rate));
  const span = Math.max(.000006, high - low) * 1.22;
  const px = at => x + (at - start) / Math.max(1, end - start) * width;
  const py = rate => y + height * (.5 - (rate - (high + low) / 2) / span);
  for (let i = 0; i < 5; i++) {
    const at = y + height * i / 4;
    ctx.fillStyle = '#ffffff21';
    ctx.fillRect(x, at, width, 1);
    if (rows.length) {
      ctx.fillStyle = '#d1bf9f';
      ctx.font = (candles ? 15 : 21) + 'px monospace';
      ctx.fillText(rateText((high + low) / 2 + span * (.5 - i / 4)), x, at - 9);
    }
  }
  if (!rows.length) return;
  if (candles) {
    for (const bar of rows) {
      const x = px(bar.at + CANDLE_MS / 2);
      const top = py(Math.max(bar.close, bar.open));
      ctx.fillStyle = bar.close >= bar.open ? '#8dd5b5' : '#eea181';
      ctx.fillRect(x - 1, py(bar.high), 2, Math.max(2, py(bar.low) - py(bar.high)));
      ctx.fillRect(x - 8, top - 1, 16, Math.max(3, Math.abs(py(bar.open) - py(bar.close))));
    }
  } else {
    ctx.beginPath();
    rows.forEach(({ at, rate }, i) => ctx[i ? 'lineTo' : 'moveTo'](px(at), py(rate)));
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffce78';
    ctx.stroke();
    for (const { at, rate } of rows) {
      ctx.beginPath();
      ctx.arc(px(at), py(rate), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffce78';
      ctx.fill();
    }
  }
}

export function drawTrend(canvas, rows, start, end) {
  const ctx = canvas.getContext('2d');
  canvas.width = 650;
  canvas.height = 360;
  ctx.fillStyle = '#101d21';
  ctx.fillRect(0, 0, 650, 360);
  graph(ctx, rows, { x: 24, y: 33, width: 602, height: 277, start, end });
  ctx.fillStyle = '#dfd1b3';
  ctx.font = '20px monospace';
  ctx.fillText(clockText(start), 24, 344);
  ctx.textAlign = 'right';
  ctx.fillText(clockText(end), 626, 344);
  if (!rows.length) {
    ctx.textAlign = 'center';
    ctx.fillText(t('fxReportEmpty'), 325, 175);
  }
}

export function fxReport({ start, end, data }, net) {
  const summary = data ?? summarize(initialFxState(), { start, end });
  return {
    title: t('fxReport'), period: { start, end, empty: !summary.count }, net,
    firstBlock: summary.firstBlock, lastBlock: summary.lastBlock,
    footer: { disclaimer: t('fxUnofficial') + ' · ' + t('fxDisclaimer') },
    paper(ctx) {
      function text(value, x, y, width, size = 19, color = '#efdfbc') {
        ctx.font = size + 'px system-ui, sans-serif';
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.fillText(value, x, y, width);
      }
      ctx.fillStyle = '#101d21';
      ctx.fillRect(40, 125, 1120, 470);
      text(t('fxCandles') + ' · ' + formatFxRate(summary.close), 62, 155, 430, 24);
      ohlc.forEach(([key, field], i) => text(t(key) + '  ' + formatFxRate(summary[field]), 62 + i * 165, 196, 157, 16));
      graph(ctx, summary.candles, { x: 64, y: 235, width: 663, height: 222, start, end, candles: true });
      text(clockText(start), 64, 476, 102, 15);
      text(clockText(end), 676, 476, 72, 15);
      if (!summary.count) text(t('fxReportEmpty'), 272, 348, 320, 25);
      ctx.fillStyle = '#d0ab682e';
      ctx.fillRect(754, 145, 1, 420);
      text(t('fxSeatShare'), 779, 155, 355, 23);
      const shares = [...summary.seats].sort((a, b) => b.share - a.share);
      const shown = shares.length > 8 ? [...shares.slice(0, 7), {
        label: '+' + (shares.length - 7), share: shares.slice(7).reduce((sum, row) => sum + row.share, 0),
      }] : shares;
      shown.forEach(({ seat, share, label }, i) => {
        text(label ?? seatText(seat), 779, 192 + i * 23, 160, 16);
        text((share * 100).toFixed(1) + '%', 1001, 192 + i * 23, 130, 16);
        ctx.fillStyle = '#b28f5566';
        ctx.fillRect(918, 188 + i * 23, 73 * share, 6);
      });
      text(t('fxDuration'), 779, 399, 350, 23);
      summary.duration.forEach((count, i) => text(['< 60 s', '60–299 s', '≥ 300 s'][i] + '   ' + count, 779 + i * 120, 431, 112, 15));
      text(t('fxLargest') + '   ' + (summary.largest ? '#' + summary.largest.tradeId + ' · ' + formatAmount(summary.largest.usdc) + ' USDC' : '—'), 779, 473, 350, 18);
      const metrics = [
        [t('fxCount'), String(summary.count)], [t('fxVolume'), formatAmount(summary.usdc) + ' USDC'],
        ['VWAP', formatFxRate(summary.vwap)], [t('fxEURCTransfers'), String(summary.eurc.count)],
        [t('fxEURCVolume'), formatAmount(summary.eurc.volume) + ' EURC'],
      ];
      metrics.forEach(([label, value], i) => {
        const x = 65 + i * 219;
        text(label, x, 527, 207, 16, '#d3ba92');
        text(value, x, 556, 207, 22);
      });
    },
  };
}
