// 查地址等大面板出现前收起标签。
const shortLabels = new Set(['S1', 'S3', 'S9:venue', 'S9:search']);

export function labelLayout(id, duration, barSeconds) {
  if (id === 'S10' || id.startsWith('C0:')) return null;
  const short = shortLabels.has(id);
  return {
    x: id.startsWith('S6:') || id === 'S9:venue' ? 350 : 28,
    y: 172,
    until: Math.min(duration, (short ? 1 : 2) * barSeconds),
  };
}

export function subtitleY(id, time, endCardStart) {
  if (id === 'S10' && time >= endCardStart) return 844;
  if (id === 'S5' || id === 'S10') return 818;
  if (id === 'S7:cinema' || id === 'S7:after') return 766;
  if (id === 'S8') return 776;
  return 905;
}

export function matteWindow(cut, segments, endAt) {
  if (!cut.cinematic) return null;
  const sequence = segments.filter(segment => segment.cinematic === cut.cinematic);
  const tail = sequence.at(-1);
  const end = tail.start + tail.duration;
  return {
    start: sequence[0].start - cut.start,
    end: (cut.id === 'S10' ? Math.min(end, endAt + .5) : end) - cut.start,
  };
}
