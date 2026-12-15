import { lang } from './i18n-city-common.js';
import './city-weather.css';

const copy = {
  clear: [
    ['晴夜 · 链上安静', '过去一小时里，此刻的链上活动偏低，城市露出星空。'],
    ['Clear · Quiet chain', 'On-chain activity is low for the past hour, leaving the sky clear.'],
  ],
  wet: [
    ['湿街 · 链上平稳', '链上活动接近过去一小时的常态，街道带着微光。'],
    ['Wet streets · Steady chain', 'On-chain activity is typical for the past hour, leaving a sheen on the streets.'],
  ],
  rain: [
    ['小雨 · 交易活跃', '链上活动高于过去一小时的大多数时段，湿街落下细雨。'],
    ['Light rain · Active chain', 'On-chain activity is higher than usual for the past hour, bringing light rain.'],
  ],
  storm: [
    ['雷雨 · 链上高峰', '链上活动接近过去一小时的峰值，或三分钟内接连发生大事。'],
    ['Thunderstorm · Chain surge', 'On-chain activity is near its hourly peak, or two major events landed within three minutes.'],
  ],
  fog: [
    ['薄雾 · 链上似乎慢了', '出块比平时慢，或链上数据暂时断开，低处泛起薄雾。'],
    ['Mist · Chain slowing', 'Blocks are arriving slowly or the feed has paused, bringing mist to low-lying areas.'],
  ],
  off: [
    ['天气已关', '天气效果已关闭，点击可重新开启。'],
    ['Weather off', 'Weather effects are off. Click to turn them back on.'],
  ],
};
const winterCopy = {
  clear: [
    ['霜夜', '链上活动相对安静，星空下偶尔掠过细雪。'],
    ['Frost', 'Quiet on-chain activity leaves a clear sky and a few drifting flakes.'],
  ],
  wet: [
    ['小雪', '链上活动接近过去一小时的常态，城里飘着小雪。'],
    ['Flurries', 'Typical on-chain activity for the past hour brings scattered flurries.'],
  ],
  rain: [
    ['中雪', '链上活动高于过去一小时的大多数时段。'],
    ['Snow', 'On-chain activity is higher than usual for the past hour.'],
  ],
  storm: [
    ['暴风雪', '链上活动接近过去一小时的峰值，或三分钟内接连发生大事。'],
    ['Blizzard', 'On-chain activity is near its hourly peak, or two major events landed within three minutes.'],
  ],
  fog: [
    ['冻雾', '出块放慢或数据连接暂停，城里泛起冻雾和薄霜。'],
    ['Freezing fog', 'Blocks are arriving slowly or the feed has paused, bringing freezing fog and frost.'],
  ],
};
const winterDescription = [
  '积雪越深，过去一小时越热闹。',
  'Deeper snow reflects a busier past hour.',
];
const flake = 'M8 1v14M2 4.5l12 7m0-7-12 7M6 2l2 2 2-2m-4 12 2-2 2 2';
const icons = {
  clear: 'M11 2a6 6 0 1 0 3 10 6 6 0 0 1-3-10ZM3 3v3M1.5 4.5h3',
  wet: 'M8 2c1.5 2.6 4 5 4 7a4 4 0 0 1-8 0c0-2 2.5-4.4 4-7ZM3 15h10',
  rain: 'M3 9a2.4 2.4 0 0 1 .6-4.7A3.7 3.7 0 0 1 11 4a2.5 2.5 0 1 1 1 5ZM5 11l-1 2m4-2-1 3m4-3-1 2',
  storm: 'M3 9a2.4 2.4 0 0 1 .6-4.7A3.7 3.7 0 0 1 11 4a2.5 2.5 0 1 1 1 5h-1M8 8l-2 4h3l-2 3',
  fog: 'M2 5h9m-8 3h11M1 11h10m-7 3h10',
  off: 'M3 3l10 10M2 8h3m3 0h6M3 11h3m5 0h2',
};

export function createWeatherChip(attach, toggle) {
  const wrapper = document.createElement('div');
  wrapper.className = 'city-weather';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'city-weather-chip';
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(icon.namespaceURI, 'path');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('aria-hidden', 'true');
  icon.append(path);
  const label = document.createElement('b');
  button.append(icon, label);
  const help = document.createElement('div');
  help.className = 'city-weather-help';
  help.id = 'city-weather-help';
  help.role = 'tooltip';
  button.setAttribute('aria-describedby', help.id);
  wrapper.append(button, help);
  attach(wrapper);
  button.addEventListener('click', toggle);
  button.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || wrapper.hasAttribute('data-dismissed')) return;
    wrapper.dataset.dismissed = '';
    event.stopPropagation();
  });
  wrapper.addEventListener('pointerenter', () => { delete wrapper.dataset.dismissed; });
  button.addEventListener('focus', () => { delete wrapper.dataset.dismissed; });
  let previous, language, wasWinter;
  return (state, enabled, winter) => {
    const next = enabled ? state : 'off';
    const locale = lang();
    if (previous === next && language === locale && wasWinter === winter) return;
    previous = next;
    language = locale;
    wasWinter = winter;
    const index = locale === 'zh' ? 0 : 1;
    const wintry = enabled && winter;
    const [title, description] = (wintry ? winterCopy : copy)[next][index];
    label.textContent = title;
    help.textContent = wintry ? description + ' ' + winterDescription[index] : description;
    path.setAttribute('d', wintry ? flake : icons[next]);
    button.dataset.weather = next;
    button.setAttribute('aria-pressed', String(enabled));
    const action = locale === 'zh' ? '天气效果' : 'Weather effects';
    button.setAttribute('aria-label', title + ' · ' + action);
  };
}
