import { bus } from '../../bus.js';
import { createAdvent } from './advent.js';
import { createClockBroadcast } from './clock-broadcast.js';
import { createClockData } from './clock-data.js';
import { createMidnightShow } from './midnight-show.js';
import { createClockStorage } from './clock-storage.js';
import { createTreeGift } from './tree-gift.js';
import './clock.css';

export function mountXmasClock(options) {
  const controller = new AbortController();
  const { signal } = controller;
  const clockOptions = { ...options, signal, storage: createClockStorage(options.storage) };
  const data = createClockData(clockOptions);
  const advent = createAdvent({ ...clockOptions, metric: data.metric });
  const broadcast = createClockBroadcast(options.hud.broadcast);
  const gift = createTreeGift(options.net);
  const midnight = createMidnightShow({ ...clockOptions, advent, data });
  const off = bus.on('lang', () => { advent.localize(); broadcast.localize(); });
  function update(now, wall) {
    const date = midnight.update(now, wall);
    advent.update(now, date, options.feed()?.blockTime, options.camera);
    broadcast.update(now, date);
  }
  update(performance.now(), Date.now());
  return {
    get active() { return midnight.active; },
    update,
    dispose() {
      controller.abort();
      off();
      gift();
      midnight.dispose();
      broadcast.dispose();
      advent.dispose();
      data.dispose();
    },
  };
}
