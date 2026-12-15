import { bus } from '../bus.js';
import { getSeasonState } from '../season/state.js';

// 每次开启持有独立请求身份，关闭或离场时立即作废。
export function startSeasonDressing({ signal, load, interior, active = getSeasonState }) {
  let request, dispose;
  function clear() {
    request = undefined;
    const remove = dispose;
    dispose = undefined;
    remove?.();
  }
  function sync(state) {
    if (!state.enabled) return clear();
    if (signal.aborted || request || dispose) return;
    const current = request = {};
    const apply = mount => {
      if (request !== current || signal.aborted) return;
      request = undefined;
      dispose = mount({ interior, state });
    };
    const failed = error => {
      if (request === current) request = undefined;
      if (!signal.aborted) console.warn('场所节日陈设加载失败：', error);
    };
    try {
      const loaded = load();
      if (typeof loaded === 'function') apply(loaded);
      else void loaded.then(apply).catch(failed);
    } catch (error) { failed(error); }
  }
  if (signal.aborted) return;
  const off = bus.on('season:state', sync);
  const timer = setInterval(() => sync(active()), 1000);
  signal.addEventListener('abort', () => { clearInterval(timer); off(); clear(); }, { once: true });
  sync(active());
}
