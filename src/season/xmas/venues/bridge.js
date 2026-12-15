import { sceneDressing } from './stage.js';

export const mount = sceneDressing('bridge', {
  at: [-7, 2.5, 2.4], scale: 1.9, width: 4.4, arrangement: 'wreath', travel: 3.8,
  models: [['treeCar'], ['luggageCar']], sign: ['回家过节', 'Home for the Holidays'], actionAt: [0, -.21, .78],
});
