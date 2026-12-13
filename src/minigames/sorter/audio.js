import { createSynth } from '../shared/synth.js';
import { STEP } from './rules.js';

export function createSorterAudio(ctx, signal) {
  const synth = createSynth(ctx, signal);
  let flutter = 0, nextFlutter = 0, nextBeat = 0;

  function event(e) {
    switch (e.type) {
      case 'pickup':
        if (e.id === 0) synth.play('coin', { pitch: .60 + Math.min(e.length, 42) * .035, volume: .74 });
        break;
      case 'deliver':
        if (e.id === 0) {
          // 按封数延长翻纸声，使用游戏时钟，暂停期间没有定时器遗留。
          flutter = Math.min(14, 1 + e.count);
          nextFlutter = 0;
        }
        break;
      case 'scatter':
        if (e.id === 0 || e.attacker === 0) synth.play('dash', { pitch: 1.8 });
        break;
      case 'gold':
        synth.play('newbest', { pitch: 1.36, volume: .8 });
        break;
      case 'shift':
        synth.play('power', { pitch: .9 });
        break;
      case 'over':
        synth.play('gameover');
        break;
    }
  }

  function update(state) {
    const now = state.tick * STEP;
    if (flutter > 0 && now >= nextFlutter) {
      synth.play('clash', { pitch: 1.08 + (flutter % 3) * .13, volume: .54 });
      flutter--;
      nextFlutter = now + .085;
    }
    if (state.lastBus && now >= nextBeat) {
      synth.play('hit', { pitch: .46, volume: .68 });
      nextBeat = now + .21 + .026 * state.clock;
    } else if (!state.lastBus) nextBeat = 0;
  }

  function reset() { flutter = nextFlutter = nextBeat = 0; }

  return { wake: synth.wake, event, update, reset };
}
