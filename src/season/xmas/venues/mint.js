import { sceneDressing } from './stage.js';

export const mount = sceneDressing('mint', {
  at: [1.95, .25, 5.35], scale: 1.65, width: 4.4, arrangement: 'mantel',
  models: [['coin'], ['log'], ['flame']], display: [['fireplace', 0, -.04, .5, 1.05], ['stocking', -.7, .65, .86, .56], ['stocking', .71, .65, .86, .56, { color: '#426358' }]],
  setup({ root }) {
    const dispose = () => root.traverse(part => { if (part.isInstancedMesh) part.dispose(); });
    return { dispose };
  },
  sign: ['圣诞原木与金箔金币', 'Yule Logs & Foil Coins'], actionAt: [0, .32, .76], travel: .72,
});
