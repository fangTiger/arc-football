// 球场轮询入口，查询和广播由城市总线统一处理。
import { createCityBus } from '../city/bus.js';

export function createFeed(net, city = createCityBus(net)) {
  const { start, stop, poll, status, state } = city;
  return { start() { start(); }, stop, poll, status, state };
}
