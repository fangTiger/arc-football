import { createSynth } from '../shared/synth.js';
import { STEP } from './rules.js';

// 收班铃的双泛音、车架撞击的低音和复仇上行短句共用全局静音与并发上限。
const raceCues = {
  bell: { interval: .3, notes: [['sine', 880, 879, .36, .28], ['sine', 1320, 1318, .27, .15, .015]] },
  bump: { interval: .10, notes: [['noise', 0, 0, .09, .33], ['triangle', 175, 48, .15, .32]] },
  revenge: { interval: .2, notes: [['square', 330, 440, .09, .11], ['triangle', 660, 880, .22, .28, .09]] },
};

export function createSorterAudio(ctx, signal) {
  const synth = createSynth(ctx, signal, raceCues);
  let flutter = 0, nextFlutter = 0;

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
      case 'bell':
        synth.play('bell', { pitch: 1.2 });
        break;
      case 'bump':
        synth.play('bump', { volume: e.attacker && e.victim ? .36 : .85 });
        break;
      case 'revenge':
        if (e.id === 0) synth.play('revenge');
        break;
      case 'eliminate':
        synth.play('bell');
        break;
      case 'shift':
        synth.play('power', { pitch: .9 });
        break;
      case 'over':
        synth.play(e.result === 'champion' ? 'newbest' : 'gameover');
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
  }

  function reset() { flutter = nextFlutter = 0; }

  return { wake: synth.wake, event, update, reset };
}
