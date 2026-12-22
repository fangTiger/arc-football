// 跨年短片分镜：片内 0 秒对应本地 23:59:50，零点落在第 10 秒。
import { cameraPath } from '../xmas/engine.mjs';
import { buildSchedule } from './fireworks.mjs';

export const MIDNIGHT = 10;
export const barges = [[420, 0, -1330], [825, 0, -1330], [1180, 0, -1330]];
export const schedule = { shells: buildSchedule(barges), water: { shore: -1010, island: [-380, -2850, 1500, 480] } };

export const shots = {
  // 倒数 10→7：城市全景，体育场、圣诞树和对岸同框。
  city: { from: 0, to: 3.7, fov: 42, path: cameraPath([[170, 470, 1080], [300, 400, 830]], [[400, 110, -900], [430, 110, -900]], 'linear') },
  // 倒数 7→0：钟楼整分表盘和降球。
  clock: { from: 3.3, to: 10.2, fov: 34, path: cameraPath([[-60, 122, 880], [-128, 112, 822]], [[-150, 92, 700], [-150, 100, 700]], 'smooth') },
  // 零点：从海面回望城市，第一排烟花齐开。
  sea: { from: 9.9, to: 14.7, fov: 46, path: cameraPath([[720, 100, -2500], [640, 88, -2360]], [[690, 265, -900], [650, 280, -900]], 'out') },
  // 城市上空看对岸，圣诞树在前景。
  tree: { from: 14.2, to: 17.7, fov: 42, path: cameraPath([[250, 420, 520], [360, 360, 330]], [[740, 230, -1330], [760, 250, -1330]], 'linear') },
  // 尾声：金色垂柳铺满海面，留给 2027 字卡。
  finale: { from: 17.2, to: 22.6, fov: 48, path: cameraPath([[330, 80, -2500], [430, 108, -2440]], [[610, 270, -900], [640, 275, -900]], 'out') },
};
