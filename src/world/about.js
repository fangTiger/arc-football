import { lang, t } from '../i18n.js';
import { bus } from '../bus.js';
import { postSource } from '../venue/post/copy.js';
import { serialize } from '../place/router.js';
import { createStoryArt } from './story-art.js';
import './about.css';
import './story-art.css';

const AUTHOR = 'Captain@mycndota';
const copy = {
  zh: [
    '不夜城（Night City）把 Arc Network 主网上实时的 USDC 转账演成一座 3D 夜城，built on Arc。',
    '数据来源：Arc 主网公开日志，只读，不连钱包，不存储链上数据。只读请求可能发往 Arc 文档列出的公共节点（Circle、dRPC、Blockdaemon、QuickNode）。',
    '免责声明：个人项目，与 Arc、Circle 没有关联。Arc 是 Circle Internet Group, Inc. 及/或其关联公司的商标。',
  ],
  en: [
    'Night City turns live USDC transfers on Arc Network mainnet into a 3D night city, built on Arc.',
    'Data source: public logs on Arc mainnet. Read-only, with no wallet connection or on-chain data storage. Read-only requests may go to public nodes listed in the Arc documentation (Circle, dRPC, Blockdaemon, and QuickNode).',
    'Disclaimer: a personal project unaffiliated with Arc or Circle. Arc is a trademark of Circle Internet Group, Inc. and/or its affiliates.',
  ],
};

// 第三方素材署名（CC BY 要求注明作品、作者、许可与改动），完整清单见仓库 CREDITS.md。
const credits = {
  zh: ['素材致谢：漫游车模 ', '，作者 ', '，', '，已调整材质；路面贴图 Asphalt 02 来自 Poly Haven（CC0）。'],
  en: ['Credits: the roaming car is ', ' by ', ', ', ', with modified materials; road textures are Asphalt 02 from Poly Haven (CC0).'],
};
const musicCredits = {
  zh: [' 节日音乐中的美国空军、陆军和海军乐团录音为美国联邦政府作品，属公有领域，来自 Wikimedia Commons。《We Wish You a Merry Christmas》和《Up on a Housetop》由 Kevin MacLeod (incompetech.com) 演奏，采用 ', ' 许可。录音已统一响度并转为 MP3。'],
  en: [' Holiday recordings by the U.S. Air Force, Army and Navy bands are public-domain U.S. government works from Wikimedia Commons. “We Wish You a Merry Christmas” and “Up on a Housetop” are performed by Kevin MacLeod (incompetech.com) under ', '. The recordings were loudness-normalized and converted to MP3.'],
};

let dialog, heading, intro, source, disclaimer, authorLabel, closeButton, netSwitch, logoNote, assets, art;

function paint() {
  const language = lang();
  heading.textContent = t('aboutBtn');
  [intro.textContent, source.textContent, disclaimer.textContent] = copy[language];
  source.textContent += ' ' + postSource[language];
  source.textContent += language === 'zh' ? ' 节日记录和圣诞小屋进度只保存在你的浏览器里。第十二夜收树后，饰品和长袜名字会留在明年的饰品盒里。'
    : ' Holiday records and Christmas House progress stay in your browser. Packing up on Twelfth Night keeps ornaments and stocking names for next year.';
  authorLabel.textContent = language === 'zh' ? '作者' : 'Author';
  closeButton.textContent = t('close');
  art?.localize();
  const params = new URLSearchParams(location.search);
  const otherNet = params.get('net') === 'testnet' ? 'mainnet' : 'testnet';
  params.delete('net');
  if (otherNet === 'testnet') params.set('net', otherNet);
  netSwitch.href = serialize({ place: 'stadium' }, params) || './';
  netSwitch.textContent = t('switchTo', { net: t(otherNet === 'testnet' ? 'netTest' : 'netMain') });
  netSwitch.hidden = document.body.classList.contains('city-active');
  const [lead, by, comma, tail] = credits[language];
  const [music, musicTail] = musicCredits[language];
  const link = (href, text) => Object.assign(document.createElement('a'), {
    href, textContent: text, target: '_blank', rel: 'noopener noreferrer' });
  assets.replaceChildren(lead,
    link('https://sketchfab.com/3d-models/tesla-roadster-2020-1fbf29e297bd4a17ac39a00a378441d8', 'Tesla Roadster 2020'),
    by, link('https://sketchfab.com/metarex.4d', 'metarex.4d'), comma,
    link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'), tail,
    music, link('https://creativecommons.org/licenses/by/3.0/', 'CC BY 3.0'), musicTail);
  logoNote.hidden = document.querySelector('#partnerImg').hidden;
  logoNote.textContent = t('discPartner');
}

export function openAbout() {
  if (document.body.classList.contains('tv')) return;
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'project-about';
    dialog.setAttribute('aria-labelledby', 'project-about-title');
    heading = document.createElement('h2');
    heading.id = 'project-about-title';
    [intro, source, disclaimer] = copy.en.map(() => document.createElement('p'));
    closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.autofocus = true;
    closeButton.onclick = () => dialog.close();
    const header = document.createElement('header');
    header.append(heading, closeButton);
    const credit = document.createElement('footer');
    authorLabel = document.createElement('span');
    const author = document.createElement('strong');
    author.textContent = AUTHOR;
    credit.append(authorLabel, author);
    netSwitch = document.createElement('a');
    netSwitch.id = 'netSwitch';
    logoNote = document.createElement('p');
    logoNote.id = 'discPartner';
    assets = document.createElement('p');
    assets.className = 'project-about-assets';
    dialog.append(header, intro, source, disclaimer, assets, logoNote, netSwitch, credit);
    document.body.append(dialog);
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (x < left || x > right || y < top || y > bottom) dialog.close();
    });
    // 捕获 Escape，先关简介，阻止底层场景关闭报告、详情或返回城市。
    window.addEventListener('keydown', event => {
      if (!dialog.open || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dialog.close();
    }, { capture: true });
    window.addEventListener('popstate', () => dialog.close());
    bus.on('tv', value => { if (value) dialog.close(); });
    bus.on('lang', paint);
  }
  paint();
  if (dialog.open) return;
  art?.button.remove();
  art = createStoryArt('about', { seriesCaption: true });
  if (art) dialog.prepend(art.button);
  dialog.showModal();
}
