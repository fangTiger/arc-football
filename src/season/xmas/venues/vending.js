import { sceneDressing } from './stage.js';

export const mount = sceneDressing('vending', {
  at: [-4.55, 1.55, -1.5], scale: 1.35, arrangement: 'window', width: 4.2, travel: 1,
  models: [['cocoa'], ['steam']], sign: ['长袜小礼物', 'Stocking Stuffers'], actionAt: [.23, .69, .72],
});
