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
  artwork.src = new URL('city-boot-xmas-1440.webp', new URL(import.meta.env.BASE_URL, document.baseURI)).href;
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
