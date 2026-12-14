// 半屏面板出现前收起标签。开场标签在第一句旁白前收起。
const labelOverrides = {
  S1: { bars: 1, y: 172 },
  S3: { bars: 1, y: 172 },
  S8: { bars: 1, y: 172 },
};

export function labelLayout(id, duration, barSeconds) {
  if (id === 'S9') return null;
  const { bars = 2, y = 172 } = labelOverrides[id] ?? {};
  return { x: id.startsWith('S6:') ? 350 : 28, y, until: Math.min(duration, bars * barSeconds) };
}

export function subtitleY(id, time, endCardStart) {
  if (id === 'S9' && time >= endCardStart) return 844;
  if (id === 'S7') return 792;
  return 924;
}
