import { prop } from './scenery.js';
import { sceneDressing } from './stage.js';

export const mount = sceneDressing('apartments', {
  at: [4.4, 9.6, 9.4], scale: 2, width: 4.9, arrangement: 'window',
  models: [['candle'], ['candleOut'], ['steam'], ['card']],
  setup({ root, interior }) {
    const tree = prop('roofTree');
    root.add(tree);
    const van = interior.seasonVan;
    interior.setHolidayWindows(true);
    return {
      animate() {
        tree.visible = van.visible;
        tree.position.copy(van.position).sub(root.position).multiplyScalar(.5);
        tree.position.y += .54;
        tree.rotation.y = van.rotation.y + Math.PI / 2;
        tree.scale.setScalar(.7);
      },
      dispose() { interior.setHolidayWindows(false); },
    };
  }, actionAt: [0, .89, .51], travel: 2.4,
});
