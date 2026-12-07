import { isMiniGameEmbed } from './embed.js';
import './style.css';

let active;

export function openMiniGame(entry, { lang, place, onExit }) {
  if (active || !isMiniGameEmbed(entry.embed)) return;
  const name = entry.name[lang];
  const dialog = document.createElement('dialog');
  dialog.className = 'minigame';
  dialog.setAttribute('aria-labelledby', 'minigame-title');

  const header = document.createElement('header');
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = lang === 'zh' ? '← 回到游戏厅' : '← Back to arcade';
  const title = document.createElement('h2');
  title.id = 'minigame-title';
  title.textContent = name;
  header.append(back, title);

  const frame = document.createElement('iframe');
  frame.title = name;
  frame.src = entry.embed + '?lang=' + encodeURIComponent(lang);
  frame.allow = 'fullscreen';
  frame.addEventListener('load', () => { if (dialog.open) frame.focus(); }, { once: true });
  dialog.append(header, frame);
  document.body.append(dialog);
  dialog.showModal();

  const resume = place.pauseRendering();
  active = entry.id;
  function exit() {
    if (!dialog.isConnected) return;
    frame.src = 'about:blank';
    frame.remove();
    dialog.close();
    dialog.remove();
    active = undefined;
    resume();
    onExit?.();
  }

  back.addEventListener('click', exit);
  dialog.addEventListener('close', exit);
  dialog.addEventListener('keydown', event => {
    // 父页收到 Escape 时先关弹层，避免场所也处理同一次按键。
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    exit();
  });
  return exit;
}

export function miniGameStatus() {
  return { open: active !== undefined, id: active ?? null };
}
