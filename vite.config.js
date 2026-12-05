// 相对路径输出；开发和预览复用线上只读代理。
import { defineConfig, loadEnv } from 'vite';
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
export default defineConfig(({ mode }) => ({ base: './', build: { target: 'es2022', manifest: true, chunkSizeWarningLimit: 1200 },
  plugins: [transferIndexPlugin(() => {
    const loaded = loadEnv(mode, process.cwd(), '');
    const env = Object.fromEntries(Object.entries(loaded).filter(([key]) => key === 'ALCHEMY_API_KEY' || key.startsWith('INDEX_')));
    return { env };
  })],
}));
