// 首屏时在后台绘制路面图集，与主线程搭建城市同时进行。
import { paintAtlas } from './road-atlas.js';

onmessage = ({ data: layout }) => {
  const data = paintAtlas(layout, new OffscreenCanvas(1, 1));
  postMessage(data, [data.buffer]);
};
