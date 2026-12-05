import { createPeriod } from '../period.js';
import { WATCH_MS, watchOrder } from './rules.js';

export function summarizeWatch(watch) {
  const timeline = [...watch?.actions ?? []].sort(watchOrder);
  const destinations = {};
  for (const { landing: { place } } of timeline) destinations[place] = (destinations[place] ?? 0) + 1;
  return {
    timeline,
    topThree: [...timeline].sort((a, b) => b.amountUsd - a.amountUsd).slice(0, 3),
    newWhales: [...watch?.newWhales ?? []],
    destinations,
  };
}

/** 宿主先封存上一班，再把同一时刻交给 reducer 清零。 */
export function createLighthousePeriod({ now, readState = () => undefined } = {}) {
  return createPeriod({ lengthMs: WATCH_MS, now, snapshot({ start }) {
    const watch = readState()?.watch;
    if (watch?.start === start && watch.actions.length) return watch;
  } });
}

/** 守夜日志的数据供共用报告卡绘制。 */
export function buildWatchReport(snapshot, { net, url, lang = 'zh' } = {}) {
  const { start, end, empty, data: watch } = snapshot;
  const data = summarizeWatch(watch);
  let firstBlock, lastBlock;
  for (const { block } of data.timeline) {
    if (!Number.isSafeInteger(block)) continue;
    firstBlock = Math.min(firstBlock ?? block, block);
    lastBlock = Math.max(lastBlock ?? block, block);
  }
  const zh = lang === 'zh';
  return {
    title: zh ? '守夜日志' : 'Lighthouse watch log',
    period: { start, end, empty }, net, data, eventCount: data.timeline.length, firstBlock, lastBlock,
    footer: { url: url ?? globalThis.location?.href, disclaimer: zh ? '非官方实验项目' : 'Unofficial experimental project' },
  };
}
