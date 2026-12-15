// 只复用已进入发射台时取得的发射记录，跨年演出不启动独立回填。
const cached = new Map();

export function rememberLaunchpadDay(network, day, at, count, complete) {
  const key = network + ':' + day;
  const previous = cached.get(key);
  if (!previous || (complete || !previous.complete) && at >= previous.at) {
    cached.set(key, { at, count, complete });
  }
  if (cached.size > 6) cached.delete(cached.keys().next().value);
}

export function launchpadDay(network, day) {
  return cached.get(network + ':' + day);
}
