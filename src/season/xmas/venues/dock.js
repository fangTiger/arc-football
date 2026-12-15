import { CONTAINER } from '../../../venue/dock/props.js';
import { prop } from './scenery.js';
import { sceneDressing } from './stage.js';

export const mount = sceneDressing('dock', {
  at: [-5.5, 2, -1], scale: 2.65, width: 5.3, arrangement: 'window', travel: 3.8,
  setup({ root, interior }) {
    const ribbons = interior.seasonCargo.map(() => prop('cargoRibbon', { variant: CONTAINER }));
    root.add(...ribbons);
    const scale = 1 / root.scale.x;
    return { animate() {
      interior.seasonCargo.forEach((cargo, i) => {
        const ribbon = ribbons[i];
        ribbon.visible = cargo.visible;
        ribbon.position.copy(cargo.position).sub(root.position).multiplyScalar(scale);
        ribbon.scale.copy(cargo.scale).multiplyScalar(scale);
      });
    } };
  },
});
