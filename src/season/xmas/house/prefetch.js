let queued = false;
export function preloadHouse() {
  if (queued) return;
  queued = true;
  const load = () => {
    if (document.documentElement.dataset.season !== 'xmas') { queued = false; return; }
    void import('./index.js').catch(() => { queued = false; });
  };
  if (globalThis.requestIdleCallback) requestIdleCallback(load, { timeout: 800 });
  else setTimeout(load, 90);
}
