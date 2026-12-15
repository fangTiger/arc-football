import { sceneDressing, lines } from './stage.js';
import { shortAddress } from '../../../venue/log-fields.js';

export const mount = context => sceneDressing('launchpad', {
  at: [-3.65, 6.5, -1.9], scale: 1.28, width: 4.7, arrangement: 'trees',
  models: [['cracker'], ['crown']], sign: ['英式圣诞拉炮', 'Christmas Crackers'], signHeight: 1.1, travel: .85,
  lines: (_snapshot, _, row) => row?.address ? [lines(context.interior.seasonName(row.address) ?? shortAddress(row.address))] : [],
})(context);
