import { fps } from './common.mjs';

export function cutSlices(cut, entry) {
  const duration = cut.duration - (cut.blackTail ?? 0);
  const slices = (entry.slices ?? [{ at: entry.in ?? 0, duration, speed: entry.speed }]).map(slice => ({
    at: slice.at, duration: slice.duration, speed: slice.speed ?? 1,
    ...(slice.take && { take: slice.take }), ...(slice.source && { source: slice.source }),
  }));
  const onFrame = value => Math.abs(value * fps - Math.round(value * fps)) < 1e-5;
  if (slices.some(slice => !Number.isFinite(slice.at) || slice.at < 0 || !Number.isFinite(slice.speed) ||
      slice.speed <= 0 || !(slice.duration > 0) || !onFrame(slice.duration))) {
    throw new Error(cut.id + ' 剪辑分片的入点、速度或帧数无效');
  }
  if (Math.abs(slices.reduce((sum, slice) => sum + slice.duration, 0) - duration) > 1e-5) {
    throw new Error(cut.id + ' 剪辑分片总长度与节拍表不符');
  }
  return slices;
}

export function sourceFrame(slices, time) {
  for (const slice of slices) {
    if (time < slice.duration) return { slice, at: slice.at + time * slice.speed };
    time -= slice.duration;
  }
  throw new Error('剪辑时间超出素材分片');
}

export function editTime(slices, at) {
  let time = 0;
  for (const slice of slices) {
    const local = (at - slice.at) / slice.speed;
    if (local >= 0 && local < slice.duration) return time + local;
    time += slice.duration;
  }
  return null;
}
