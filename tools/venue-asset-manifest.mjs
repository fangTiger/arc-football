import { fixedFacilityGroup } from '../src/venue/fixed-facilities.js';

// 从最终分块取得带哈希的路径，只遍历静态依赖，保留交互功能的按需加载。
export function venueAssetManifest() {
  return {
    name: 'venue-asset-manifest',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        // 带哈希的分块在生产环境可直接复用，预览保持相同的缓存语义。
        const { pathname } = new URL(request.url, 'http://localhost');
        if (/^\/assets\/[^/]+-[\w-]{8}\.[\w]+$/.test(pathname)) {
          response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
        next();
      });
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const chunks = Object.values(bundle).filter(asset => asset.type === 'chunk');
        const bySource = source => chunks.find(chunk => chunk.facadeModuleId?.endsWith('/src/' + source)) ??
          chunks.find(chunk => chunk.isDynamicEntry && chunk.moduleIds.some(id => id.endsWith('/src/' + source)));
        function files(roots) {
          const paths = new Set();
          function visit(chunk) {
            if (!chunk || chunk.type !== 'chunk' || paths.has(chunk.fileName)) return;
            paths.add(chunk.fileName);
            for (const css of chunk.viteMetadata?.importedCss ?? []) paths.add(css);
            for (const asset of chunk.viteMetadata?.importedAssets ?? []) paths.add(asset);
            for (const dependency of chunk.imports) visit(bundle[dependency]);
          }
          for (const root of roots) visit(root);
          return paths;
        }
        const cityFiles = files([chunks.find(chunk => chunk.isEntry), bySource('scenes/city.js'),
          bySource('world/exteriors.js'), bySource('venue/newsstand/map-sample.js')]);
        const registry = bySource('venue/registry.js');
        const venues = {};
        for (const name of registry?.dynamicImports ?? []) {
          const entry = bundle[name];
          const id = (entry?.facadeModuleId ?? entry?.moduleIds.at(-1))?.match(/\/src\/venue\/([^/]+)\/index\.js$/)?.[1];
          if (!id || id === 'realism') continue; // 写实层进场后才按需下载，不预取
          const group = fixedFacilityGroup[id];
          const facilities = group && bySource('venue/fixed-facilities/' + group + '.js');
          venues[id] = [...files([entry, registry, facilities])].filter(file => !cityFiles.has(file));
        }
        this.emitFile({ type: 'asset', fileName: 'venue-assets.json', source: JSON.stringify(venues) });
        const xmas = [...files([bySource('season/xmas/index.js')])].filter(file => !cityFiles.has(file));
        this.emitFile({ type: 'asset', fileName: 'xmas-assets.json', source: JSON.stringify(xmas) });
      },
    },
  };
}
