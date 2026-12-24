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
  sea: { from: 9.9, to: 15.4, fov: 46, path: cameraPath([[720, 100, -2500], [640, 88, -2340]], [[690, 265, -900], [650, 285, -900]], 'out') },
  // 长焦压缩：体育场在前，冷色烟花在对岸上空。
  stadium: { from: 15, to: 19.7, fov: 31, path: cameraPath([[40, 120, 860], [110, 140, 760]], [[590, 215, -1330], [610, 225, -1330]], 'linear') },
  // 贴着岸线仰拍，彗星扇面从头顶甩过。
  shore: { from: 19.3, to: 24.95, fov: 64, path: cameraPath([[640, 34, -930], [800, 46, -960]], [[790, 250, -1330], [830, 275, -1330]], 'linear') },
  // 第二乐段：圣诞树在前，整条海岸线齐放。
  tree: { from: 24.65, to: 30, fov: 46, path: cameraPath([[336, 146, 40], [318, 168, -40]], [[740, 235, -1330], [760, 238, -1330]], 'linear') },
  // 停一拍，总爆发。
  burst: { from: 29.6, to: 35, fov: 56, path: cameraPath([[600, 70, -2420], [690, 60, -2230]], [[760, 300, -1330], [770, 345, -1330]], 'smooth') },
  // 冲到烟花底下。
  under: { from: 34.7, to: 37.4, fov: 66, path: cameraPath([[900, 24, -1900], [860, 30, -1800]], [[780, 360, -1330], [780, 380, -1330]], 'linear') },
  // 收尾长和弦：金色垂柳铺满海面，天幕亮起 2027。
  finale: { from: 37.15, to: 43.2, fov: 54, path: cameraPath([[720, 64, -2290], [735, 84, -2400]], [[748, 262, -1330], [748, 262, -1330]], 'out') },
};
