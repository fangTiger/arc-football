// 读取清单后只填充带哈希节日资源的浏览器缓存。
export function prefetchXmas(signal, boot) {
  if (document.hidden) return;
  const artwork = new Image(1440, 810);
  artwork.className = 'city-boot-xmas';
  artwork.alt = '';
  artwork.fetchPriority = 'low';
  artwork.decoding = 'async';
  artwork.onload = () => {
    if (signal.aborted || ['ready', 'failed'].includes(boot.dataset.phase)) return;
    boot.prepend(artwork);
    boot.dataset.xmas = '';
  };
  // 两档分辨率：普通屏取 1440，高分屏和大屏取 2560，避免放大发糊。
  const art = file => new URL(file, new URL(import.meta.env.BASE_URL, document.baseURI)).href;
  artwork.sizes = '100vw';
  artwork.srcset = `${art('city-boot-xmas-1440.webp')} 1440w, ${art('city-boot-xmas-2560.webp')} 2560w`;
  artwork.src = art('city-boot-xmas-1440.webp');
  signal.addEventListener('abort', () => {
    artwork.remove();
    delete boot.dataset.xmas;
  }, { once: true });
  if (!import.meta.env.PROD) return;
  const base = new URL(import.meta.env.BASE_URL, document.baseURI);
  const read = (file, options = {}) => fetch(new URL(file, base), { signal, priority: 'low', ...options });
  void read('xmas-assets.json').then(async response => {
    if (!response.ok || signal.aborted) return;
    const files = await response.json();
    if (signal.aborted) return;
    await Promise.allSettled(files.map(async file => {
      const asset = await read(file, { credentials: 'same-origin' });
      if (asset.ok) await asset.arrayBuffer();
    }));
  }).catch(() => { /* 正常导入仍可重试。 */ });
}
