import { createSynth } from '../shared/synth.js';
import { STEP } from './rules.js';

// 所有短音都走共享压缩器、全局静音和音源并发上限。
const raceCues = {
  engine: { interval: .11, overlap: 2, notes: [['triangle', 82, 116, .19, .17], ['sawtooth', 41, 58, .16, .06]] },
  ignition: { interval: .15, notes: [['triangle', 70, 174, .22, .26]] },
  burn: { interval: .09, notes: [['noise', 0, 0, .045, .18], ['triangle', 300, 104, .08, .18]] },
  spark: { interval: .12, notes: [['sine', 760, 775, .16, .25], ['sine', 1510, 1540, .12, .09]] },
  knock: { interval: .10, notes: [['noise', 0, 0, .11, .34], ['triangle', 159, 44, .24, .36], ['square', 528, 780, .13, .12, .06]] },
  paper: { interval: .045, overlap: 2, notes: [['noise', 0, 0, .035, .16], ['sine', 380, 490, .06, .15]] },
};

export function createSorterAudio(ctx, signal) {
  const synth = createSynth(ctx, signal, raceCues);
  let time = 0, lastPickup = -Infinity, sequence = 0, nextEngine = 0;

  function event(e) {
    if (e.type === 'crash') {
      if (e.by === 0) synth.play('knock');
      if (e.victim === 0) synth.play('boom', { pitch: .8 });
      return;
    }
    if (e.id === 0) {
      switch (e.type) {
        case 'pickup':
          sequence = time - lastPickup <= .7 ? sequence + 1 : 0;
          lastPickup = time;
          synth.play('coin', { pitch: .72 * 2 ** (Math.min(sequence, 14) / 12), volume: .75 });
          break;
        case 'boostStart': synth.play('ignition'); break;
        case 'burn': synth.play('burn'); break;
        case 'driftTier': synth.play('spark', { pitch: 2 ** ((e.tier - 1) / 3) }); break;
        case 'driftRelease': synth.play('dash', { pitch: 1 + e.tier / 3 }); break;
        case 'vacuum': synth.play('paper', { pitch: .85 + .2 * e.multiplier }); break;
        case 'deliver': synth.play('power', { pitch: 1.1, volume: .65 }); break;
      }
    }
    if (e.type === 'bump' && (!e.id || !e.other)) synth.play('hit', { pitch: .7 });
    if (e.type === 'gold') synth.play('newbest', { pitch: 1.36, volume: .8 });
    if (e.type === 'rush' || e.type === 'audit') synth.play('spark', { pitch: .75 });
    if (e.type === 'over') synth.play('gameover');
  }

  function update(state) {
    time = state.tick * STEP;
    if (state.player.boosting && time >= nextEngine) {
      synth.play('engine', { pitch: .65 + .065 * state.player.speed });
      nextEngine = time + .13;
    }
  }

  function reset() {
    time = nextEngine = sequence = 0;
    lastPickup = -Infinity;
  }

  return { wake: synth.wake, event, update, reset };
}
