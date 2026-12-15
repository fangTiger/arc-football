import { sceneDressing, lines } from './stage.js';
import { lang } from '../../../i18n.js';

export const mount = sceneDressing('fx', {
  at: [-2.65, 2.25, -2.3], scale: 1.04, width: 4.55, arrangement: 'window',
  models: ['write', 'stamp', 'settled'].map(key => ['card', { key, variant: key }]),
  variant: ({ variant }) => variant, actionAt: [0, .52, .66], travel: 1.85,
  sign: ['圣诞市集汇率', 'Christmas Market Rate'], signHeight: 1.16,
  lines: ({ state }, _, row) => {
    const rate = state?.latest?.rate;
    const zh = lang() === 'zh';
    return [
      ...(rate > 0 ? [lines(zh ? `热红酒 €4 ≈ ${(rate * 4).toFixed(2)} USDC（示例）` :
        `Mulled wine €4 ≈ ${(rate * 4).toFixed(2)} USDC (example)`)] : []),
      ...(row?.counter === 4 || row?.kind === 'settlement' ? [lines(zh ? '已结算' : 'Settled')] : []),
    ];
  },
});
