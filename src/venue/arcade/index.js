import { defineVenue } from '../define.js';
import { node } from '../hud/nodes.js';
import { lang, t } from '../../world/i18n-city.js';
import { openCabinet, playableCabinets } from './catalog.js';
import { createInterior } from './scene.js';
import './style.css';

const id = 'arcade';
const entries = playableCabinets();
const copy = {
  zh: { list: '街机列表', play: '去玩 →', kind: '类型', pitch: '简介', wallet: '钱包与付费', author: '作者',
    external: '外部网站，将在新标签页打开' },
  en: { list: 'Cabinet list', play: 'Play →', kind: 'Type', pitch: 'Description', wallet: 'Wallet & payment', author: 'Author',
    external: 'External website, opens in a new tab' },
};

function lineup(interior) {
  const language = lang();
  const words = copy[language];
  return {
    title: t('cityPlace_arcade') + ' · ' + t('cityNow_arcade', { n: entries.length }),
    ticker: false, feedTab: words.list, feedTitle: null,
    actions: entries.map(entry => ({
      entry,
      columns: [entry.name[language], entry.kind[language], words.play]
        .map((value, i) => ({ tag: i === 0 ? 'strong' : 'span', value })),
    })),
    onSelect: ({ entry }) => interior.focus(entry.id),
    onClose: () => interior.focus(null),
    describeAction: ({ entry }) => ({
      detailTitle: entry.name[language],
      fields: [
        { label: words.kind, value: entry.kind[language] },
        { label: words.pitch, value: entry.pitch[language] },
        { label: words.wallet, value: entry.wallet[language] },
        { label: words.author, value: entry.author },
      ],
      footer: [
        { ...node('p', words.external), className: 'arcade-external' },
        { ...node('button', words.play), className: 'arcade-play', onClick: () => openCabinet(entry) },
      ],
    }),
  };
}

export async function loadArcade() {
  let interior;
  const venue = await defineVenue({
    id,
    load: async () => ({ createInterior: context => (interior = createInterior(context, entries)) }),
    hud: () => lineup(interior),
  })();
  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => name === id ? { ...interior?.stats(), render: debug.place?.().render } : other?.(name);
  debug.arcadePoint = name => interior?.screenPoint(name);
  return venue;
}
