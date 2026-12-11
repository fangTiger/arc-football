import { bus } from '../../bus.js';
import { defineVenue } from '../define.js';
import { node } from '../hud/nodes.js';
import { lang, t } from '../../world/i18n-city.js';
import { miniGameStatus, openMiniGame } from '../../minigames/host.js';
import { soundControls } from '../../ui/sound.js';
import { arcadeCounts, playableCabinets } from './catalog.js';
import { openCabinet } from './launch.js';
import { createInterior } from './scene.js';
import './style.css';

const id = 'arcade';
const entries = playableCabinets();
const copy = {
  zh: { list: '街机列表', game: '小游戏', fortune: '占卜', details: '看介绍 →', soon: '即将上架，敬请期待', play: '去玩 →', reading: '去起卦 →', kind: '类型', pitch: '简介', wallet: '钱包与付费', author: '作者',
    external: '外部网站，将在新标签页打开', embed: '开始玩 →', controls: '操作', blocked: '新标签页被拦截。允许弹窗后请重试。' },
  en: { list: 'Cabinet list', game: 'Games', fortune: 'Fortune', details: 'See details →', soon: 'Coming soon. Stay tuned!', play: 'Play →', reading: 'Get a reading →', kind: 'Type', pitch: 'Description', wallet: 'Wallet & payment', author: 'Author',
    external: 'External website, opens in a new tab', embed: 'Start playing →', controls: 'Controls', blocked: 'New tab blocked. Allow pop-ups and try again.' },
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
        { ...node('button', entry.group === 'fortune' ? words.reading : words.play), className: 'arcade-play', onClick: () => interior.play(entry) },
      ],
    }),
  };
}

export async function loadArcade() {
  let interior;
  const venue = await defineVenue({
    id,
    load: async () => ({ createInterior(context) {
      let exit, launch, notice, noticeTimer;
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
      async function play(entry, direct = false) {
        if (exit || launch) return;
        if (notice) {
          clearNotice();
          context.refreshHud();
        }
        const request = launch = new AbortController();
        const language = lang();
        const opened = await openCabinet(entry, { lang: language, net: context.net.key, signal: request.signal });
        if (request.signal.aborted) return;
        launch = undefined;
        if (opened || direct) {
          if (!context.closeDetail()) mounted.focus(null);
        }
        if (opened) return;

        if (!inApp(entry)) {
          showNotice(() => copy[lang()].blocked);
          return;
        }
        const blocked = language === 'zh' ? '新标签页被拦截，已在本页打开。' : 'New tab blocked. The game opened here instead.';
        // 在本页回退时收起游戏厅环境声。
        soundControls?.setPlace('minigame');
        exit = openMiniGame(entry, {
          lang: language, net: context.net, bus, place: context.place, audio: soundControls,
          notice: blocked,
          onExit(message) {
            exit = undefined;
            soundControls?.setPlace('arcade');
            if (entry.embed) context.closeDetail();
            if (message) showNotice(message);
          },
        });
        if (!exit) soundControls?.setPlace('arcade');
      }
      function cancelLaunch() {
        launch?.abort();
        launch = undefined;
      }
      const mounted = createInterior(context, entries, entry => play(entry, true));
      const arcade = {
        ...mounted, resetHudOnSuspend: true,
        play,
        notice: () => typeof notice === 'function' ? notice() : notice,
        suspend() {
          cancelLaunch();
          exit?.();
          clearNotice();
          mounted.suspend();
        },
        dispose() {
          cancelLaunch();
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
