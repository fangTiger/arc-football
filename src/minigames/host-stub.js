// 按《分拣邮差》D1 实现的最小宿主桩。feat/minigame-sorter 合入后替换为 src/minigames/host.js。
import { getNetworkBucket } from '../city/budget.js';
import { soundControls } from '../ui/sound.js';
import { t } from '../world/i18n-city.js';
import './host-stub.css';

const bestScores = new Map();
const labels = {
  zh: { back: '← 回到游戏厅', mute: '静音', unmute: '取消静音', score: '分数', loading: '正在载入游戏…', error: '游戏载入失败，请返回游戏厅重试。' },
  en: { back: '← Back to arcade', mute: 'Mute', unmute: 'Unmute', score: 'Score', loading: 'Loading game…', error: 'Could not load the game. Return to the arcade and try again.' },
};
let closeActive;

export function closeMiniGame() {
  closeActive?.();
}

export async function openMiniGame(entry, { lang, net, bus, place }) {
  if (closeActive) return;
  const muted = () => !soundControls?.state().enabled;
  const words = labels[lang] ?? labels.en;
  const previousFocus = document.activeElement;
  const controller = new AbortController();
  const { signal } = controller;
  const dialog = document.createElement('dialog');
  dialog.className = 'minigame';
  dialog.setAttribute('aria-label', entry.name[lang]);
  const header = document.createElement('header');
  header.className = 'minigame-bar';
  const title = document.createElement('strong');
  title.textContent = entry.name[lang];
  const score = document.createElement('output');
  const back = document.createElement('button');
  back.autofocus = true;
  back.textContent = words.back;
  const mute = document.createElement('button');
  const body = document.createElement('div');
  body.className = 'minigame-body';
  body.textContent = words.loading;
  header.append(back, title, score, mute);
  dialog.append(header, body);
  const resume = place.pauseRendering();
  const debug = window.__debug ??= {};
  const previousDebug = debug.minigame;
  const loadingDebug = () => ({ open: true, id: entry.id, phase: body.dataset.phase ?? 'loading' });
  debug.minigame = loadingDebug;

  let game;
  function exit() {
    if (signal.aborted) return;
    controller.abort();
    try {
      game?.dispose();
    } finally {
      if (debug.minigame === loadingDebug) debug.minigame = previousDebug ?? (() => ({ open: false }));
      dialog.close();
      dialog.remove();
      resume();
      soundControls?.setPlace('arcade');
      closeActive = undefined;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    }
  }
  closeActive = exit;
  const onMute = fn => {
    const unsubscribe = bus.on('sound:mute', fn);
    signal.addEventListener('abort', unsubscribe, { once: true });
    return unsubscribe;
  };
  function paintMute() {
    const off = muted();
    mute.textContent = off ? words.unmute : words.mute;
    mute.setAttribute('aria-pressed', String(off));
  }
  onMute(paintMute);
  paintMute();
  const setScore = n => { score.value = words.score + ' ' + n.toLocaleString(lang); };
  setScore(0);
  back.onclick = exit;
  mute.onclick = () => soundControls?.enable(muted());
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (event.defaultPrevented) return;
    event.preventDefault();
    exit();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); exit(); });
  dialog.addEventListener('close', exit);

  try {
    document.body.append(dialog);
    dialog.showModal();
    soundControls?.setPlace('minigame');
    const module = await entry.inline();
    if (signal.aborted) return;
    const { id, name } = module.meta();
    title.textContent = name[lang];
    dialog.setAttribute('aria-label', name[lang]);
    body.replaceChildren();
    const best = () => bestScores.get(id) ?? 0;
    const mounted = await module.mount(body, {
      lang, t, net, bus, signal, exit, onMute, muted,
      budget: getNetworkBucket(net.key),
      score: { best, submit(n) { if (Number.isFinite(n) && n > best()) bestScores.set(id, n); } },
      setScore, // 桩扩展，正式宿主待定。
    });
    if (signal.aborted) mounted.dispose();
    else game = mounted;
  } catch {
    if (!signal.aborted) {
      if (!dialog.open) exit();
      else {
        body.dataset.phase = 'error';
        body.textContent = words.error;
      }
    }
  }
}
