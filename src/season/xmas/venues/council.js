import { sceneDressing, signBoard } from './stage.js';
import { prop } from './scenery.js';
import { shortAddress } from '../../../venue/log-fields.js';

export const mount = sceneDressing('council', {
  at: [-1.5, 1.1, -3.75], scale: 1.82, width: 6.1, arrangement: 'window',
  sign: ['出块者颂歌队', 'Proposer Carolers'], signAt: [0, 2.51, -.05], travel: .3,
  effect: row => row.proposer && { shape: 'lantern' },
  setup({ root, interior, bus, emit }) {
    const singers = Array.from({ length: 12 }, (_, i) => {
      const x = (i % 6 - 2.5) * .91, row = Math.floor(i / 6);
      const figure = prop('caroler', { variant: i % 3 });
      figure.position.set(x, -.35 + row * .33, .33 + row * .63);
      figure.rotation.y = -x * .08;
      const lamp = prop('lantern');
      lamp.position.set(x + .19, .02 + row * .33, .62 + row * .63);
      lamp.scale.setScalar(.49);
      const label = signBoard(.73, .21);
      label.mesh.position.set(x, -.33 + row * .33, .65 + row * .63);
      root.add(figure, lamp, label.mesh);
      return { x, label, lamp, figure };
    });
    let count = 0, active, step = 0;
    const off = bus.on('season:council-block', block => { step++; emit(block); });
    return {
      update() {
        const state = interior.seasonCouncil();
        const rows = state.summary().rows.sort((a, b) => b.count - a.count).slice(0, 12);
        const current = state.recent[0];
        count = rows.length;
        active = current?.proposer;
        singers.forEach(({ label, lamp, figure }, i) => {
          const row = rows[i];
          label.mesh.visible = lamp.visible = figure.visible = !!row;
          if (!row) return;
          label.paint([{ text: shortAddress(row.proposer) }]);
          lamp.children[1].material.color.setScalar(row.proposer === active ? 1 : .38);
        });
      },
      stats: () => ({ carolers: count, proposer: active, choirBlocks: step }),
      dispose: off,
    };
  },
});
