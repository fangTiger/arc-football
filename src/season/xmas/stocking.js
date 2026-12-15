import { bus } from '../../bus.js';
import { shortHex } from '../../ui/hex-chip.js';
import { getWatchStore } from '../../ui/watch-store.js';
import { dayCopy, dayNode } from './tracker.js';

export function createStockings(host, net) {
  const store = getWatchStore(net);
  const root = dayNode('section', 'xmas-stockings');
  const title = dayNode('h3'), hearth = dayNode('ul', 'xmas-hearth'), note = dayNode('p');
  root.append(title, hearth, note);
  host.append(root);
  const coins = new Map();
  let moment, last = '';
  const eventOff = bus.on('transfers', events => {
    if (!moment || moment.christmas) return;
    const now = performance.now();
    for (const { to } of events) {
      if (store.addresses().some(row => row.address === to) && now - (coins.get(to) ?? -Infinity) > 1700) coins.set(to, now);
    }
  });
  return {
    update(next, now) {
      moment = next;
      const entries = store.addresses();
      const visit = store.visit();
      const preview = next.christmas ? store.recap(visit?.returnedAt) : undefined;
      root.hidden = !next.christmas && (!next.advent || !entries.length);
      if (root.hidden) return;
      title.textContent = dayCopy('关注地址长袜', 'Watched-address stockings') + (next.christmas ? dayCopy(' · 圣诞清晨', ' · Christmas morning') : '');
      note.textContent = entries.length
        ? next.christmas ? dayCopy('离开期间观测到的收款 · 最长 7 天', 'Receipts observed while you were away · up to 7 days')
          : dayCopy('金币表示本页已关注地址的实时到账', 'Coins mark incoming transfers to pinned addresses')
        : dayCopy('关注一个地址，挂上一只长袜。', 'Pin an address to hang a stocking.');
      const rows = entries.map(row => ({ ...row, count: preview?.get(row.address)?.received?.count,
        coin: !next.christmas && now - (coins.get(row.address) ?? -Infinity) < 1350 }));
      const key = JSON.stringify([rows, next.christmas, title.textContent]);
      if (key === last) return;
      last = key;
      hearth.replaceChildren();
      const rendered = rows.length ? rows : Array.from({ length: 4 }, () => ({}));
      for (const { address, note: alias, count, coin } of rendered) {
        const item = dayNode('li'), sock = dayNode('i', 'xmas-sock');
        sock.setAttribute('aria-hidden', 'true');
        sock.style.setProperty('--fill', Math.min(1.55, 1 + .13 * Math.log1p(count ?? 0)));
        sock.dataset.coin = String(Boolean(coin));
        item.append(sock);
        if (address) {
          const label = dayNode('small', '', alias || shortHex(address));
          label.title = address;
          item.append(label);
          if (next.christmas) item.append(dayNode('span', '', count?.toLocaleString() ?? '—'));
        }
        hearth.append(item);
      }
    },
    dispose() { eventOff(); root.remove(); },
  };
}
