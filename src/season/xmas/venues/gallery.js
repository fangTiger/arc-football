import * as THREE from 'three';
import { sceneDressing } from './stage.js';
import { prop } from './scenery.js';
import { galleryHeat } from './venue-readings.js';

const ids = 'stadium mint bridge dock exchange fx vault lighthouse vending bazaar launchpad keys gold apartments workshop lending agents gallery post council clock cinema arcade newsstand'.split(' ');

export const mount = sceneDressing('gallery', {
  at: [2.9, .75, -1.9], scale: 1.45, width: 5.55, arrangement: 'trees',
  models: [['gingerbread']], sign: ['姜饼不夜城', 'Gingerbread Night City'], actionAt: [0, 1.09, .7],
  setup({ root, net }) {
    const house = prop('gingerbread'), pose = new THREE.Object3D(), color = new THREE.Color();
    const models = house.children.map(({ geometry, material }) => new THREE.InstancedMesh(geometry, material, ids.length));
    ids.forEach((_, i) => {
      const scale = .45 + (i % 4) * .09;
      pose.position.set((i % 8 - 3.5) * .47, .58 + Math.floor(i / 8) * .11, -.65 + Math.floor(i / 8) * .52);
      pose.scale.set(scale, scale * (1 + i % 3 * .2), scale);
      pose.rotation.y = (i % 3 - 1) * .09;
      pose.updateMatrix();
      for (const model of models) model.setMatrixAt(i, pose.matrix);
      models[1].setColorAt(i, color.set('#624d3f'));
    });
    root.add(...models);
    const heat = new Map(galleryHeat(net.key));
    return {
      update() {
        ids.forEach((id, i) => {
          const value = heat.get(id);
          models[1].setColorAt(i, color.set('#ffc47d').multiplyScalar(value == null ? .20 : .25 + .65 * Math.min(1, value)));
        });
        models[1].instanceColor.needsUpdate = true;
      },
      stats: () => ({ gingerbreadBuildings: ids.length, knownHeat: heat.size }),
      dispose() { models.forEach(mesh => mesh.dispose()); },
    };
  },
});
