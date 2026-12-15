// 链头批量到达时将已确认高度逐格播放。每次只返回一格，供画面和声音同步。
export function createCeremonyCountdown({ head, now, connected }) {
  let height = head, target = head, lastAdvance = now, nextAt = now;
  let n = 10, seconds = !connected;
  if (seconds) nextAt += 1000;
  function fallback(at) {
    seconds = true;
    nextAt = at + 1000;
  }
  return {
    get seconds() { return seconds; },
    feed({ head: next, rpcOk }, at) {
      if (seconds) return;
      if (rpcOk === false) { fallback(at); return; }
      if (!(Number.isSafeInteger(next) && next > 0)) return;
      if (height == null || next < height) height = target = next;
      if (next > target) { target = next; lastAdvance = at; }
    },
    next(at) {
      if (!n) return;
      if (!seconds && height === target && at - lastAdvance >= 4500) fallback(at);
      if (at < nextAt) return;
      if (seconds) {
        nextAt = at + 1000;
        return { n: n-- };
      }
      if (height < target) {
        nextAt = at + 240;
        return { n: n--, block: ++height };
      }
    },
  };
}
