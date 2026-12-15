// 使用同源页面确认新标签已打开。noopener 使 window.open 在成功时也可能返回 null。
const WAIT_MS = 4000;
const channelName = token => 'arcade-launch:' + token;

export function openCabinet(entry, { lang, net, signal }, browser = window) {
  if (signal.aborted) return Promise.resolve(false);
  const url = new URL('play.html', browser.location.href);
  url.search = new URLSearchParams({ play: entry.id, lang, net });
  const source = new URL(browser.location.href).searchParams;
  if (entry.inline) {
    for (const key of ['xmas', 'season-date']) if (source.has(key)) url.searchParams.set(key, source.get(key));
    if (browser.document?.documentElement.dataset.season !== 'xmas' && browser.document?.body.classList.contains('venue-active')) {
      url.searchParams.set('xmas', '0');
    }
  }
  if (entry.id === 'sorter') {
    for (const key of ['seed', 'capture']) if (source.has(key)) url.searchParams.set(key, source.get(key));
  }
  const token = browser.crypto.randomUUID();
  url.hash = token;
  const channel = new browser.BroadcastChannel(channelName(token));
  return new Promise(resolve => {
    function finish(opened) {
      browser.clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      channel.close();
      resolve(opened);
    }
    const cancel = () => finish(false);
    const timer = browser.setTimeout(cancel, WAIT_MS);
    signal.addEventListener('abort', cancel, { once: true });
    channel.onmessage = ({ data }) => {
      if (data !== 'ready') return;
      channel.postMessage('open');
      finish(true);
    };
    try { browser.open(url.href, '_blank', 'noopener,noreferrer'); }
    catch { cancel(); }
  });
}

export function confirmCabinetLaunch(token) {
  // 可直接访问游戏页。由游戏厅发起的打开则等待确认，避免超时回退后又启动一份游戏。
  if (!token) return Promise.resolve(true);
  history.replaceState(history.state, '', location.pathname + location.search);
  const channel = new BroadcastChannel(channelName(token));
  return new Promise(resolve => {
    function finish(opened) {
      clearTimeout(timer);
      channel.close();
      resolve(opened);
    }
    const timer = setTimeout(() => finish(false), WAIT_MS);
    channel.onmessage = ({ data }) => { if (data === 'open') finish(true); };
    channel.postMessage('ready');
  });
}
