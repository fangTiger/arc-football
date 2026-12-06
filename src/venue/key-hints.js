import { bus } from '../bus.js';

const recent = new Map();
bus.on('keys.hint', hint => recent.set(hint.place, { ...hint, at: Date.now() }));

// 城市和室内都可能在提示发出之后才挂载。
export function activeKeyHint(place, now = Date.now()) {
  const hint = recent.get(place);
  return hint && now - hint.at < 10_000 ? hint : null;
}
