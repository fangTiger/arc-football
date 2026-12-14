// 预览本分支构建，API 请求直接使用线上只读数据。
import { preview } from 'vite';
import { root } from './common.mjs';

const upstream = 'https://nightcity.captain-dock.xyz';
const server = await preview({
  root, configFile: false,
  preview: {
    host: '127.0.0.1', port: 8960, strictPort: true,
    proxy: { '^/api(?:/|$)': { target: upstream, changeOrigin: true } },
  },
});
console.log('宣传录制预览 http://127.0.0.1:8960');
for (const signal of ['SIGINT', 'SIGTERM', 'SIGALRM']) {
  process.once(signal, () => server.httpServer.close(() => process.exit(0)));
}
