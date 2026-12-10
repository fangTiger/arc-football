const records = new Map();
const numberText = /^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const isScore = value => Number.isFinite(value) && value >= 0;

export function createBestScore(id) {
  const key = 'arc-minigame-best:' + id;

  function get() {
    let best = records.get(key) ?? 0;
    try {
      const raw = globalThis.localStorage?.getItem(key)?.trim();
      const value = numberText.test(raw ?? '') ? Number(raw) : NaN;
      if (isScore(value) && value > best) {
        best = value;
        records.set(key, best);
      }
    } catch {
      // 隐私设置可能禁止读取 localStorage 或访问其属性。
    }
    return best;
  }

  function submit(score) {
    const best = get();
    if (!isScore(score)) return { best, isNew: false, gap: 0 };
    if (score <= best) return { best, isNew: false, gap: best - score };
    records.set(key, score);
    try {
      globalThis.localStorage?.setItem(key, String(score));
    } catch {
      // 写入失败时，当前页面的各处仍读取同一份最高分。
    }
    return { best: score, isNew: true, gap: 0 };
  }

  return { get, submit };
}
