import * as THREE from 'three';
import { prop } from './scenery.js';
import { sceneDressing, lines } from './stage.js';
import { lang } from '../../../i18n.js';

export const mount = sceneDressing('keys', {
  at: [-3.07, 1.4, -1.37], width: 3.65, arrangement: 'wreath', scale: 1.25,
  models: [['key'], ['key', { key: 'master', color: '#d06660' }], ['star']],
  setup({ root }) {
    const template = prop('key');
    const { geometry, material } = template.children[0];
    const mesh = new THREE.InstancedMesh(geometry, material, 24);
    mesh.frustumCulled = false;
    const placement = new THREE.Object3D(), tint = new THREE.Color(1, 1, 1);
    mesh.setColorAt(0, tint);
    mesh.count = 0;
    root.add(mesh);
    let previous;
    return {
      data(_, { state }) {
        if (!state?.wall || state.wall === previous) return;
        previous = state.wall;
        const retained = previous.slice(-24);
        retained.forEach(({ type }, i) => {
          const a = i * 2 * Math.PI / 24;
          placement.position.set(Math.sin(a) * .73, .95 + Math.cos(a) * .73, .03);
          placement.scale.setScalar(.42);
          placement.rotation.z = -a + .28;
          placement.updateMatrix();
          mesh.setMatrixAt(i, placement.matrix);
          mesh.setColorAt(i, tint.set(type === 'master' ? '#e17c69' : '#ffffff'));
        });
        mesh.count = retained.length;
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      },
      dispose: () => mesh.dispose(),
    };
  },
  variant: (_effect, row) => row.type === 'master' ? 'master' : '',
  sign: ['节日授权提醒', 'Holiday Approval Guide'], signHeight: 1.1,
  lines: (_, __, row) => row?.type === 'master' ? [lines(lang() === 'zh' ? '只授权所需额度' : 'Only approve what you need.')]
    : row?.type === 'recycle' ? [lines(lang() === 'zh' ? '授权额度已设为零' : 'Allowance set to zero.')] : [],
});
