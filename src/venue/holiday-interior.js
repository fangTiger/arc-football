import { getSeasonState } from '../season/state.js';
import { bus } from '../bus.js';
import { startSeasonDressing } from './season-dressing.js';

// 各分块只从进场钩子调用，场所和城市的预取清单不会遍历这些动态依赖。
const modules = {
  mint: () => import('../season/xmas/venues/mint.js'),
  bridge: () => import('../season/xmas/venues/bridge.js'),
  dock: () => import('../season/xmas/venues/dock.js'),
  exchange: () => import('../season/xmas/venues/exchange.js'),
  fx: () => import('../season/xmas/venues/fx.js'),
  vault: () => import('../season/xmas/venues/vault.js'),
  lighthouse: () => import('../season/xmas/venues/lighthouse.js'),
  vending: () => import('../season/xmas/venues/vending.js'),
  launchpad: () => import('../season/xmas/venues/launchpad.js'),
  keys: () => import('../season/xmas/venues/keys.js'),
  gold: () => import('../season/xmas/venues/gold.js'),
  apartments: () => import('../season/xmas/venues/apartments.js'),
  workshop: () => import('../season/xmas/venues/workshop.js'),
  lending: () => import('../season/xmas/venues/lending.js'),
  agents: () => import('../season/xmas/venues/agents.js'),
  gallery: () => import('../season/xmas/venues/gallery.js'),
  post: () => import('../season/xmas/venues/post.js'),
  council: () => import('../season/xmas/venues/council.js'),
  cinema: () => import('../season/xmas/venues/cinema.js'),
  arcade: () => import('../season/xmas/venues/arcade.js'),
  newsstand: () => import('../season/xmas/venues/newsstand.js'),
};

function idle(run) {
  if (globalThis.requestIdleCallback) {
    const task = requestIdleCallback(run, { timeout: 1300 });
    return () => cancelIdleCallback(task);
  }
  const timer = setTimeout(run, 64);
  return () => clearTimeout(timer);
}

export function startHolidayInterior(id, context) {
  const load = modules[id], { signal, interior, read } = context;
  if (!load || (!context.engine.webgl && !['cinema', 'newsstand'].includes(id))) return;
  let dressing, waiting = [], active = false, lastDate, nextCheck = 0;
  const dispatch = (actions, data) => {
    if (dressing) dressing.data?.(actions, data);
    else if (active && actions.length) waiting = [...waiting, ...actions.slice(-48)].slice(-48);
  };
  startSeasonDressing({ signal, interior,
    load: () => {
      active = true;
      return load().then(({ mount }) => ({ state }) => {
        let latest = state;
        const off = bus.on('season:state', state => {
          latest = state;
          dressing?.state?.(state);
        });
        let cancel = idle(prepare);
        function prepare() {
          if (context.engine.transitioning) {
            cancel = idle(prepare);
            return;
          }
          try {
            dressing = mount({ ...context, state: latest, visitSignal: signal });
            dressing?.data?.(waiting, read());
          } catch (error) { console.warn('室内节日陈设挂载失败：', error); }
          finally { waiting = []; }
        }
        return () => {
          cancel();
          off();
          dressing?.dispose?.();
          dressing = undefined;
          active = false;
          waiting = [];
        };
      });
    },
  });
  const off = bus.on('season:state', ({ enabled }) => { if (!enabled) { active = false; waiting = []; } });
  signal.addEventListener('abort', off, { once: true });
  return {
    data: dispatch,
    update(now) {
      if (!dressing) return;
      if (now >= nextCheck) {
        nextCheck = now + 1000;
        const current = getSeasonState(), day = current.date.toDateString();
        if (day !== lastDate) { lastDate = day; dressing.state?.(current); }
      }
      dressing.update?.(now);
    },
  };
}
