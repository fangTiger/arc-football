export function rivalLabelColor(knives, playerKnives) {
  if (knives > playerKnives) return '#ffa3b8';
  if (knives < playerKnives) return '#8df2b0';
  return '#e4edf8';
}

export const bladeTier = knives => knives >= 20 ? 'magenta' : knives >= 10 ? 'gold' : 'cyan';
export const showRoundControls = game => game.phase === 'playing' && game.time < 5;

export function createSlowMotion() {
  const attack = .09, duration = .35, minimum = .45;
  let elapsed = duration, start = 1, scale = 1;
  const ease = t => (1 - Math.cos(Math.PI * t)) * .5;
  return {
    trigger() {
      start = scale;
      elapsed = 0;
    },
    advance(dt) {
      elapsed = Math.min(duration, elapsed + dt);
      scale = elapsed < attack ? start + (minimum - start) * ease(elapsed / attack)
        : minimum + (1 - minimum) * ease((elapsed - attack) / (duration - attack));
      return scale;
    },
    reset() {
      elapsed = duration;
      start = scale = 1;
    },
  };
}

export function createAnnouncements() {
  const pending = [];
  let current, until;
  return {
    startRound(message) {
      pending.length = 0;
      current = message;
      until = message.duration;
    },
    push(message) { pending.push(message); },
    advance(now) {
      if (current && now < until) return current;
      current = pending.shift();
      if (current) until = now + current.duration;
      return current;
    },
    elapsed(now) { return current ? now + current.duration - until : 0; },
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
