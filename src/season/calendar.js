// 本地历日使用 Date 的日历进位，跨夏令时也保持在本地午夜。
export function adventSundays(year) {
  const first = new Date(year, 10, 27);
  return Array.from({ length: 4 }, (_, week) =>
    new Date(year, 10, 27 + (7 - first.getDay()) % 7 + week * 7));
}

export function localDay(date) {
  const two = value => String(value).padStart(2, '0');
  return date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate());
}

export function seasonWindow(date) {
  const year = date.getFullYear() - Number(date.getMonth() === 0 && date.getDate() < 7);
  return { year, start: adventSundays(year)[0], end: new Date(year + 1, 0, 7) };
}

export function twelfthDay(date) {
  const month = date.getMonth(), day = date.getDate();
  if (month === 11 && day >= 25) return day - 24;
  if (month === 0 && day <= 5) return day + 7;
  return 0;
}

export function newYearRelay(date) {
  const year = date.getUTCFullYear() - Number(date.getUTCMonth() === 0);
  return date >= Date.UTC(year, 11, 31, 10) && date < Date.UTC(year + 1, 0, 1, 12);
}

export function seasonPhase(date) {
  const { start, end } = seasonWindow(date);
  if (!(date >= start && date < end)) return 'off';
  const day = date.getDate();
  if (date.getMonth() === 0) {
    if (day === 1) return 'new-years-day';
    if (day === 5) return 'twelfth-night';
    if (day === 6) return 'epiphany';
  }
  if (date.getMonth() === 11) {
    if (day === 21) return 'solstice';
    if (day === 24) return 'christmas-eve';
    if (day === 25) return 'christmas';
    if (day === 26) return 'boxing-day';
    if (day === 31) return 'new-years-eve';
  }
  return twelfthDay(date) ? 'twelve-days' : 'advent';
}

export function adventDoor(date) {
  if (seasonPhase(date) === 'off' || date.getMonth() === 10) return 0;
  return date.getMonth() === 11 ? Math.min(24, date.getDate()) : 24;
}
