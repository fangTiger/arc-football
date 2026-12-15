import { SCORES } from './scores.js';

// 柴可夫斯基《胡桃夹子》组曲 Op. 71a，保留糖梅仙子主题的半音下行与留白。
const sugarPlum = [
  [91, 1, 64], [88, 1], [91, 2], [90, 1, 66], [87, 1], [88, 2],
  [86, 1, 62], [86, 1], [86, 2], [85, 1, 61], [85, 1], [85, 2],
  [84, 1, 60], [84, 1], [84, 2], [83, 1, 59], [88, 1], [84, 1], [88, 1], [83, 4],
  [91, 1, 64], [88, 1], [91, 2], [90, 1, 66], [84, 1], [83, 2],
  [91, 1, 67], [91, 1], [91, 2], [90, 1, 66], [90, 1], [90, 2],
  [88, 1, 64], [88, 1], [88, 2], [87, 1, 59], [90, 1], [88, 1], [90, 1], [87, 2], [88, 6, 52],
  [null, 8],
];

const chords = [[43, 55, 62], [43, 55, 59], [48, 55, 60], [50, 54, 57],
  [45, 57, 60], [48, 55, 64], [50, 57, 60], [43, 55, 62]];
const brass = SCORES.leiseRieselt.bars.flatMap(({ notes }, bar) =>
  notes.map(([pitch, length]) => [pitch, length, ...chords[bar]]));

const proximity = (distance, near, far) => {
  const linear = Math.max(0, Math.min(1, (far - distance) / (far - near)));
  return linear * linear * (3 - 2 * linear);
};

export function createMarketCarols(play) {
  let market = 0, ice = 0, current, next = 0, index = 0;
  return {
    setDistances(marketDistance, rinkDistance) {
      market = proximity(marketDistance, 95, 410);
      ice = proximity(rinkDistance, 85, 340);
    },
    advance(now) {
      const gain = Math.max(market, ice);
      const track = gain > .006 ? market >= ice ? 'market' : 'rink' : undefined;
      if (track !== current || next < now - .3) {
        current = track;
        index = 0;
        next = now + .025;
      }
      if (!track) return 1;
      const isMarket = track === 'market';
      const notes = isMarket ? brass : sugarPlum;
      const tick = isMarket ? .175 : .188;
      while (next <= now + .09) {
        const [pitch, length, ...harmony] = notes[index++ % notes.length];
        if (pitch != null) {
          [pitch, ...harmony].forEach((note, voice) => play({
            instrument: isMarket ? 'brass' : 'celesta', pitch: note, at: next,
            duration: length * tick * (isMarket ? .9 : .76),
            volume: gain * (voice ? .024 : .072),
          }));
        }
        next += length * tick;
      }
      return 1 - .9 * gain;
    },
    iceGain: () => ice,
    track: () => current === 'market' ? SCORES.leiseRieselt.title : current === 'rink' ? 'Dance of the Sugar Plum Fairy' : null,
    reset() { market = ice = 0; current = undefined; },
  };
}
