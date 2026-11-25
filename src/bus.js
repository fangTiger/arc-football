// 极简事件总线：数据层 → 比赛引擎 → 渲染/UI 单向流动
const map = new Map();
export const bus = {
  on(type, fn) { if (!map.has(type)) map.set(type, new Set()); map.get(type).add(fn); return () => map.get(type).delete(fn); },
  emit(type, payload) { for (const fn of map.get(type) ?? []) { try { fn(payload); } catch (e) { console.error(`事件处理出错：${type}`, e); } } },
};
