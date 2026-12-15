import { sceneDressing, lines } from './stage.js';
import { lang } from '../../../i18n.js';

export const mount = sceneDressing('lending', {
  at: [1.4, 5.55, -1.2], scale: 1.6, width: 4.1, arrangement: 'window',
  models: [['passbook'], ['ice']], display: [['passbook', -1.62, .99, .27, .7]], sign: ['圣诞储蓄会', 'Christmas Club'],
  signHeight: 1.1, actionAt: [0, .65, .66], travel: .68,
  lines: (_, _season, row) => row?.kind === 'lendingLiquidate' ? [
    lines(lang() === 'zh' ? '此仓位已清算' : 'This position was liquidated.', '#b6d2e2'),
  ] : [],
});
