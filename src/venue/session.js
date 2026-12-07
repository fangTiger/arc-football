// reducer 的状态含各场所自己的去重集合和事件关联索引，随周期一起保留。
export function createVenueSession() {
  let cycle;
  return {
    enter(start, initialState) {
      if (cycle?.start === start) return cycle;
      const covered = [];
      let skippedAt;
      return cycle = {
        start,
        state: initialState(),
        cursor: undefined,
        get since() { return covered[0]?.since ?? skippedAt; },
        get partialSince() {
          const since = this.since;
          if (since > start || covered.length > 1 || covered.at(-1)?.to < this.cursor) return Math.max(since, start);
        },
        skip(to, since) {
          if (this.cursor != null && to <= this.cursor) return;
          this.cursor = to;
          skippedAt ??= since;
        },
        cover({ from, to, since }) {
          if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to) return;
          const range = { from, to, since };
          let i = 0;
          while (covered[i]?.to < range.from - 1) i++;
          while (covered[i]?.from <= range.to + 1) {
            const [previous] = covered.splice(i, 1);
            if (previous.from <= range.from) range.since = previous.since;
            range.from = Math.min(previous.from, range.from);
            range.to = Math.max(previous.to, range.to);
          }
          covered.splice(i, 0, range);
          this.cursor = Math.max(this.cursor ?? to, to);
        },
      };
    },
  };
}

export function blockTimeAt(block, head, now, blockSeconds = .55) {
  return now - (head - block) * blockSeconds * 1000;
}

export function coverageLabel(since, language) {
  const time = new Date(since).toLocaleTimeString(language === 'zh' ? 'zh-CN' : 'en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  return language === 'zh' ? '自 ' + time + ' 起 · 部分统计' : 'Since ' + time + ' · partial';
}
