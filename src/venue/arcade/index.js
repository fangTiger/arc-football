import { bus } from '../../bus.js';
import { defineVenue } from '../define.js';
import { node } from '../hud/nodes.js';
import { lang, t } from '../../world/i18n-city.js';
import { miniGameStatus, openMiniGame } from '../../minigames/host.js';
import { soundControls } from '../../ui/sound.js';
import { arcadeCounts, openCabinet, playableCabinets } from './catalog.js';
import { createInterior } from './scene.js';
import './style.css';

const id = 'arcade';
const entries = playableCabinets();
const copy = {
  zh: { list: '街机列表', game: '小游戏', fortune: '占卜', details: '看介绍 →', soon: '即将上架，敬请期待', play: '去玩 →', reading: '去起卦 →', kind: '类型', pitch: '简介', wallet: '钱包与付费', author: '作者',
    external: '外部网站，将在新标签页打开', embed: '开始玩 →', controls: '操作' },
  en: { list: 'Cabinet list', game: 'Games', fortune: 'Fortune', details: 'See details →', soon: 'Coming soon. Stay tuned!', play: 'Play →', reading: 'Get a reading →', kind: 'Type', pitch: 'Description', wallet: 'Wallet & payment', author: 'Author',
    external: 'External website, opens in a new tab', embed: 'Start playing →', controls: 'Controls' },
};

const inApp = entry => entry.embed || typeof entry.inline === 'function';

function lineup(interior) {
  const language = lang();
  const words = copy[language];
  const actions = entries.map(entry => ({
    entry, key: entry.id,
    columns: [entry.name[language], entry.fee ?? entry.kind[language], words.details]
      .map((value, i) => ({ tag: i === 0 ? 'strong' : 'span', value })),
  }));
  return {
    title: t('cityPlace_arcade') + ' · ' + t('cityNow_arcade', arcadeCounts(entries)),
    ticker: false, status: interior?.notice() ?? (interior?.previewing() ? words.soon : undefined), feedTab: words.list, feedTitle: null,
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
      footer: inApp(entry) ? [
        { ...node('button', words.embed), className: 'arcade-play', onClick: () => interior.play(entry) },
      ] : [
        { ...node('p', words.external), className: 'arcade-external' },
        { ...node('button', entry.group === 'fortune' ? words.reading : words.play), className: 'arcade-play', onClick: () => openCabinet(entry) },
      ],
    }),
  };
}

export async function loadArcade() {
  let interior;
  const venue = await defineVenue({
    id,
    load: async () => ({ createInterior(context) {
      let exit, notice, noticeTimer;
      function clearNotice() {
        clearTimeout(noticeTimer);
        notice = undefined;
      }
      function showNotice(message) {
        clearNotice();
        notice = message;
        context.refreshHud();
        noticeTimer = setTimeout(() => {
          clearNotice();
          context.refreshHud();
        }, 4000);
      }
      function play(entry) {
        if (exit) return;
        if (notice) {
          clearNotice();
          context.refreshHud();
        }
        // 玩游戏时收起游戏厅环境声，免得和游戏自己的音乐叠在一起。
        soundControls?.setPlace('minigame');
        exit = openMiniGame(entry, {
          lang: lang(), net: context.net, bus, place: context.place,
          onExit(message) {
            exit = undefined;
            soundControls?.setPlace('arcade');
            if (entry.embed) context.closeDetail();
            if (message) showNotice(message);
          },
        });
        if (!exit) soundControls?.setPlace('arcade');
      }
      const mounted = createInterior(context, entries, entry => {
        // 屏幕直达：站内游戏（embed、inline）先收起介绍卡再开弹层，外链在新标签页打开。
        if (inApp(entry)) {
          context.closeDetail();
          arcade.play(entry);
        } else openCabinet(entry);
      });
      const arcade = {
        ...mounted, resetHudOnSuspend: true,
        play,
        notice: () => notice,
        suspend() {
          exit?.();
          clearNotice();
          mounted.suspend();
        },
        dispose() {
          exit?.();
          clearNotice();
          mounted.dispose();
          interior = null;
        },
      };
      return interior = arcade;
    } }),
    hud: () => lineup(interior),
  })();
  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => name === id ? (interior && { ...interior.stats(), render: debug.place?.().render }) : other?.(name);
  debug.arcadePoint = (name, part) => interior?.screenPoint(name, part) ?? null;
  debug.minigame = miniGameStatus;
  return venue;
}
