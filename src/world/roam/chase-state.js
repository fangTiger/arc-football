export const CHASE_RADIUS = 22;
export const CHASE_HEIGHT = 1000;

export function chaseDuration(distance) {
  return Math.min(45_000, Math.max(20_000, (distance / 55 + 10) * 1000));
}

export function chaseDistance(pose, stop) {
  return Math.hypot(pose.point[0] - stop.point[0], pose.point[1] - stop.point[1], pose.y - stop.y);
}

export function createChase(now, session = {}) {
  let target = null, lastStarted = now, destination = null;
  session.enabled ??= true;
  session.count ??= 0;
  session.cooldownUntil ??= -Infinity;

  function finish(kind, now) {
    if (!target) return null;
    const result = { kind, target, at: now, elapsed: now - target.at, count: session.count };
    if (kind === 'hit') result.count = ++session.count;
    target = null;
    session.cooldownUntil = now + 8000;
    return result;
  }

  function accepts({ tier }, now) {
    if (!session.enabled || destination || now < session.cooldownUntil) return false;
    if (target) return now < target.until && target.entry.tier === 'medium' && tier === 'major';
    return tier === 'major' || (tier === 'medium' && now - lastStarted >= 60_000);
  }

  return {
    get enabled() { return session.enabled; },
    get count() { return session.count; },
    get target() { return target; },
    accepts,
    offer(entry, stop, now, pose) {
      if (!stop || !accepts(entry, now)) return null;
      const until = now + chaseDuration(chaseDistance(pose, stop));
      lastStarted = now;
      target = { entry, stop, at: now, until, top: stop.y + CHASE_HEIGHT };
      return target;
    },
    update(now, pose, flying = false) {
      if (!target || destination) return null;
      if (now >= target.until) return finish('expired', now);
      const { point } = target.stop;
      if ((!flying || pose.y < target.top) &&
        (pose.point[0] - point[0]) ** 2 + (pose.point[1] - point[1]) ** 2 <= CHASE_RADIUS ** 2) {
        return finish('hit', now);
      }
      return null;
    },
    beginWarp(place, now) {
      destination = place;
      if (!target) return null;
      if (now >= target.until) return finish('expired', now);
      return target.entry.place !== place ? finish('cancelled', now) : null;
    },
    arriveWarp(now) {
      const hit = destination && target?.entry.place === destination;
      destination = null;
      return hit ? finish('hit', now) : null;
    },
    toggle(now) {
      session.enabled = !session.enabled;
      return !session.enabled ? finish('cancelled', now) : null;
    },
    cancel(now) { return finish('cancelled', now); },
  };
}
