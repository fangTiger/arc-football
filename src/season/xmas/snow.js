const minute = 60_000;

// 从最近一小时的实际天气段重新积分，拖回历史时不继承实时积雪。
export function snowDepth(timeline, at) {
  const start = at - 60 * minute;
  let depth = 0;
  for (let i = 0; i < timeline.length; i++) {
    const { state, since } = timeline[i];
    const elapsed = Math.max(0, Math.min(at, timeline[i + 1]?.since ?? at) - Math.max(since, start));
    const rate = state === 'rain' || state === 'storm' ? .04 : state === 'fog' ? 0 : -.015;
    depth = Math.max(0, Math.min(1, depth + rate * elapsed / minute));
  }
  return depth;
}

export function createSnowCover() {
  const live = [];
  let seeded = [];
  return {
    seed(timeline) {
      const first = live[0]?.since ?? Infinity;
      seeded = timeline.filter(row => row.since < first);
    },
    at(state, wall, replayAt, past, forced) {
      if (live.at(-1) !== state && Number.isFinite(state.since)) {
        live.push(state);
        while (live.length > 1 && live[1].since <= wall - 60 * minute) live.shift();
      }
      if (replayAt != null && !forced) return snowDepth(past ?? [], replayAt);
      if (forced) return snowDepth([{ state: forced, since: wall - 15 * minute }], wall);
      return snowDepth([...seeded, ...live], wall);
    },
  };
}
