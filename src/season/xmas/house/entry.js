import { bus } from '../../../bus.js';
import { lang, registerTranslations } from '../../../i18n.js';
import { preloadHouse } from './prefetch.js';
import './entry.css';

registerTranslations({
  en: {
    'cityPlace_xmas-house': 'The Christmas House',
    'cityPanel_xmas-house': 'The Christmas Tree',
    'cityWhat_xmas-house': 'Each December, the park’s Christmas tree lights up with the city.',
    'citySee_xmas-house': 'Visit the little house beneath its branches for a Western Christmas with tree trimming, handmade decorations and a warm hearth.',
    cityPlace_park: 'Park', cityHouseEnter: 'Step inside', cityHouseFireside: 'Fireside mode',
  },
  zh: {
    'cityPlace_xmas-house': '圣诞小屋',
    'cityPanel_xmas-house': '圣诞树与小屋',
    'cityWhat_xmas-house': '每到十二月，公园里的大圣诞树便随城中灯火一起亮起。',
    'citySee_xmas-house': '走进树脚的小屋，装饰圣诞树、做节日手工，在炉边过一个西式圣诞。',
    cityPlace_park: '公园', cityHouseEnter: '进屋过节', cityHouseFireside: '炉边模式',
  },
});

let pending, returnToCinema;
export function requestYuleFromCinema(back) {
  pending = { back, expires: performance.now() + 20000 };
}
export function cancelYuleFromCinema() { pending = undefined; }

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
  const enter = (fireside = false, back) => {
    if (!canOpen()) return;
    returnToCinema = back;
    go('xmas-house', { fireside });
  };
  button.onclick = () => enter();
  night.onclick = () => enter(true);
  button.onpointerenter = button.onfocus = night.onpointerenter = night.onfocus = preloadHouse;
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
      if (now < expires) enter(true, back);
    },
    dispose() { off(); button.remove(); night.remove(); },
  };
}
