import { sceneDressing, lines } from './stage.js';

export const mount = sceneDressing('vault', {
  at: [-3.8, 1.6, 1.4], width: 4.6, scale: 1.45, models: [['sack'], ['sleigh']],
  arrangement: 'trees', travel: 3.1, sign: ['节日运送', 'Holiday Dispatch'],
  lines: (_, _season, row) => row?.batchHash && row.type === 'batch' ? [lines(row.batchHash.slice(0, 8))] : [],
});
