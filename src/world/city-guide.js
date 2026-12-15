import { registerTranslations, t } from '../i18n.js';
import { element } from './map-labels.js';
import { createStoryArt } from './story-art.js';

registerTranslations({
  en: {
    cityGuideTitle: "Explore the city",
    cityGuideEntry: "City guide",
    cityGuideDone: "Got it",
    cityGuideBuildings: "Brighter lights mean more activity. Select a building to visit.",
    cityGuideRoam: "Desktop Roam uses WASD, Shift to boost, Space to fly.",
    cityGuideRewind: "Press T to replay up to an hour in the Time Machine.",
    cityGuideXmas: "Every new light on the Christmas Tree marks a real USDC transfer. Open the Advent calendar at the clock tower.",
    cityGuideWeather: "Tap the weather badge to toggle. N tours on desktop.",
    cityGuideVenues: "Find data sources at the clock tower and games in the arcade.",
    cityGuideLookup: "Look up an address in the top right or paste it on the map.",
  },
  zh: {
    cityGuideTitle: "你可以这样玩",
    cityGuideEntry: "城市新手引导",
    cityGuideDone: "知道了",
    cityGuideBuildings: "灯越亮越热闹，点建筑或名字探访场所。",
    cityGuideRoam: "电脑上点漫游，用 W/A/S/D 驾驶，Shift 加速，空格起飞。",
    cityGuideRewind: "按 T 打开时光机，回放最近一小时内的活动。",
    cityGuideXmas: "圣诞树上每盏新亮的灯，都对应一笔真实 USDC 转账。到钟楼打开降临节日历。",
    cityGuideWeather: "天气跟着链上活动变，点标签开关，电脑按 N 巡城。",
    cityGuideVenues: "钟楼看数据说明，游戏厅玩街机。",
    cityGuideLookup: "点右上角查地址，或直接粘贴地址看城市足迹。",
  },
});

const key = 'arc-city-guide-seen';
const rows = [
  ['✦', 'cityGuideXmas'],
  ['⌂', 'cityGuideBuildings'],
  ['WASD', 'cityGuideRoam'],
  ['T', 'cityGuideRewind'],
  ['N', 'cityGuideWeather'],
  ['◷', 'cityGuideVenues'],
  ['/', 'cityGuideLookup'],
];
let seenInPage = false;

function readSeen() {
  try {
    // 兼容读取旧版标记，新卡片只使用自己的已读状态。
    void localStorage.getItem('arc-city-hints');
    if (localStorage.getItem(key) === 'seen') return true;
  } catch { /* 改用会话存储。 */ }
  try { return sessionStorage.getItem(key) === 'seen'; } catch { return false; }
}

function remember() {
  seenInPage = true;
  try {
    localStorage.setItem(key, 'seen');
    return;
  } catch { /* 改用会话存储。 */ }
  try { sessionStorage.setItem(key, 'seen'); } catch { /* 本页变量仍有效。 */ }
}

export function createCityGuide() {
  const root = element('aside', 'city-guide city-glass');
  root.id = 'city-guide';
  root.hidden = true;
  const welcome = element('h2', 'city-guide-welcome', 'Arc Express');
  const heading = element('h3');
  heading.id = 'city-guide-title';
  root.setAttribute('aria-labelledby', heading.id);
  const done = element('button', 'city-guide-done');
  done.type = 'button';
  done.onclick = () => dismiss(true);
  const header = element('header');
  const titles = element('div');
  titles.append(welcome, heading);
  header.append(titles, done);
  const list = element('ul');
  const copy = rows.map(([badge, label]) => {
    const row = element('li');
    const mark = element('span', 'city-guide-mark', badge);
    mark.setAttribute('aria-hidden', 'true');
    const text = element('span');
    row.append(mark, text);
    list.append(row);
    return { row, text, label };
  });
  const seasonRow = copy[0].row;
  seasonRow.hidden = true;
  root.append(header, list);

  const entry = element('button', 'city-guide-entry', '?');
  entry.type = 'button';
  entry.hidden = true;
  entry.setAttribute('aria-controls', root.id);
  entry.setAttribute('aria-expanded', 'false');
  const capture = document.documentElement.dataset.promoCapture === '';
  let available = false, seen = capture || seenInPage || readSeen();
  let art;
  const loadArt = () => art?.load();
  root.addEventListener('pointermove', loadArt);
  root.addEventListener('focusin', loadArt);

  function show(value, deferArt = false) {
    if (value && !art) {
      art = createStoryArt('guide', { seriesCaption: true, defer: deferArt });
      if (art) root.prepend(art.button);
    } else if (!value && art) {
      art.button.remove();
      art = null;
    }
    root.hidden = !value;
    entry.setAttribute('aria-expanded', String(value));
  }

  function dismiss(restoreFocus = false) {
    if (!seen) remember();
    seen = true;
    show(false);
    if (restoreFocus && available) entry.focus({ preventScroll: true });
  }

  entry.onclick = () => {
    if (!available) return;
    if (!root.hidden) { dismiss(true); return; }
    show(true);
    done.focus({ preventScroll: true });
  };

  return {
    root, entry, dismiss,
    season(value) { seasonRow.hidden = !value; },
    get complete() { return seen && root.hidden; },
    sync(value) {
      if (capture) return;
      if (available === value) return;
      available = value;
      entry.hidden = !value;
      show(value && !seen, true);
    },
    escape() {
      if (root.hidden) return false;
      dismiss(root.contains(document.activeElement));
      return true;
    },
    localize() {
      heading.textContent = t('cityGuideTitle');
      done.textContent = t('cityGuideDone');
      entry.title = t('cityGuideEntry');
      entry.setAttribute('aria-label', entry.title);
      for (const { text, label } of copy) text.textContent = t(label);
      art?.localize();
    },
  };
}
