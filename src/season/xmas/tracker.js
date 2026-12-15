import { lang } from '../../i18n.js';
import { fmtRaw6 } from '../../ui/format.js';
import { name } from '../../world/readouts.js';

export const dayCopy = (zh, en) => lang() === 'zh' ? zh : en;

export function dayNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function createSleighTracker(hud) {
  const entry = dayNode('button', 'xmas-tracker-entry');
  entry.type = 'button';
  document.querySelector('.city-brand-actions')?.append(entry);
  const panel = dayNode('details', 'xmas-tracker city-glass');
  panel.open = true;
  const title = dayNode('summary'), amount = dayNode('p', 'xmas-tracker-total');
  const next = dayNode('p'), scope = dayNode('small');
  panel.append(title, amount, next, scope);
  hud.attachSeasonOverlay(panel);
  entry.onclick = () => {
    if (panel.hidden) return;
    panel.open = !panel.open;
    if (panel.open) title.focus();
  };
  panel.ontoggle = () => entry.setAttribute('aria-expanded', String(panel.open));
  panel.id = 'xmas-sleigh-tracker';
  entry.setAttribute('aria-controls', panel.id);

  return {
    update(moment, data, place) {
      panel.hidden = !moment.tracking;
      entry.hidden = !moment.eve;
      if (!moment.eve) return;
      title.textContent = entry.textContent = dayCopy('雪橇追踪', 'Sleigh tracker');
      entry.title = moment.tracking ? title.textContent
        : dayCopy('雪橇追踪在当地 18:00 开始', 'Sleigh tracking starts at 6 pm your time');
      if (moment.tracking) {
        const usdc = fmtRaw6(data.total).replace(/\.?0+$/, '');
        amount.textContent = dayCopy(
          `${data.count.toLocaleString('zh')} 笔 USDC 转账 · ${usdc} USDC`,
          `${data.count.toLocaleString('en')} USDC transfer${data.count === 1 ? '' : 's'} · ${usdc} USDC`);
        next.textContent = dayCopy('下一站 · ', 'Next stop · ') + (place ? name(place) : '—');
        scope.textContent = dayCopy('近 1 小时大额转账快照 + 本页自 18:00 观测 · 中档及以上交易可触发雪橇',
          'Past-hour large-transfer snapshot + page observations since 6 pm. Medium and major events can launch sleighs.');
      } else {
        entry.textContent = entry.title;
      }
    },
    dispose() { entry.remove(); panel.remove(); },
  };
}
