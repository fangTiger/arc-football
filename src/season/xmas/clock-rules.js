import { adventDoor, seasonWindow } from '../calendar.js';

export function doorStatus(day, date) {
  const available = adventDoor(date);
  if (!Number.isInteger(day) || day < 1 || day > available) return 'locked';
  return date.getMonth() === 11 && day === date.getDate() ? 'today' : 'available';
}

// 每个偏移只选一处代表城市，南半球采用跨年当日的夏令偏移。
const RELAY = [
  [840, 'Kiritimati', '基里蒂马蒂岛'], [825, 'Chatham Islands', '查塔姆群岛'],
  [780, 'Auckland', '奥克兰'], [720, 'Suva', '苏瓦'], [660, 'Sydney', '悉尼'],
  [630, 'Adelaide', '阿德莱德'], [600, 'Brisbane', '布里斯班'], [570, 'Darwin', '达尔文'],
  [540, 'Tokyo', '东京'], [480, 'Shanghai', '上海'], [420, 'Bangkok', '曼谷'],
  [390, 'Yangon', '仰光'], [360, 'Dhaka', '达卡'], [345, 'Kathmandu', '加德满都'],
  [330, 'Delhi', '德里'], [300, 'Karachi', '卡拉奇'], [270, 'Kabul', '喀布尔'],
  [240, 'Dubai', '迪拜'], [210, 'Tehran', '德黑兰'], [180, 'Istanbul', '伊斯坦布尔'],
  [120, 'Cape Town', '开普敦'], [60, 'Berlin', '柏林'], [0, 'London', '伦敦'],
  [-60, 'Praia', '普拉亚'], [-120, 'Fernando de Noronha', '费尔南多-迪诺罗尼亚'],
  [-180, 'Rio de Janeiro', '里约热内卢'], [-210, "St. John’s", '圣约翰斯'],
  [-240, 'Halifax', '哈利法克斯'], [-300, 'New York', '纽约'], [-360, 'Chicago', '芝加哥'],
  [-420, 'Denver', '丹佛'], [-480, 'Los Angeles', '洛杉矶'], [-540, 'Anchorage', '安克雷奇'],
  [-570, 'Marquesas Islands', '马克萨斯群岛'], [-600, 'Honolulu', '檀香山'], [-660, 'Pago Pago', '帕果帕果'],
];

export const relayMidnights = year => RELAY.map(([offset, city, zh]) =>
  ({ offset, city, zh, at: Date.UTC(year + 1, 0, 1) - offset * 60_000 }));

// 点播用独立的十秒倒数，预留完整钟声和《静夜》的演奏时间。
export function replayShow(kind, duration) {
  const length = kind === 'christmas' ? 60_000 : kind === 'new-year' ? 30_000 : 0;
  if (duration < 0 || duration >= length) return;
  return { kind, elapsed: duration - 10_000, replay: true };
}

export function localShow(date) {
  const { year } = seasonWindow(date);
  const christmas = +new Date(year, 11, 25);
  const newYear = +new Date(year + 1, 0, 1);
  if (date >= christmas - 10_000 && date < christmas + 60_000) {
    return { kind: 'christmas', at: christmas, elapsed: date - christmas };
  }
  if (date >= newYear - 60_000 && date < newYear + 180_000) {
    return { kind: 'new-year', at: newYear, elapsed: date - newYear };
  }
}

const integerCount = count => Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
export function fireworkCount(transfers, launches) {
  return launches === undefined ? Math.min(300, integerCount(transfers))
    : Math.min(600, integerCount(transfers) + integerCount(launches));
}

export const MAX_SPARKS = 40;

export function createFireworkBudget() {
  let pending = 0, next, fired = [];
  return {
    enqueue(count) { pending += integerCount(count); },
    take(now) {
      if (!pending) return 0;
      fired = fired.filter(at => at > now - 1000);
      next ??= now;
      const n = Math.min(pending, 20 - fired.length, Math.max(0, 1 + Math.floor((now - next) / 50)));
      if (!n) return 0;
      next = Math.max(now - 49, next + n * 50);
      pending -= n;
      for (let i = 0; i < n; i++) fired.push(now);
      return n;
    },
    clear() { pending = 0; next = undefined; fired = []; },
  };
}

export function changeRinging(hash) {
  if (!/^0x[\da-f]{64}$/i.test(hash ?? '')) return;
  let seed = Number.parseInt(hash.slice(2, 14), 16) % 720;
  const available = [0, 1, 2, 3, 4, 5];
  let row = Array.from({ length: 6 }, () => {
    const [bell] = available.splice(seed % available.length, 1);
    seed = Math.floor(seed / (available.length + 1));
    return bell;
  });
  const rows = [];
  for (let i = 0; i < 12; i++) {
    rows.push(row);
    row = [...row];
    // 双数行交换三对相邻钟，单数行留住首尾两口钟。
    for (let j = i % 2; j + 1 < row.length; j += 2) [row[j], row[j + 1]] = [row[j + 1], row[j]];
  }
  return rows;
}

export function midnightBoundary(headers, midnight) {
  const byHeight = new Map(headers.map(header => [header.height, header]));
  for (const last of byHeight.values()) {
    const first = byHeight.get(last.height + 1);
    if (first && last.at < midnight && first.at >= midnight) return { last, first };
  }
}

// 先用已有日志的真实时间戳定位，再读取候选的相邻头来核对边界。
export function boundaryProbe({ head, at, anchor, seconds, headers, tried }) {
  const after = headers.filter(block => block.at >= at).sort((a, b) => a.height - b.height)[0];
  const before = headers.filter(block => block.at < at).sort((a, b) => b.height - a.height)[0];
  const nearest = after ?? before ?? anchor;
  const step = Math.max(120, (seconds || .55) * 1000);
  const estimate = nearest ? Math.floor(nearest.height + (at - nearest.at) / step) : head;
  const adjacent = after ? after.height - 1 : before ? before.height + 1 : estimate;
  const candidates = [adjacent, estimate, adjacent - 1, adjacent + 1];
  // 有前块而链头尚未推进时等下一次确认，保留剩余预算。
  if (before && !after && before.height >= head) return;
  if (nearest && Math.abs(at - nearest.at) > 30_000) candidates.reverse();
  return candidates.find(height => height >= 0 && height <= head && !tried.has(height))
    ?? (!nearest && !tried.has(head) ? head : undefined);
}

// 链头批量到达时将已确认高度逐格播放。每次只返回一格，供画面和声音同步。
export function createMidnightCountdown({ head, now }) {
  let height = head, target = head, lastAdvance = now, nextAt = now;
  let n = 10, seconds = false;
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
