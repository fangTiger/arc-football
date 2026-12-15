import { localDay, seasonWindow } from '../calendar.js';
import { dayCopy, dayNode } from './tracker.js';

export function createDaysRecap(storage) {
  let date, pending = 0, biggest = 0;
  const seen = new Set();
  let heads = {};
  function save() {
    if (!date) return;
    const previous = storage.get(date).daysRecap ?? {};
    const day = localDay(date);
    const visits = [...new Set([...(previous.visits ?? []), day])].slice(-40);
    if (!pending && biggest <= (previous.biggest ?? 0) && previous.visits?.includes(day)) return;
    storage.update(date, { daysRecap: { visits, transfers: (previous.transfers ?? 0) + pending,
      biggest: Math.max(previous.biggest ?? 0, biggest), heads } });
    pending = 0;
  }
  return {
    visit(next) {
      if (date && localDay(date) === localDay(next)) return;
      save();
      if (date && seasonWindow(date).year !== seasonWindow(next).year) { seen.clear(); biggest = 0; }
      date = next;
      heads = { ...storage.get(date).daysRecap?.heads };
      save();
    },
    observe(key, event, network, range) {
      if (!key || event.backfilled || event.animate === false || seen.has(key)) return;
      seen.add(key);
      if (range && event.block <= (heads[network] ?? 0)) return;
      pending++;
      if (seen.size > 50_000) seen.delete(seen.values().next().value);
    },
    advance(network, range) {
      if (Number.isSafeInteger(range?.to) && range.to > (heads[network] ?? 0)) {
        heads = { ...heads, [network]: range.to };
      }
    },
    sleigh(amount) { if (Number.isFinite(amount)) biggest = Math.max(biggest, amount); },
    save,
    read(when) {
      save();
      const data = storage.get(when);
      return { visits: data.daysRecap?.visits ?? [], transfers: Math.max(data.daysRecap?.transfers ?? 0, data.transfersSeen ?? 0),
        biggest: data.daysRecap?.biggest, snowmen: data.snowmen?.length,
        doors: data.doors?.length, twelve: data.twelve?.length };
    },
  };
}

export function createTwelfthFarewell({ tree, hud, recap, preview }) {
  const note = dayNode('span', 'xmas-stage-greeting xmas-recap', '');
  note.hidden = true;
  note.setAttribute('aria-live', 'polite');
  hud.broadcast.root.append(note);
  const format = n => (n ?? 0).toLocaleString(dayCopy('zh', 'en'), { maximumFractionDigits: 6 });
  let started, step = -1, statistics, nextYear;
  return {
    update(moment, date, now, allowed) {
      if (!moment.farewell && !moment.epiphany) {
        tree.farewell(undefined);
        started = undefined;
        step = -1;
        note.hidden = true;
        return;
      }
      if (moment.epiphany) {
        tree.farewell(30);
        note.hidden = true;
        return;
      }
      if (started == null) {
        started = now;
        const begin = new Date(date).setHours(18, 0, 0, 0);
        if (preview() == null) started -= Math.max(0, Math.min(60_000, +date - begin));
        statistics = recap.read(date);
        nextYear = date.getFullYear();
      }
      const rings = allowed ? Math.min(30, Math.floor((now - started) / 2000)) : 30;
      tree.farewell(rings);
      note.dataset.rings = String(rings);
      const index = rings;
      if (index !== step || note.dataset.language !== dayCopy('zh', 'en')) {
        step = index;
        note.dataset.language = dayCopy('zh', 'en');
        const { visits, transfers, biggest, snowmen, doors, twelve } = statistics;
        const lines = [
          dayCopy('第十二夜 · 账本树逐圈熄灯', 'Twelfth Night · The Ledger Tree dims ring by ring'),
          dayCopy(`本季到访 ${format(visits.length)} 天`, `You visited Night City on ${format(visits.length)} days this season`),
          dayCopy(`本季见证 ${format(transfers)} 笔转账`, `You saw ${format(transfers)} transfers this season`),
          biggest > 0 ? dayCopy(`见证的最大雪橇 · 一笔 ${format(biggest)} USDC 转账`,
            `Largest sleigh you saw · A ${format(biggest)} USDC transfer`)
            : dayCopy('本季暂无雪橇飞行记录', 'No sleigh flights recorded this season'),
          dayCopy(`打开 ${format(doors)} 扇降临之门，探访 ${format(twelve)} 个十二日礼物`,
            `You opened ${format(doors)} Advent doors and visited ${format(twelve)} Twelve Days gifts`),
          dayCopy(`本季在公园留下 ${format(snowmen)} 个雪人`, `You left ${format(snowmen)} snowmen in the park this season`),
          ...visits.slice(-23).reverse().map(day => dayCopy(`本季到访日期 · ${day}`, `Season visit · ${day}`)),
        ];
        note.textContent = rings === 30
          ? dayCopy(`节日快乐，${nextYear} 年再见。记录保存在本机。`,
            `Happy Holidays. See you later in ${nextYear}. Your record stays in this browser.`)
          : lines[index >= lines.length ? 1 + (index - 1) % (lines.length - 1) : index];
      }
      note.hidden = false;
    },
    dispose() { note.remove(); tree.farewell(undefined); },
  };
}
