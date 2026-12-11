export const watchKey = net => 'arc-watch:v1:' + net;
export const watchDesktop = () => !globalThis.matchMedia?.('(pointer: coarse), (max-width: 767px)').matches;

export function hasWatchData(net) {
  try { return JSON.parse(localStorage.getItem(watchKey(net)))?.addresses?.length > 0; }
  catch { return false; }
}
