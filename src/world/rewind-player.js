export const bucketMs = 15_000;
const speeds = [10, 30, 60];

export function timelineBuckets(record, { from, to }) {
  const first = Math.floor(from / 1000) * 1000;
  const buckets = new Array(Math.ceil((to - first + 1) / bucketMs)).fill(0);
  for (let at = first; at <= to; at += 1000) {
    const index = Math.floor((at - first) / bucketMs);
    for (const count of Object.values(record.counts(Math.max(at, from)))) buckets[index] += count;
  }
  return buckets;
}

export function findMajor(rows, at, direction) {
  const matches = row => row.entry.tier === 'major' && (row.at - at) * direction > 0;
  return direction > 0 ? rows.find(matches) : rows.findLast(matches);
}

function timelineEntries(entries) {
  const identified = new Map(), rows = [];
  for (const row of entries) {
    const { entry, at } = row;
    if (!entry.tier) continue;
    if (!entry.ref) { rows.push(row); continue; }
    const key = entry.place + ':' + entry.ref;
    const previous = identified.get(key);
    const bestTier = previous?.entry.tier === 'major' ? previous.entry : entry;
    const playedAt = previous?.entry.precise && !entry.precise ? previous.at : at;
    identified.set(key, { at: playedAt, entry: { ...bestTier, precise: entry.precise || previous?.entry.precise } });
  }
  return [...rows, ...identified.values()].sort((a, b) => a.at - b.at);
}

export function createRewindPlayer(record, { frame, show, reset, restore } = {}) {
  const range = record.bounds(), rows = timelineEntries(record.entries(range));
  let at = range.from, index = 0, previousSecond, closed = false, playing = false, speed = 30;
  function paint(force = false) {
    const second = Math.floor(at / 1000);
    if (force || second !== previousSecond) frame?.(at, record.counts(at));
    previousSecond = second;
  }
  function seek(time, row) {
    at = Math.max(record.bounds().from, Math.min(range.to, time));
    index = rows.findIndex(next => next.at > at);
    if (index < 0) index = rows.length;
    playing = false;
    reset?.();
    paint(true);
    if (row && row.at === at) show?.(row, true);
  }
  paint(true);
  return {
    range, rows, seek,
    get at() { return at; },
    get speed() { return speed; },
    get playing() { return playing; },
    setSpeed(value) { if (speeds.includes(value)) speed = value; },
    toggle() {
      if (at >= range.to) seek(range.from);
      playing = !playing;
    },
    jump(direction) {
      const row = findMajor(rows, at, direction);
      if (row) seek(row.at, row);
    },
    update(dt) {
      if (closed || !playing) return;
      const lower = record.bounds().from;
      if (lower >= range.to) { playing = false; return; }
      at = Math.min(range.to, Math.max(at, lower) + dt * speed);
      while (index < rows.length && rows[index].at <= at) {
        const row = rows[index++];
        if (row.at >= lower) show?.(row);
      }
      if (at === range.to) playing = false;
      paint();
    },
    close() {
      if (closed) return;
      closed = true;
      playing = false;
      restore?.();
    },
  };
}
