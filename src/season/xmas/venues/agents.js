import * as THREE from 'three';
import { sceneDressing, lines } from './stage.js';
import { prop } from './scenery.js';
import { lang } from '../../../i18n.js';

const limit = 36;

export const mount = sceneDressing('agents', {
  at: [1.1, 7.4, -.7], scale: 1.4, width: 5.0, arrangement: 'wreath',
  models: [['star']], effect: row => row.kind === 'agentFeedback' ? { shape: 'star' } : undefined,
  sign: ['登记纸环链', 'Registry Paper Chain'], actionAt: [0, .35, .58],
  setup({ root }) {
    const ring = prop('paperRing', { color: '#ffffff' });
    const geometry = ring.children[0].geometry, material = ring.children[0].material;
    const chain = new THREE.InstancedMesh(geometry, material, limit);
    chain.position.set(0, 2.11, .10);
    chain.frustumCulled = false;
    chain.setColorAt(0, new THREE.Color('#ffffff'));
    chain.count = 0;
    const pose = new THREE.Object3D(), tint = new THREE.Color();
    const rings = new Map();
    let dirty = false, day;
    root.add(chain);
    const palette = ['#a54854', '#b19762', '#578274'];
    function resetDay() {
      const start = new Date().setHours(0, 0, 0, 0);
      if (start === day) return;
      day = start;
      rings.clear();
      dirty = true;
    }
    function add(rows) {
      for (const row of rows) {
        if (row.kind !== 'agentRegistration' || row.at < day || !row.ref) continue;
        const key = row.ref.tx + ':' + row.ref.logIndex;
        if (rings.get(key) === Boolean(row.batch)) continue;
        rings.set(key, Boolean(row.batch));
        dirty = true;
      }
    }
    return {
      data(actions, { state }) {
        resetDay();
        add(state?.registrations ?? []);
        add(actions);
      },
      update() {
        resetDay();
        if (!dirty) return;
        dirty = false;
        const visible = [...rings.values()].slice(-limit);
        visible.forEach((batch, i) => {
          const x = (i % 12 - 5.5) * .38;
          const layer = Math.floor(i / 12);
          pose.position.set(x, -.35 * Math.sin(i % 12 * Math.PI / 11) + layer * .23, -layer * .24);
          pose.rotation.set(0, i % 2 ? .9 : -.16, Math.sin(x) * .14);
          pose.updateMatrix();
          chain.setMatrixAt(i, pose.matrix);
          chain.setColorAt(i, tint.set(batch ? '#a5a4ab' : palette[(i + layer) % palette.length]));
        });
        chain.count = visible.length;
        chain.instanceMatrix.needsUpdate = true;
        if (chain.instanceColor) chain.instanceColor.needsUpdate = true;
      },
      stats: () => ({ registrations: rings.size, paperRings: chain.count }),
      dispose: () => chain.dispose(),
    };
  },
  lines: ({ state }) => state?.registrations?.length ? [
    lines(lang() === 'zh' ? `本时段登记 ${state.registrations.length} 笔` : `${state.registrations.length} registrations this period`),
  ] : [],
});
