// 相对路径输出；开发和预览复用线上只读代理。
import { defineConfig, loadEnv } from 'vite';
import { serveRecent } from './api/recent.js';
import { createRecent } from './server/recent-core.js';
import { serveTransfers } from './api/transfers.js';
import { venueAssetManifest } from './tools/venue-asset-manifest.mjs';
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

function cityPreviewImage(mode) {
  const { VITE_SITE_URL } = loadEnv(mode, process.cwd(), 'VITE_SITE_URL');
  const site = new URL(VITE_SITE_URL || 'https://nightcity.captain-dock.xyz');
  if (site.protocol !== 'https:' && site.protocol !== 'http:') {
    throw new Error('VITE_SITE_URL 须为 HTTP 或 HTTPS 站点地址');
  }
  return {
    name: 'city-preview-image',
    transformIndexHtml(html) { return html.replaceAll('%CITY_OG_IMAGE%', site.origin + '/og-image.jpg'); },
  };
}

/** 着色器写在模板字符串里，压缩器不会动其中的注释；构建时清空整行 // 注释，保留空行以免行号错位。 */
export function stripShaderComments() {
  const source = /\/src\/.+\.js$/;
  return { name: 'strip-shader-comments', apply: 'build', enforce: 'pre', transform(code, id) {
    if (!source.test(id.split('?')[0]) || !code.includes('`')) return null;
    return { code: code.replace(/^[ \t]*\/\/.*$/gm, ''), map: null };
  } };
}

const build = { target: 'es2022', chunkSizeWarningLimit: 1200 };
// 独立入口单独构建，保留城市首包的分块和预算。
export default defineConfig(({ mode }) => mode === 'arcade-play' ? {
  base: './', plugins: [stripShaderComments()],
  build: { ...build, emptyOutDir: false, manifest: '.vite/play-manifest.json', rollupOptions: { input: 'play.html' } },
} : ({ base: './', build: { ...build, manifest: true },
  plugins: [stripShaderComments(), cityPreviewImage(mode), venueAssetManifest(), recentSnapshotPlugin(createRecent({
    alchemyKey: loadEnv(mode, process.cwd(), 'ALCHEMY_API_KEY').ALCHEMY_API_KEY,
  })), transferIndexPlugin(() => {
    const loaded = loadEnv(mode, process.cwd(), '');
    const env = Object.fromEntries(Object.entries(loaded).filter(([key]) => key === 'ALCHEMY_API_KEY' || key.startsWith('INDEX_')));
    return { env };
  })],
}));
