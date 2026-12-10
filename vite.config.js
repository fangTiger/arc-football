// 相对路径输出；开发和预览复用线上只读代理。
import { defineConfig, loadEnv } from 'vite';
import { serveRecent } from './api/recent.js';
import { serveTransfers } from './api/transfers.js';
export function transferIndexPlugin(getOptions) {
  function mount(server) {
    const options = getOptions();
    server.middlewares.use((req, res, next) => {
      if (new URL(req.url, 'http://localhost').pathname !== '/api/transfers') return next();
      return serveTransfers(req, res, options);
    });
  }
  return { name: 'transfer-index', configureServer: mount, configurePreviewServer: mount };
}
export function recentSnapshotPlugin(handle) {
  function mount(server) {
    server.middlewares.use((req, res, next) => {
      if (new URL(req.url, 'http://localhost').pathname !== '/api/recent') return next();
      return serveRecent(req, res, handle);
    });
  }
  return { name: 'recent-snapshot', configureServer: mount, configurePreviewServer: mount };
}
const build = { target: 'es2022', chunkSizeWarningLimit: 1200 };
// 独立入口单独构建，保留城市首包的分块和预算。
export default defineConfig(({ mode }) => mode === 'arcade-play' ? {
  base: './',
  build: { ...build, emptyOutDir: false, manifest: '.vite/play-manifest.json', rollupOptions: { input: 'play.html' } },
} : ({ base: './', build: { ...build, manifest: true },
  plugins: [recentSnapshotPlugin(), transferIndexPlugin(() => {
    const loaded = loadEnv(mode, process.cwd(), '');
    const env = Object.fromEntries(Object.entries(loaded).filter(([key]) => key === 'ALCHEMY_API_KEY' || key.startsWith('INDEX_')));
    return { env };
  })],
}));
