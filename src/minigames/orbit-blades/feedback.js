export function rivalLabelColor(knives, playerKnives) {
  if (knives > playerKnives) return '#ffa3b8';
  if (knives < playerKnives) return '#8df2b0';
  return '#e4edf8';
}

export function createHitStop() {
  let until = -Infinity;
  return {
    trigger(now) {
      if (now >= until) until = now + 40;
    },
    frozen(now) { return now < until; },
    reset() { until = -Infinity; },
  };
}

export function createAnnouncements() {
  const pending = [];
  let current, until;
  return {
    push(message) { pending.push(message); },
    advance(now) {
      if (current && now < until) return current;
      current = pending.shift();
      if (current) until = now + current.duration;
      return current;
    },
    reset() {
      pending.length = 0;
      current = undefined;
    },
  };
}

export function edgeRivalColor(knives, playerKnives, distance, closing, x, y) {
  if (knives === playerKnives || distance > 32 || closing >= 0 || Math.max(Math.abs(x), Math.abs(y)) <= 1) return;
  return rivalLabelColor(knives, playerKnives);
}
