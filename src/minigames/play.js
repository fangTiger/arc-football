import { bus } from '../bus.js';
import { pickNet } from '../config.js';
import { pageTitle } from '../page-title.js';
import { playableCabinets } from '../venue/arcade/catalog.js';
import { confirmCabinetLaunch } from '../venue/arcade/launch.js';
import './style.css';

const { searchParams, hash } = new URL(location.href);
const lang = searchParams.get('lang') === 'zh' ? 'zh' : 'en';
const zh = lang === 'zh';
const net = pickNet(searchParams);
const entry = playableCabinets().find(item => item.id === searchParams.get('play'));
const backLabel = zh ? '返回游戏厅' : 'Back to arcade';
const returnPanel = document.getElementById('game-return');
const status = document.getElementById('game-status');
const back = document.getElementById('game-back');
const arcade = new URL('./', location.href);
arcade.search = new URLSearchParams({ place: 'arcade', lang, net: net.key });

function returnToArcade() {
  window.close();
  // 直接访问本页时，浏览器可能拒绝关闭标签。
  setTimeout(() => location.replace(arcade), 100);
}

function showReturn(message) {
  status.hidden = !message;
  status.textContent = message ?? '';
  returnPanel.hidden = false;
  back.focus();
}

let enabled = true;
try { enabled = sessionStorage.getItem('arc-sound') !== '0'; } catch { /* 隐私模式忽略 */ }
const audio = {
  state: () => ({ enabled }),
  enable(value) {
    enabled = value;
    bus.emit('mute', !value);
    try { sessionStorage.setItem('arc-sound', value ? '1' : '0'); } catch { /* 隐私模式忽略 */ }
  },
};

document.documentElement.lang = zh ? 'zh-CN' : 'en';
back.textContent = backLabel;
back.onclick = returnToArcade;
if (!await confirmCabinetLaunch(hash.slice(1))) {
  showReturn(zh ? '本次启动已超时。' : 'This launch timed out.');
} else if (!entry) {
  showReturn(zh ? '找不到这款游戏。' : 'Game not found.');
} else if (entry.url) {
  location.replace(entry.url);
} else {
  document.title = pageTitle(entry.name.en);
  try {
    const { miniGameStatus, openMiniGame } = await import('./host.js');
    const exit = openMiniGame(entry, { lang, net, audio, backLabel, onBack: returnToArcade, onExit: showReturn });
    window.__debug = { minigame: miniGameStatus };
    window.addEventListener('pagehide', exit, { once: true });
  } catch (error) {
    console.error('小游戏加载失败：', error);
    showReturn(zh ? '小游戏加载失败，请重试。' : 'The game could not load. Please try again.');
  }
}
