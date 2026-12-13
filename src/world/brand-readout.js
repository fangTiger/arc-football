import { t } from './i18n-city-common.js';

export function createBrandReadout() {
  const root = document.createElement('div');
  root.className = 'city-brand-status';
  const label = document.createElement('span');
  const time = document.createElement('time');
  root.append(label, time);
  let minute;

  return {
    root,
    network(feed, rewind) {
      const connected = feed?.rpcOk === true && Boolean(feed.lastBlock);
      const key = rewind ? 'cityRewindStatus' : feed?.rpcOk === false ? 'cityBrandReconnecting' : !connected ? 'cityConnecting'
        : feed.net?.key === 'testnet' ? 'cityBrandTestnet' : 'cityBrandMainnet';
      const status = t(key);
      if (root.dataset.live !== String(connected)) root.dataset.live = String(connected);
      if (label.textContent !== status) label.textContent = status;
    },
    clock(now) {
      const next = Math.floor(now / 60_000);
      if (minute === next) return;
      minute = next;
      const local = new Date(now);
      const hhmm = [local.getHours(), local.getMinutes()].map(value => String(value).padStart(2, '0')).join(':');
      time.textContent = time.dateTime = hhmm;
    },
  };
}
