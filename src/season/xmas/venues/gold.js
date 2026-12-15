import { sceneDressing } from './stage.js';

export const mount = sceneDressing('gold', {
  at: [-4.21, 4.4, -.8], scale: 1.14, width: 4.1, arrangement: 'window',
  models: [['bell'], ['gold']], duration: 580, actionAt: [0, 1.08, .62], travel: 2.9,
  display: Array.from({ length: 8 }, (_, i) => ['bell', (i - 3.5) * .42, .88, .12, .57 + i * .032]),
});
