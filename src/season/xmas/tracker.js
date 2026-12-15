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
  const title = dayNode('summary'), amount = dayNode('p', 'xmas-tracker-total');
  const next = dayNode('p'), scope = dayNode('small');
  panel.append(title, amount, next, scope);
  hud.attachSeasonOverlay(panel);
  entry.onclick = () => {
    panel.open = panel.hidden || !panel.open;
    panel.hidden = !panel.open;
    if (panel.open) title.focus();
  };
  panel.ontoggle = () => entry.setAttribute('aria-expanded', String(panel.open));
  panel.id = 'xmas-sleigh-tracker';
  entry.setAttribute('aria-controls', panel.id);

  let tracking;
  panel.hidden = true;
  return {
    update(moment, data, place) {
      if (tracking !== moment.tracking) {
        if (moment.tracking) { panel.hidden = false; panel.open = true; }
        tracking = moment.tracking;
      }
      title.textContent = entry.textContent = dayCopy('雪橇追踪', 'Sleigh tracker');
      entry.title = title.textContent;
      const usdc = fmtRaw6(data.total).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
      amount.textContent = dayCopy(
        `${data.count.toLocaleString('zh')} 笔 USDC 转账 · ${usdc} USDC`,
        `${data.count.toLocaleString('en')} USDC transfer${data.count === 1 ? '' : 's'} · ${usdc} USDC`);
      next.textContent = dayCopy('下一站 · ', 'Next stop · ') + (place ? name(place) : '—');
      scope.textContent = data.count
        ? dayCopy('平安夜 18:00 后的真实观测 · 中档及以上交易可触发雪橇',
          'Observed since 6 pm on Christmas Eve. Medium and major events can launch sleighs.')
        : dayCopy('暂无平安夜转账观测。可查看雪橇的下一站。',
          'No Christmas Eve transfers observed. Check the sleigh’s next stop.');
    },
    dispose() { entry.remove(); panel.remove(); },
  };
}
