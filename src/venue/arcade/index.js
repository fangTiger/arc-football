import { defineVenue } from '../define.js';
import { bus } from '../../bus.js';
import { closeMiniGame, openMiniGame } from '../../minigames/host-stub.js';
import { node } from '../hud/nodes.js';
import { lang, t } from '../../world/i18n-city.js';
import { arcadeCounts, openCabinet, playableCabinets } from './catalog.js';
import { createInterior } from './scene.js';
import './style.css';

const id = 'arcade';
const entries = playableCabinets();
const copy = {
  zh: { list: '街机列表', game: '小游戏', fortune: '占卜', details: '看介绍 →', soon: '即将上架，敬请期待', play: '去玩 →', reading: '去起卦 →', kind: '类型', pitch: '简介', wallet: '钱包与付费', author: '作者',
    controls: '操作', inline: '开始游戏 →', external: '外部网站，将在新标签页打开' },
  en: { list: 'Cabinet list', game: 'Games', fortune: 'Fortune', details: 'See details →', soon: 'Coming soon. Stay tuned!', play: 'Play →', reading: 'Get a reading →', kind: 'Type', pitch: 'Description', wallet: 'Wallet & payment', author: 'Author',
    controls: 'Controls', inline: 'Play now →', external: 'External website, opens in a new tab' },
};

function lineup(interior, launch) {
  const language = lang();
  const words = copy[language];
  const actions = entries.map(entry => ({
    entry, key: entry.id,
    columns: [entry.name[language], entry.kind[language], words.details]
      .map((value, i) => ({ tag: i === 0 ? 'strong' : 'span', value })),
  }));
  return {
    title: t('cityPlace_arcade') + ' · ' + t('cityNow_arcade', arcadeCounts(entries)),
    ticker: false, status: interior?.previewing() ? words.soon : undefined, feedTab: words.list, feedTitle: null,
    feedGroups: ['game', 'fortune'].map(group => ({
      title: words[group], actions: actions.filter(({ entry }) => entry.group === group),
    })),
    onSelect: ({ entry }) => interior.focus(entry.id),
    onClose: () => interior.focus(null),
    describeAction: ({ entry }) => ({
      key: entry.id, detailTitle: entry.name[language],
      fields: [
        { label: words.kind, value: entry.kind[language] },
        { label: words.pitch, value: entry.pitch[language] },
        { label: words.wallet, value: entry.wallet[language] },
        { label: words.author, value: entry.author },
        ...(entry.controls ? [{ label: words.controls, value: entry.controls[language] }] : []),
      ],
      footer: entry.inline
        ? [{ ...node('button', words.inline), className: 'arcade-play', onClick: () => launch(entry, language) }]
        : [
          { ...node('p', words.external), className: 'arcade-external' },
          { ...node('button', entry.group === 'fortune' ? words.reading : words.play), className: 'arcade-play', onClick: () => openCabinet(entry) },
        ],
    }),
  };
}

export async function loadArcade() {
  let interior, launch;
  const venue = await defineVenue({
    id,
    load: async () => ({ createInterior(context) {
      // 场所宿主把暂停句柄经 defineVenue 的室内上下文传入。
      const { net, place } = context;
      launch = (entry, language) => openMiniGame(entry, { lang: language, net, bus, place });
      const mounted = interior = createInterior(context, entries);
      return {
        ...mounted, resetHudOnSuspend: true,
        suspend() {
          closeMiniGame();
          mounted.suspend();
        },
        dispose() {
          mounted.dispose();
          interior = null;
        },
      };
    } }),
    hud: () => lineup(interior, launch),
  })();
  const debug = (window.__debug ??= {});
  debug.minigame ??= () => ({ open: false });
  const other = debug.venue;
  debug.venue = name => name === id ? (interior && { ...interior.stats(), render: debug.place?.().render }) : other?.(name);
  debug.arcadePoint = name => interior?.screenPoint(name) ?? null;
  return venue;
}
