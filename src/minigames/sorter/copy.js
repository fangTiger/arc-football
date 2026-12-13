export const sorterName = { zh: '极速邮差', en: 'Mail Rush' };

const names = {
  zh: { player: '你', grinder: '卷王', hunter: '截胡王', camper: '老油条', racer: '飙车仔', uncle: '佛系大叔' },
  en: { player: 'You', grinder: 'Grinder', hunter: 'Interceptor', camper: 'Old Fox', racer: 'Speed Kid', uncle: 'Chill Uncle' },
};

export function courierName(name, lang) {
  return names[lang === 'zh' ? 'zh' : 'en'][name] ?? '—';
}

const zh = {
  name: sorterName.zh, best: '本会话最好名次', countdown: n => '收班倒计时 ' + n + ' 秒', tail: '车尾', dash: '冲刺',
  pause: '暂停', paused: '已暂停', resume: '继续', restart: '重新开始', retry: '再来一局（R）', exit: '回到游戏厅',
  loading: '正在读取邮局信件…', mute: '静音', unmute: '打开声音',
  controls: 'WASD / 方向键 / 鼠标开车 · 空格冲刺 · 同色信送进同色邮筒 · Esc 暂停',
  rules: '切别人车尾能抢分。收班铃一响，本班分最低的邮差下岗。',
  pickup: '去捡信', destination: bag => '去 ' + bag + ' 邮筒', next: (n, m) => '再捡 ' + n + ' 封到 ×' + m,
  gold: '金色信', rush: bag => '爆单！' + bag, final: '决赛 1v1', bellRush: '收班冲刺 ×1.5',
  liveLabel: (bag, edge = false) => (edge ? '实时 ' : '实时 · ') + bag,
  shift: n => '第 ' + n + ' 班 · ' + ['早班', '午市', '晚高峰', '通宵', '决赛 1v1'][n - 1],
  delivery({ count, score }) {
    const label = count >= 10 ? '十连送！' : count >= 6 ? '六连送！' : count >= 3 ? '三连送！' : '送到了！';
    return label + ' +' + score;
  },
  ranking: '本班排名', active: n => n + ' 车在场', driver: '邮差', points: '本班分', cutoff: '淘汰线',
  margin: '距保级', danger: '危', grudge: '仇人', out: '下岗', fired: '下岗！', win: '夺冠！',
  targeted: key => names.zh[key] + '盯上你了', eliminated: key => names.zh[key] + '下岗了',
  steal: score => '截胡 +' + score, revenge: '复仇！+50', clutch: '绝地保级',
  streak: n => n === 2 ? '双截' : n === 3 ? '三连截' : n + ' 连截',
  nearMiss: (shift, points) => '第 ' + shift + ' 班' + (points ? '只差 ' + points + ' 分保级。' : '同分，最后拼车尾和车号惜败。'),
  history: '每班名次', steals: '截胡', stolen: '被截', nemesis: '头号仇人', none: '没人截过你',
  place: n => '第 ' + n + ' 名',
  recap({ key, params: p }) {
    switch (key) {
      case 'chainLegend': return '每班都在前二，邮筒比你的闹钟还准。';
      case 'postalKing': return '最后整条街只剩你一个，邮路可以用你的名字了。';
      case 'revenge': return '反截了 ' + p.revenges + ' 次，你这车尾可不白借。';
      case 'scatter': return names.zh[p.nemesis] + '盯上了你的尾货。这趟车被同行截了 ' + p.stolen + ' 次。';
      case 'biggest': return '一趟塞进 ' + p.biggest + ' 封，邮筒今天也算吃饱了。';
      default: return '路认熟了，下趟先给邮筒开个张。';
    }
  },
  titles: { intern: '实习邮差', rider: '骑手', goldCourier: '金牌邮差', postalKing: '邮政之王', chainLegend: '链上邮神' },
  perks: { magnet: '扩大磁吸', tail: '加长车尾', dash: '冲刺快充', tonnage: '吨位 +3', keep: '撞散保信', parcel: '包裹加分' },
  stars: n => n + ' 星',
  empty: '没有真实信件。',
  source: (n, m) => '本局信件来自 Arc 主网最近 ' + n + ' 分钟的真实刷卡记录（' + m + ' 封）。',
  range: (a, b) => '信件时间范围 ' + a + ' 至 ' + b,
  looped: '真实信件不足 30 封，按原币种比例循环回放。',
  repeated: '真实信件已全部用完，按原币种比例循环回放。',
  bags: { EUR: 'EUR', USD: 'USD', GBP: 'GBP', SGD: 'SGD', other: '其他' },
};
const en = {
  name: sorterName.en, best: 'Session best place', countdown: n => 'Shift ends in ' + n + 's', tail: 'Slots', dash: 'Dash',
  pause: 'Pause', paused: 'Paused', resume: 'Resume', restart: 'Restart', retry: 'Play again (R)', exit: 'Back to the arcade',
  loading: 'Reading mail from the post office…', mute: 'Mute', unmute: 'Turn sound on',
  controls: 'WASD / arrows / mouse to drive · Space to dash · Match the mailbox color · Esc to pause',
  rules: 'Cut a rival’s tail to score. When the bell rings, the lowest scorer is out.',
  pickup: 'Pick up mail', destination: bag => 'Head to the ' + bag + ' mailbox',
  next: (n, m) => n + ' more ' + (n === 1 ? 'letter' : 'letters') + ' for ×' + m,
  gold: 'Gold mail', rush: bag => bag + ' mail rush!', final: 'Final 1v1', bellRush: 'Last call ×1.5',
  liveLabel: (bag, edge = false) => (edge ? 'Live ' : 'Live · ') + bag,
  shift: n => 'Shift ' + n + ' · ' + ['Morning', 'Lunch rush', 'Rush hour', 'Night shift', 'Final 1v1'][n - 1],
  delivery({ count, score }) {
    const label = count >= 10 ? 'Ten in one!' : count >= 6 ? 'Six in one!' : count >= 3 ? 'Triple delivery!' : 'Delivered!';
    return label + ' +' + score;
  },
  ranking: 'Shift standings', active: n => n + ' racing', driver: 'Courier', points: 'Pts', cutoff: 'Cut line',
  margin: 'Safety margin', danger: 'AT RISK', grudge: 'Rival', out: 'Out', fired: 'Clocked out!', win: 'Champion!',
  targeted: key => names.en[key] + ' is after you!', eliminated: key => names.en[key] + ' is out!',
  steal: score => 'Intercept +' + score, revenge: 'Payback! +50', clutch: 'Last-second save!',
  streak: n => n === 2 ? 'Double steal!' : n === 3 ? 'Triple steal!' : n + ' steals in a row!',
  nearMiss: (shift, points) => points ? 'Just ' + points + ' points short of safety in shift ' + shift + '.'
    : 'A tie in shift ' + shift + '. Tail length and car number broke it.',
  history: 'Place by shift', steals: 'Steals', stolen: 'Times robbed', nemesis: 'Top rival', none: 'Nobody got you',
  place: n => n + (['st', 'nd', 'rd'][n - 1] ?? 'th'),
  recap({ key, params: p }) {
    switch (key) {
      case 'chainLegend': return 'Top two every shift. Even the mailboxes could set their clocks by you.';
      case 'postalKing': return 'Last courier standing. They might as well name the route after you.';
      case 'revenge': return 'You got your own back ' + p.revenges + (p.revenges === 1 ? ' time.' : ' times.') + ' That tail charges late fees.';
      case 'scatter': return names.en[p.nemesis] + ' had an eye on your mail. Your tail got raided ' + p.stolen + (p.stolen === 1 ? ' time.' : ' times.');
      case 'biggest': return p.biggest + ' letters through the slot in one go. That mailbox ate well.';
      default: return 'Call it a scouting trip. Next shift, give a mailbox some business.';
    }
  },
  titles: { intern: 'Trainee Courier', rider: 'Rider', goldCourier: 'Gold Courier', postalKing: 'Postal Royalty', chainLegend: 'Onchain Mail Legend' },
  perks: { magnet: 'Mail magnet', tail: 'Longer tail', dash: 'Quick recharge', tonnage: 'Tonnage +3', keep: 'Keep more mail', parcel: 'Parcel bonus' },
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
    ...copy, courierName: name => courierName(name, lang), number: value => number.format(value),
    historyText(history, result) {
      const place = copy.place(history.at(-1));
      const last = result === 'champion' ? (chinese ? '夺冠' : 'Champion')
        : (chinese ? place + '下岗' : 'out in ' + place);
      return [...history.slice(0, -1), last].join(' → ');
    },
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
