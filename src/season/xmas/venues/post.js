import { seasonalPostage } from './post-stamps.js';
import { sceneDressing } from './stage.js';

const stamps = { EUR: '#842b48', GBP: '#a94636', USD: '#416768', SGD: '#6a7747' };

export const mount = sceneDressing('post', {
  at: [-3.75, 2.55, -1.62], scale: 1.35, width: 4.9, arrangement: 'window',
  models: [['card'], ['wreath'], ...Object.entries(stamps).map(([key, color]) => ['card', { key, color, variant: key }])],
  setup({ interior }) {
    interior.setHolidayPostage(seasonalPostage);
    return { dispose() { interior.setHolidayPostage(undefined); } };
  },
  variant: ({ variant }) => variant ?? '', actionAt: [0, .38, .60], travel: 2.5,
});
