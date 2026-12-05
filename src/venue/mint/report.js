import { fitText } from '../../ui/report-card.js';
import { createPeriod } from '../period.js';
import { MINT_SHIFT_MS, MINT_SYMBOLS } from './config.js';
import { emptyMintTotals } from './rules.js';

const reasonGroup = {
  'cctp-in': 'cctp', 'cctp-out': 'cctp', 'gateway-in': 'gateway', 'gateway-out': 'gateway',
  other: 'other', pending: 'pending',
};

export function summarizeMintShift(shift, reasonFor) {
  const totals = shift?.totals ?? emptyMintTotals();
  const reasons = { cctp: 0, gateway: 0, other: 0, pending: 0 };
  const maxBatch = { USDC: null, EURC: null };
  const minters = { USDC: new Map(), EURC: new Map() };
  const timeline = [...(shift?.actions ?? [])]
    .sort((a, b) => a.at - b.at || a.block - b.block || a.ref.logIndex - b.ref.logIndex);

  for (const action of timeline) {
    const { symbol, amountRaw, minter, minterLabel, type } = action;
    const resolved = reasonFor?.(action);
    const reason = resolved?.reason ?? resolved ?? action.supplyReason;
    const group = Object.hasOwn(reasonGroup, reason) ? reasonGroup[reason] : 'pending';
    reasons[group]++;
    if (!maxBatch[symbol] || amountRaw > maxBatch[symbol].amountRaw) maxBatch[symbol] = action;
    if (type !== 'press' || !minter) continue;
    const row = minters[symbol].get(minter) ?? { minter, label: minterLabel, amountRaw: 0n, count: 0 };
    row.amountRaw += amountRaw;
    row.count++;
    minters[symbol].set(minter, row);
  }

  const topMinters = Object.fromEntries(MINT_SYMBOLS.map(symbol => [symbol, [...minters[symbol].values()]
    .sort((a, b) => a.amountRaw === b.amountRaw ? a.minter.localeCompare(b.minter) : a.amountRaw > b.amountRaw ? -1 : 1)
    .slice(0, 5).map(row => ({ ...row, amount: Number(row.amountRaw) / 1e6 }))]));
  return { totals, reasons, maxBatch, topMinters, timeline };
}

/** 先封存上一班，再将同一时刻交给规则；原因查询应只使用已有缓存。 */
export function createMintPeriod({ now, readState = () => undefined, reasonFor } = {}) {
  const period = createPeriod({
    lengthMs: MINT_SHIFT_MS,
    now,
    snapshot({ start }) {
      const shift = readState()?.shift;
      return shift?.start === start && shift.actions.length ? summarizeMintShift(shift, reasonFor) : undefined;
    },
  });
  const withEmpty = snapshot => snapshot?.empty ? { ...snapshot, data: summarizeMintShift() } : snapshot;
  return {
    get current() { return period.current; },
    get history() { return period.history.map(withEmpty); },
    roll: time => withEmpty(period.roll(time)),
  };
}

