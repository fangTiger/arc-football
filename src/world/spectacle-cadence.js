import { createSpectacleSchedule, sampleSpecimen, spectacleAmount } from './spectacle-events.js';

export const SPECTACLE_WINDOW_MS = 20 * 60_000;
const maxSamples = 512, promotionMs = 60_000, reserveAfter = 14_000;
const balanceMs = 300_000, mediumTtl = 20_000, majorTtl = 35_000;
const allow = () => true;

export function createAdaptiveSpectacles() {
  const schedule = createSpectacleSchedule();
  const lanes = new Map(), waiting = new Map(), played = [];
  let began, lastMajor, lastMedium;

  function remember(key, amount, at, ref, now) {
    const rows = (lanes.get(key) ?? []).filter(row => now - row.at < SPECTACLE_WINDOW_MS);
    if (ref && rows.some(row => row.ref === ref)) return null;
    let below = 0, atMost = 0;
    for (const row of rows) {
      if (row.amount < amount) below++;
      if (row.amount <= amount) atMost++;
    }
    const count = rows.length;
    if (at < (rows.at(-1)?.at ?? -Infinity)) {
      // 后加载的快照按原时间插入，封顶时优先保留最新的已观测值。
      const index = rows.findIndex(row => row.at > at);
      rows.splice(index, 0, { at, amount, ref });
    } else rows.push({ at, amount, ref });
    if (rows.length > maxSamples) rows.shift();
    lanes.set(key, rows);
    return { count, rank: count ? atMost / count : 1, strict: count ? below / count : 0 };
  }

  function queue(candidate, now) {
    const { entry, preferred, amount } = candidate;
    const id = entry.place + ':' + entry.tier;
    const old = waiting.get(id);
    const ttl = entry.tier === 'major' ? majorTtl : mediumTtl;
    if (old && now - old.at < ttl) {
      if (old.forced && !candidate.forced) return;
      if (old.forced === candidate.forced &&
        (Number(old.preferred) > Number(preferred) || old.preferred === preferred && old.amount > amount)) return;
    }
    waiting.set(id, candidate);
  }

  return {
    update: schedule.update,
    nextPlace(now, canHighlight) {
      return this.take(now, canHighlight, { preview: true })?.entry.place;
    },
    observe(event, now, { warm = false, at = now, place, position } = {}) {
      const value = spectacleAmount(event, place);
      if (!value || !warm && (event.animate === false || event.backfilled) || now - at >= SPECTACLE_WINDOW_MS) return null;
      const { entry, amount, floor, majorFloor, absolute, key } = value;
      const ref = event.hash && event.hash + ':' + event.idx;
      const ranks = remember(key, amount, at, ref, now);
      if (!ranks || warm || amount < floor) return null;
      const forced = amount >= absolute;
      const major = forced || amount >= majorFloor && ranks.count >= 40 && ranks.strict >= .985;
      const preferred = major || ranks.count < 8 || ranks.rank >= .9;
      const result = { ...entry, tier: major ? 'major' : 'medium' };
      began ??= now;
      const promotion = entry.kind !== 'x402' || amount >= majorFloor;
      queue({ entry: result, key, at: now, amount, promotion, forced, preferred, position,
        hash: event.hash, idx: event.idx, block: event.block, blockTime: event.blockTime, eventAt: event.blockTime ?? event.seenAt }, now);
      return preferred ? result : null;
    },
    sample(place, sample, now, { warm = false } = {}) {
      const entry = sampleSpecimen(place, sample);
      if (!entry) return null;
      const key = 'sample:' + place, amount = entry.sample.count;
      const ranks = remember(key, amount, now, undefined, now);
      if (warm || !amount) return null;
      const preferred = ranks.count < 5 || ranks.rank >= .9;
      began ??= now;
      queue({ entry, key, at: now, amount, preferred, eventAt: sample.at, sampleRef: 'sample:' + sample.at }, now);
      return preferred ? entry : null;
    },
    take(now, canHighlight = allow, { roam = false, scheduled = false, preview = false } = {}) {
      const free = roam && !scheduled;
      if (!waiting.size) return null;
      const majorReady = free || schedule.ready('major', now), mediumReady = free || schedule.ready('medium', now);
      if (!majorReady && !mediumReady) return null;
      while (played.length && now - played[0].at >= balanceMs) played.shift();
      const counts = {};
      for (const { place } of played) counts[place] = (counts[place] ?? 0) + 1;
      const drought = now - (lastMajor ?? began) >= promotionMs;
      const reserve = now - (lastMedium ?? began) >= reserveAfter;
      const ready = [];
      for (const [id, candidate] of waiting) {
        const { entry, at, amount, promotion, preferred, key, forced, hash } = candidate;
        if (now - at >= (entry.tier === 'major' ? majorTtl : mediumTtl)
          || hash && played.some(show => show.hash === hash)) {
          waiting.delete(id);
          continue;
        }
        const count = counts[entry.place] ?? 0;
        if (!roam && !forced && count && (count + 1) * 5 > (played.length + 1) * 2) continue;
        let chosen = entry;
        if (entry.tier === 'medium') {
          const peak = drought && majorReady && promotion && (preferred || reserve) &&
            !lanes.get(key).some(row => now - row.at < mediumTtl && row.amount > amount);
          if (peak && (free || schedule.ready('major', now, entry.place))) chosen = { ...entry, tier: 'major' };
          else if (!mediumReady || !preferred && !reserve || waiting.has(entry.place + ':major')) continue;
        }
        if ((!free && !schedule.ready(chosen.tier, now, chosen.place)) || !canHighlight(chosen, now)) continue;
        ready.push({ id, candidate, chosen, count });
      }
      ready.sort((a, b) => Number(b.chosen.tier === 'major') - Number(a.chosen.tier === 'major')
        || Number(b.candidate.forced ?? false) - Number(a.candidate.forced ?? false)
        || a.count - b.count || Number(b.candidate.preferred) - Number(a.candidate.preferred)
        || b.candidate.at - a.candidate.at);
      const next = ready[0];
      if (!next) return null;
      if (preview) return { entry: next.chosen };
      const { amount, at, block, blockTime, eventAt, hash, idx, position, sampleRef, preferred } = next.candidate;
      const entry = roam ? { ...next.chosen, amount, block, eventAt: eventAt ?? Date.now() - (now - at), hash } : next.chosen;
      const show = free ? { entry } : schedule.start(entry, now, position);
      Object.assign(show, { eventAt, blockTime, hash, idx, block, sampleRef, mediumEligible: preferred });
      waiting.delete(next.id);
      const { place, tier } = entry;
      played.push({ place, at: now, hash });
      if (tier === 'major') lastMajor = now;
      else lastMedium = now;
      return show;
    },
    clear() {
      waiting.clear();
      played.length = 0;
      began = lastMajor = lastMedium = undefined;
      schedule.clear();
    },
  };
}
