import { bus } from '../../../bus.js';
import { lang, registerTranslations } from '../../../i18n.js';
import './entry.css';

registerTranslations({
  en: { 'cityPlace_xmas-house': 'The Christmas House' },
  zh: { 'cityPlace_xmas-house': '圣诞小屋' },
});

let pending, returnToCinema;
export function requestYuleFromCinema(back) {
  pending = { back, expires: performance.now() + 20000 };
}
export function takeReturn() {
  const back = returnToCinema;
  returnToCinema = undefined;
  return back;
}

export function mountHouseEntry({ canOpen, go }) {
  const button = document.createElement('button'), night = document.createElement('button');
  button.id = 'city-house-entry';
  document.getElementById('tools')?.append(button);
  function localize() {
    button.textContent = lang() === 'zh' ? '圣诞小屋' : 'Christmas House';
    night.textContent = lang() === 'zh' ? '炉边模式' : 'Fireside';
  }
  localize();
  const off = bus.on('lang', localize);
  const enter = (fireside = false) => {
    if (canOpen()) go('xmas-house', { fireside });
  };
  button.onclick = () => enter();
  night.onclick = () => enter(true);
  let next = 0;
  return {
    enter,
    update(now) {
      if (now < next) return;
      next = now + 160;
      button.disabled = !canOpen();
      const ambient = document.querySelector('.city-ambient-actions');
      if (ambient && night.parentNode !== ambient) ambient.append(night);
      if (!pending || button.disabled) return;
      const { back, expires } = pending;
      pending = undefined;
      if (now < expires) { returnToCinema = back; enter(true); }
    },
    dispose() { off(); button.remove(); night.remove(); },
  };
}
