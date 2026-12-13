export const sorterName = { zh: '极速邮差', en: 'Mail Rush' };

const zh = {
  name: sorterName.zh, score: '本局得分', best: '本会话最高分', time: '剩余时间', tail: '长龙格数', dash: '冲刺',
  pause: '暂停', paused: '已暂停', resume: '继续', restart: '重新开始', retry: '再来一局（R）', exit: '回到游戏厅',
  loading: '正在读取邮局信件…', mute: '静音', unmute: '打开声音',
  controls: 'WASD / 方向键 / 鼠标开车 · 空格冲刺 · 同色信送进同色邮筒',
  pickup: '去捡信', destination: bag => '去 ' + bag + ' 邮筒', next: (n, m) => '再捡 ' + n + ' 封到 ×' + m,
  lastBus: '末班车', gold: '金色信', rush: bag => '爆单！' + bag,
  liveLabel: (bag, edge = false) => (edge ? '实时 ' : '实时 · ') + bag,
  shift: n => '第 ' + n + ' 班 · ' + (['早班', '午市', '晚高峰', '通宵'][n - 1] ?? '加班 ' + (n - 4)),
  delivery({ count, score, clockGain }) {
    const label = count >= 10 ? '十连送！' : count >= 6 ? '六连送！' : count >= 3 ? '三连送！' : '送到了！';
    return label + ' +' + score + ' · +' + clockGain.toFixed(1) + ' 秒';
  },
  timeUp: '收班了', survived: '出车时长', reached: '到达班次', biggest: '最大一单',
  batch: (count, score) => count + ' 封 · ' + score + ' 分',
  nextTitle: (points, title) => '再拿 ' + points + ' 分就是' + title + '。',
  toBest: points => '离最高分还差 ' + points + ' 分。', voided: n => '车上 ' + n + ' 封没送到。',
  recap({ key, params }) {
    switch (key) {
      case 'voided': return '铃响了，车尾那 ' + params.voided + ' 封只好一起下班。';
      case 'scatter': return '同行一碰，' + params.lost + ' 封信当街改了配送员。';
      case 'biggest': return '一趟塞进 ' + params.biggest + ' 封，邮筒今天也算吃饱了。';
      default: return '街区认熟了，下趟先给邮筒开张。';
    }
  },
  titles: { intern: '实习邮差', rider: '骑手', goldCourier: '金牌邮差', postalKing: '邮政之王', chainLegend: '链上邮神' },
  perks: { magnet: '扩大磁吸', tail: '加长车尾', dash: '冲刺快充', time: '多续点钟', keep: '撞散保信', parcel: '包裹加分' },
  stars: n => n + ' 星',
  empty: '没有真实信件。',
  source: (n, m) => '本局信件来自 Arc 主网最近 ' + n + ' 分钟的真实刷卡记录（' + m + ' 封）。',
  range: (a, b) => '信件时间范围 ' + a + ' 至 ' + b,
  looped: '真实信件不足 30 封，按原币种比例循环回放。',
  repeated: '真实信件已全部用完，按原币种比例循环回放。',
  bags: { EUR: 'EUR', USD: 'USD', GBP: 'GBP', SGD: 'SGD', other: '其他' },
};
const en = {
  name: sorterName.en, score: 'Final score', best: 'Session best', time: 'Time left', tail: 'Tail slots', dash: 'Dash',
  pause: 'Pause', paused: 'Paused', resume: 'Resume', restart: 'Restart', retry: 'Play again (R)', exit: 'Back to the arcade',
  loading: 'Reading mail from the post office…', mute: 'Mute', unmute: 'Turn sound on',
  controls: 'WASD / arrows / mouse to drive · Space to dash · Match the mail to the mailbox color',
  pickup: 'Pick up mail', destination: bag => 'Head to the ' + bag + ' mailbox',
  next: (n, m) => n + ' more ' + (n === 1 ? 'letter' : 'letters') + ' for ×' + m,
  lastBus: 'Last run', gold: 'Gold mail', rush: bag => bag + ' mail rush!',
  liveLabel: (bag, edge = false) => (edge ? 'Live ' : 'Live · ') + bag,
  shift: n => 'Shift ' + n + ' · ' + (['Morning', 'Lunch rush', 'Rush hour', 'Night shift'][n - 1] ?? 'Overtime ' + (n - 4)),
  delivery({ count, score, clockGain }) {
    const label = count >= 10 ? 'Ten in one!' : count >= 6 ? 'Six in one!' : count >= 3 ? 'Triple delivery!' : 'Delivered!';
    return label + ' +' + score + ' · +' + clockGain.toFixed(1) + ' s';
  },
  timeUp: 'Clocked out', survived: 'Time on the road', reached: 'Shift reached', biggest: 'Biggest delivery',
  batch: (n, score) => n + (n === 1 ? ' letter' : ' letters') + ' · ' + score + ' pts',
  nextTitle: (points, title) => points + ' more points to make ' + title + '.',
  toBest: points => points + ' points short of your best.', voided: n => n + (n === 1 ? ' letter was' : ' letters were') + ' still on board.',
  recap({ key, params }) {
    switch (key) {
      case 'voided': return 'Clocked out with company. Your last ' + params.voided + (params.voided === 1 ? ' letter rode' : ' letters rode') + ' home with you.';
      case 'scatter': return 'One bump and ' + params.lost + (params.lost === 1 ? ' letter was' : ' letters were') + ' looking for a new driver.';
      case 'biggest': return 'You squeezed ' + params.biggest + (params.biggest === 1 ? ' letter' : ' letters') + ' through that slot in one go. The mailbox thanks you.';
      default: return 'Call that one a scouting trip. The mailbox can wait until tomorrow.';
    }
  },
  titles: { intern: 'Trainee Courier', rider: 'Rider', goldCourier: 'Gold Courier', postalKing: 'Postal Royalty', chainLegend: 'Onchain Mail Legend' },
  perks: { magnet: 'Mail magnet', tail: 'Longer tail', dash: 'Quick recharge', time: 'Extra time', keep: 'Hold on tight', parcel: 'Parcel bonus' },
  stars: n => n + (n === 1 ? ' star' : ' stars'),
  empty: 'No real letters.',
  source: (n, m) => 'Letters in this round come from real card payment records on Arc Mainnet from the past ' + n + ' min (' + m + ' letters).',
  range: (a, b) => 'Letter timestamps ' + a + ' to ' + b,
  looped: 'With fewer than 30 real letters, replay repeats them in their original currency proportions.',
  repeated: 'All real letters were used, so replay repeats them in their original currency proportions.',
  bags: { ...zh.bags, other: 'Other' },
};
export function sorterCopy(lang) {
  const chinese = lang === 'zh';
  const locale = chinese ? 'zh-CN' : 'en-GB';
  const number = new Intl.NumberFormat(locale, { useGrouping: 'always' });
  const date = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const copy = chinese ? zh : en;
  return {
    ...copy, number: value => number.format(value),
    data({ real, sinceMs, untilMs, looped, replayCount = real, sample = replayCount }, startedAt) {
      if (!real) return [copy.empty];
      const minutes = Math.max(1, Math.ceil((Math.max(startedAt, untilMs) - sinceMs) / 60_000));
      const since = new Date(sinceMs), until = new Date(untilMs);
      const start = date.format(since) + ' ' + time.format(since);
      const end = (since.toDateString() === until.toDateString() ? '' : date.format(until) + ' ') + time.format(until);
      return [copy.source(number.format(minutes), number.format(real)),
        copy.range(start, end), ...(looped ? [sample < 30 ? copy.looped : copy.repeated] : [])];
    },
  };
}
