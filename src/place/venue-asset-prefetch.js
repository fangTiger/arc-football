import { allEpisodes, mediaUrls } from '../cinema/catalog.js';

// 只填充浏览器缓存。按场所串行下载，每次只保留一个可取消的预取任务。
export function createVenueAssetPrefetch({ defaults, available, loadManifest, readAsset, requestIdle, cancelIdle }) {
  const downloaded = new Set();
  const finished = new Set();
  const pendingDefaults = new Set(defaults);
  let manifest, frame, running, enabled, defaultsEnabled, hover, pendingHover;

  function next() {
    return pendingHover ?? (defaultsEnabled ? pendingDefaults.values().next().value : undefined);
  }

  function schedule() {
    if (!enabled || !available() || running || frame != null || !next()) return;
    frame = requestIdle(deadline => {
      frame = null;
      const id = next();
      if (!id || !enabled || !available()) return;
      if (deadline.timeRemaining() >= 4) void download(id);
      else schedule();
    });
  }

  async function download(id) {
    if (pendingHover === id) pendingHover = null;
    const controller = new AbortController();
    const { signal } = controller;
    running = { id, controller };
    try {
      manifest ??= await loadManifest(signal);
      const files = (manifest[id] ?? []).filter(file => !downloaded.has(file));
      for (let offset = 0; offset < files.length; offset += 2) {
        if (signal.aborted || !available()) return;
        const batch = await Promise.allSettled(files.slice(offset, offset + 2).map(async file => {
          await readAsset(file, signal);
          downloaded.add(file);
        }));
        if (batch.some(result => result.status === 'rejected')) return;
      }
      if (!signal.aborted) finished.add(id);
    } catch {
      // 正常进场仍走原有加载路径。再次悬停允许重试失败的文件。
    } finally {
      if (!signal.aborted) pendingDefaults.delete(id);
      running = null;
      schedule();
    }
  }

  return {
    start() { enabled = true; schedule(); },
    enableDefaults() { defaultsEnabled = true; schedule(); },
    hint(id) {
      if (id === hover) return;
      const previous = hover;
      hover = id;
      pendingHover = id && !finished.has(id) && (running?.id !== id || running.controller.signal.aborted) ? id : null;
      if (running && (pendingHover || running.id === previous && running.id !== id)) running.controller.abort();
      schedule();
    },
    stop() {
      enabled = defaultsEnabled = false;
      hover = pendingHover = null;
      if (frame != null) cancelIdle(frame);
      frame = null;
      running?.controller.abort();
    },
  };
}

export function browserVenueAssetPrefetch() {
  const base = new URL(import.meta.env.BASE_URL, document.baseURI);
  const request = async (file, signal) => {
    const response = await fetch(new URL(file, base), { signal, priority: 'low' });
    if (!response.ok) throw new Error('场所资源预取失败');
    return response;
  };
  return createVenueAssetPrefetch({
    defaults: ['mint', 'vending', 'dock', 'cinema'],
    available: () => !document.hidden && !navigator.connection?.saveData &&
      !['slow-2g', '2g'].includes(navigator.connection?.effectiveType),
    requestIdle: callback => window.requestIdleCallback ? window.requestIdleCallback(callback)
      : setTimeout(() => callback({ timeRemaining: () => 5 }), 160),
    cancelIdle: id => window.cancelIdleCallback ? window.cancelIdleCallback(id) : clearTimeout(id),
    loadManifest: async signal => {
      const response = await request('venue-assets.json', signal);
      const files = await response.json();
      // 放映厅的默认放映画面来自媒体站，复用室内使用的跨域纹理地址。
      const poster = mediaUrls(allEpisodes[0])?.poster;
      if (poster && files.cinema) files.cinema.push(poster);
      return files;
    },
    readAsset: async (file, signal) => {
      const response = await request(file, signal);
      // 读完响应体后才记为已下载，取消时浏览器可以停止传输。
      await response.arrayBuffer();
    },
  });
}
