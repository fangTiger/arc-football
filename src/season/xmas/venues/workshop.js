import { sceneDressing, numberedProps } from './stage.js';

export const mount = sceneDressing('workshop', {
  at: [1.5, .92, -1.8], scale: 1.18, width: 4.1, arrangement: 'trees',
  models: [...numberedProps('toy', 8), ...numberedProps('toy', 8, key => ({ color: '#a56156' })).map(([shape, options]) =>
    [shape, { ...options, key: 8 + options.key }]), ['tag']],
  variant: ({ shape, color, variant }) => shape === 'toy' ? variant + (color ? 8 : 0) : '',
  display: [['toy', -1.42, .15, .15, .78, { variant: 2 }], ['toy', 1.61, .16, .24, .86, { variant: 1 }]],
  sign: ['木玩具作坊', 'Wooden Toy Workshop'], actionAt: [0, .35, .64], travel: 2.2,
});
