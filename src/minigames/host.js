import { bus as pageBus } from '../bus.js';
import { getNetworkBucket } from '../city/budget.js';
import { pickNet } from '../config.js';
import { readVenueRecent } from '../venue/session.js';
import { isMiniGameEmbed } from './embed.js';
import './style.css';

let active, closed;
const bestScores = new Map();

export function openMiniGame(entry, { lang, net, bus = pageBus, place, audio, backLabel, notice, onBack, onExit }) {
  const inline = typeof entry.inline === 'function';
  if (active || (!inline && !isMiniGameEmbed(entry.embed))) return;
  closed = undefined;
  const zh = lang === 'zh';
  const controller = new AbortController();
  const { signal } = controller;
  let mounted, frame, loadFailure;
  const name = entry.name[lang];
  const dialog = document.createElement('dialog');
  dialog.className = 'minigame';
  dialog.setAttribute('aria-labelledby', 'minigame-title');

  const header = document.createElement('header');
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = backLabel ?? (zh ? '← 回到游戏厅' : '← Back to arcade');
  const title = document.createElement('h2');
  title.id = 'minigame-title';
  title.textContent = name;
  header.append(back, title);

  dialog.append(header);
  let container, ctx;
  if (inline) {
    const controls = document.createElement('div');
    controls.className = 'minigame-controls';
    const score = document.createElement('span');
    score.className = 'minigame-score';
    const format = new Intl.NumberFormat(lang);
    const setScore = n => { score.textContent = (zh ? '分数 ' : 'Score ') + format.format(n); };
    setScore(0);
    const mute = document.createElement('button');
    mute.className = 'minigame-mute';
    mute.type = 'button';
    const muted = () => !audio?.state().enabled;
    function onMute(fn) {
      if (signal.aborted) return () => {};
      const unsubscribe = pageBus.on('mute', fn);
      function off() {
        unsubscribe();
        signal.removeEventListener('abort', off);
      }
      signal.addEventListener('abort', off, { once: true });
      return off;
    }
    function paintMute(value) {
      mute.textContent = value ? (zh ? '取消静音' : 'Unmute') : (zh ? '静音' : 'Mute');
    }
    paintMute(muted());
    onMute(paintMute);
    mute.addEventListener('click', () => audio?.enable(muted()), { signal });
    controls.append(score, mute);
    header.append(controls);
    container = document.createElement('div');
    container.className = 'minigame-content';
    dialog.append(container);
    net ??= pickNet(globalThis.location?.search);
    const best = () => bestScores.get(entry.id) ?? 0;
    ctx = { lang, muted, onMute, net, bus, signal, budget: getNetworkBucket(net.key), exit, setScore,
      readVenueRecent: id => readVenueRecent(net.key, id),
      score: { best, submit(n) {
        if (Number.isFinite(n) && n > best()) bestScores.set(entry.id, n);
        return best();
      } },
    };
  } else {
    frame = document.createElement('iframe');
    frame.title = name;
    frame.src = entry.embed + '?lang=' + encodeURIComponent(lang);
    frame.allow = 'fullscreen';
    frame.addEventListener('load', () => { if (dialog.open) frame.focus(); }, { once: true });
    dialog.append(frame);
  }
  if (notice) {
    const message = document.createElement('p');
    message.className = 'minigame-notice';
    message.setAttribute('role', 'status');
    message.textContent = notice;
    header.append(message);
  }
  document.body.append(dialog);
  dialog.showModal();

  const resume = place?.pauseRendering();
  active = { id: entry.id, debug: () => mounted?.debug?.() };
  function exit() {
    if (signal.aborted) return;
    controller.abort();
    try {
      mounted?.dispose();
      if (frame) {
        frame.src = 'about:blank';
        frame.remove();
      }
    } finally {
      closed = mounted?.closedDebug;
      dialog.close();
      dialog.remove();
      active = undefined;
      resume?.();
      onExit?.(loadFailure);
    }
  }

  back.addEventListener('click', () => {
    exit();
    onBack?.();
  });
  dialog.addEventListener('close', exit);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    event.stopPropagation();
    exit();
  });
  dialog.addEventListener('keydown', event => {
    // 父页收到 Escape 时先关弹层，避免场所也处理同一次按键。
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    exit();
  });
  if (inline) void Promise.resolve().then(async () => {
    if (signal.aborted) return;
    const game = await entry.inline();
    const { getSeasonState } = await import('../season/state.js');
    if (!signal.aborted && getSeasonState().enabled) {
      const { decorateGame } = await import('../season/xmas/venues/arcade-skins.js');
      if (!signal.aborted && getSeasonState().enabled) ctx.holidaySkin = decorateGame(entry.id, lang, dialog, signal);
    }
    if (signal.aborted) return;
    const result = await game.mount(container, ctx);
    if (signal.aborted) result?.dispose();
    else mounted = result;
  }).catch(error => {
    if (signal.aborted) return;
    console.error('小游戏加载失败：', error);
    loadFailure = zh ? '小游戏加载失败，请重试。' : 'The game could not load. Please try again.';
    exit();
  });
  return exit;
}

export function miniGameStatus() {
  // 游戏可提供关闭后的资源快照（如音频节点是否释放），其余情况只报告已关闭。
  return active ? { open: true, id: active.id, ...active.debug() } : { id: null, ...closed?.(), open: false };
}
