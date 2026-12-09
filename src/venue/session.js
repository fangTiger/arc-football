const sessions = new Map();

export function getVenueSession(net, id) {
  const key = net + ':' + id;
  if (!sessions.has(key)) sessions.set(key, createVenueSession());
  return sessions.get(key);
}

export function readVenueRecent(net, id) {
  return sessions.get(net + ':' + id)?.recent();
}

const ACTIVITY_LIMIT = 3000;

function createVenueActivity() {
  const records = new Map();
  let observedSince, lastEventAt, lastLiveAt;
  return {
    observe(now) { observedSince ??= now; },
    record(actions, now, live) {
      for (const { key: sourceKey, ref, at, block, animate, backfilled } of actions) {
        const key = ref ? ref.tx + ':' + ref.logIndex : sourceKey;
        if (!key || !Number.isFinite(at)) continue;
        if (records.has(key)) continue;
        records.set(key, { at, block });
        // 热闹场所（夜市、邮局）每秒都有事件，只保留最近 ACTIVITY_LIMIT 条，按插入顺序淘汰最早的；
        // 安静提示只在本时段为 0 时才用到窗口笔数，冷清场所远到不了这个上限。
        if (records.size > ACTIVITY_LIMIT) records.delete(records.keys().next().value);
        lastEventAt = Math.max(lastEventAt ?? at, at);
        if (live && animate !== false && !backfilled) lastLiveAt = now;
      }
    },
    read(period) {
      let periodCount = 0;
      if (lastEventAt >= period.start) {
        for (const { at } of records.values()) {
          if (at >= period.start && at < period.end) periodCount++;
        }
      }
      return { observedSince, lastEventAt, lastLiveAt, periodCount };
    },
    window(range) {
      if (!Number.isFinite(range?.since) || !Number.isFinite(range.until)) return;
      let count = 0;
      for (const { at, block } of records.values()) {
        if (block >= range.from && block <= range.to && at >= range.since && at <= range.until) count++;
      }
      return { since: range.since, until: range.until, count };
    },
  };
}

// reducer 的状态含各场所自己的去重集合和事件关联索引，随周期一起保留。
export function createVenueSession() {
  let cycle, latestRange;
  return {
    activity: createVenueActivity(),
    get coverage() { return latestRange?.to === cycle?.cursor ? latestRange : undefined; },
    recent() {
      if (!Array.isArray(cycle?.state?.recent)) return;
      const range = latestRange?.to === cycle.cursor ? latestRange : undefined;
      const sinceMs = Number.isFinite(range?.since) ? Math.max(range.since, cycle.start) : undefined;
      return { sinceMs, untilMs: range?.until, cursor: cycle.cursor, letters: structuredClone(cycle.state.recent) };
    },
    enter(start, initialState) {
      if (cycle?.start === start) return cycle;
      const covered = [];
      latestRange = undefined;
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
        cover({ from, to, since, until }) {
          if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to) return;
          const range = { from, to, since, until };
          let i = 0;
          while (covered[i]?.to < range.from - 1) i++;
          while (covered[i]?.from <= range.to + 1) {
            const [previous] = covered.splice(i, 1);
            if (previous.from <= range.from) range.since = previous.since;
            if (previous.to > range.to) range.until = previous.until;
            else if (previous.to === range.to) range.until = Math.max(previous.until ?? 0, range.until ?? 0) || undefined;
            range.from = Math.min(previous.from, range.from);
            range.to = Math.max(previous.to, range.to);
          }
          covered.splice(i, 0, range);
          latestRange = covered.at(-1);
          this.cursor = Math.max(this.cursor ?? to, to);
        },
      };
    },
  };
}

export function blockTimeAt(block, head, now, blockSeconds = .55) {
  return now - (head - block) * blockSeconds * 1000;
}

export function blockRangeTimes(range, { head, now, blockSeconds }) {
  const anchor = Math.max(head ?? range.to, range.to);
  return {
    since: range.since ?? blockTimeAt(range.from, anchor, now, blockSeconds),
    until: range.until ?? blockTimeAt(range.to, anchor, now, blockSeconds),
  };
}

export function coverageLabel(since, language) {
  const time = new Date(since).toLocaleTimeString(language === 'zh' ? 'zh-CN' : 'en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  return language === 'zh' ? '自 ' + time + ' 起 · 部分统计' : 'Since ' + time + ' · partial';
}
