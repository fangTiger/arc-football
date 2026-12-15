export const AURORA_MS = 40_000;
export const EPIPHANY_TRAVEL_MS = 24_000;
const METEOR_MS = 5400;
const RISE_MS = 6500;
const WITHDRAW_BEGIN_MS = 18 * 3_600_000;
const smooth = t => t * t * (3 - 2 * t);

function localMillis(date) {
  return ((date.getHours() * 60 + date.getMinutes()) * 60 + date.getSeconds()) * 1000 + date.getMilliseconds();
}

export function epiphanyFrame(date, reduced = false) {
  if (date.getMonth() !== 0 || date.getDate() !== 6) return null;
  const elapsed = localMillis(date);
  if (reduced || elapsed >= EPIPHANY_TRAVEL_MS) return { phase: 'arrived', progress: 1 };
  if (elapsed < RISE_MS) return { phase: 'rise', progress: smooth(elapsed / RISE_MS) };
  return { phase: 'travel', progress: smooth((elapsed - RISE_MS) / (EPIPHANY_TRAVEL_MS - RISE_MS)) };
}

export function treeWithdrawal(date) {
  if (date.getMonth() !== 0) return 0;
  if (date.getDate() === 6) return 1;
  if (date.getDate() !== 5) return 0;
  return Math.min(30, Math.max(0, Math.floor((localMillis(date) - WITHDRAW_BEGIN_MS) / 2000))) / 30;
}

export function createSkyTimeline() {
  let latestRecord, latestMeteor, previousStar;
  return {
    record(event, now) {
      const amount = event?.payload?.amount;
      if (event?.kind !== 'record.volume' || event.backfilled || event.animate === false ||
          !Number.isFinite(amount) || amount <= 0) return false;
      latestRecord = { amount, at: now };
      return true;
    },
    update(now, date, largest, { reduced = false, starVisible = true } = {}) {
      const epiphany = epiphanyFrame(date, reduced);
      if (epiphany) latestMeteor = undefined;
      else if (starVisible && previousStar?.amount > 0 && largest?.amount > previousStar.amount) {
        latestMeteor = { transfer: previousStar, at: now };
      }
      previousStar = largest;
      let aurora = null, meteor = null;
      if (latestRecord) {
        const { amount, at } = latestRecord;
        const age = Math.max(0, now - at), remainingMs = AURORA_MS - age;
        if (remainingMs <= 0) latestRecord = undefined;
        else aurora = { amount, remainingMs, opacity: smooth(Math.min(1, age / 2200, remainingMs / 4400)) };
      }
      if (latestMeteor) {
        const progress = (now - latestMeteor.at) / METEOR_MS;
        if (progress >= 1) latestMeteor = undefined;
        else meteor = { transfer: latestMeteor.transfer, progress };
      }
      return { aurora, meteor, epiphany, withdrawal: treeWithdrawal(date) };
    },
  };
}