function drawShiftHero(ctx, box, data, period, zh, signed, compact) {
  const { x, y, width } = box;
  const ink = '#eef5f7', muted = '#a2b4bd', grid = '#29404c', green = '#62d4a6', red = '#f59d89';
  const press = '#e9bb6e', furnace = '#79baff';
  const left = x + 24;
  function rect(color, at, top, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(at, top, w, h);
  }
  function text(value, at, top, w, size = 15, color = ink) {
    ctx.textAlign = 'left';
    ctx.font = `${size}px system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(fitText(s => ctx.measureText(s).width, value, w), at, top);
  }

  text(zh ? '净发行' : 'Net issuance', left, y + 25, 470, 20);
  const plotLeft = left + 65, half = 112, zero = plotLeft + half;
  const scale = Math.max(1, ...MINT_SYMBOLS.map(symbol => Math.abs(data.totals[symbol].net)));
  rect(grid, zero, y + 48, 1, 86);
  MINT_SYMBOLS.forEach((symbol, i) => {
    const top = y + 68 + i * 42;
    const net = data.totals[symbol].net;
    const length = Math.abs(net) / scale * half;
    rect(net < 0 ? red : green, net < 0 ? zero - length : zero, top - 9, length, 18);
    text(symbol, left, top, 63, 15, muted);
    text(signed(net), plotLeft + 2 * half + 12, top, 173);
  });

  const reasonX = x + 465;
  text(zh ? '原因构成' : 'Reasons', reasonX, y + 25, 175, 18);
  const labels = zh ? ['跨链桥', '金库', '其他', '待识别'] : ['CCTP', 'Gateway', 'Other', 'Pending'];
  Object.values(data.reasons).forEach((count, i) => {
    text(labels[i], reasonX, y + 58 + i * 26, 110, 15, muted);
    text(String(count), reasonX + 113, y + 58 + i * 26, 65);
  });

  const rankX = x + 665, rankWidth = (width - 665 - 24) / 2;
  text(zh ? '铸造方前 5' : 'Top 5 minters', rankX, y + 25, 410, 18);
  MINT_SYMBOLS.forEach((symbol, i) => {
    const at = rankX + i * rankWidth;
    text(symbol, at, y + 51, rankWidth, 14, muted);
    data.topMinters[symbol].forEach((row, rank) => {
      const label = !zh && row.label?.startsWith('未知铸造方 #')
        ? row.label.replace('未知铸造方', 'Unknown minter') : row.label ?? row.minter;
      text(`${rank + 1}. ${label} · ${compact.format(row.amount)}`, at, y + 75 + rank * 20, rankWidth - 8, 14);
    });
  });

  rect(grid, left, y + 178, width - 48, 1);
  text(zh ? '班次时间轴' : 'Shift timeline', left, y + 205, 320, 20);
  const laneStart = left + 86, laneWidth = width - 134;
  for (const [i, label, color] of [
    [0, zh ? '冲压' : 'Press', press], [1, zh ? '熔炉' : 'Furnace', furnace],
  ]) {
    const top = y + 245 + i * 43;
    rect(grid, laneStart, top, laneWidth, 1);
    text(label, left, top, 84, 15, color);
  }
  for (const action of data.timeline) {
    const progress = Math.max(0, Math.min(1, (action.at - period.start) / (period.end - period.start)));
    const burn = action.type === 'furnace';
    const height = action.symbol === 'EURC' ? 10 : 20;
    rect(burn ? furnace : press, laneStart + progress * laneWidth - 1,
      y + (burn ? 288 : 245) - height / 2, 2, height);
  }
  const clock = new Intl.DateTimeFormat(zh ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  for (let i = 0; i <= 5; i++) {
    const at = laneStart + i * laneWidth / 5;
    rect(grid, at, y + 306, 1, 7);
    text(clock.format(period.start + i * (period.end - period.start) / 5), at - 21, y + 330, 52, 13, muted);
  }
}

/** 生成 VenueKit 报告数据，绘制和分享沿用共用 Canvas 报告卡。 */
export function buildShiftReport(snapshot, { lang = 'zh', net, url } = {}) {
  const zh = lang === 'zh';
  const locale = zh ? 'zh-CN' : 'en-GB';
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 });
  const signed = n => (n > 0 ? '+' : '') + amount.format(n);
  const { start, end, empty, data = summarizeMintShift() } = snapshot;
  const period = { start, end, empty };
  const metrics = MINT_SYMBOLS.flatMap(symbol => {
    const stats = data.totals[symbol];
    return [
      { label: symbol + (zh ? ' 铸造（笔 · 金额）' : ' minted (count · amount)'), value: `${stats.mintCount} · ${amount.format(stats.minted)}` },
      { label: symbol + (zh ? ' 销毁（笔 · 金额）' : ' burned (count · amount)'), value: `${stats.burnCount} · ${amount.format(stats.burned)}` },
      { label: symbol + (zh ? ' 净发行' : ' net issuance'), value: signed(stats.net) },
      { label: symbol + (zh ? ' 最大一炉' : ' largest batch'), value: amount.format(data.maxBatch[symbol]?.amount ?? 0) },
    ];
  });
  const blocks = data.timeline.map(action => action.block).filter(Number.isSafeInteger);
  return {
    title: zh ? '造币厂班次报表' : 'Mint shift report',
    period, net, metrics, eventCount: data.timeline.length,
    firstBlock: blocks.reduce((min, block) => Math.min(min ?? block, block), undefined),
    lastBlock: blocks.reduce((max, block) => Math.max(max ?? block, block), undefined),
    footer: { url: url ?? globalThis.location?.href },
    hero: (ctx, box) => drawShiftHero(ctx, box, data, period, zh, signed, compact),
  };
}
