export const sorterName = { zh: '极速邮差', en: 'Mail Rush' };

const names = {
  zh: { player: '你', grinder: '卷王', hunter: '截胡王', camper: '老油条', racer: '飙车仔', uncle: '佛系大叔', nightOwl: '夜猫子', hothead: '愣头青' },
  en: { player: 'You', grinder: 'Grinder', hunter: 'Interceptor', camper: 'Old Fox', racer: 'Speed Kid', uncle: 'Chill Uncle', nightOwl: 'Night Owl', hothead: 'Hothead' },
};

export function courierName(name, lang) {
  return names[lang === 'zh' ? 'zh' : 'en'][name] ?? '—';
}

const zh = {
  name: sorterName.zh, time: '剩余时间', banked: '已存分', tail: '车尾', boost: '加速', burning: '烧信中', drift: '漂移',
  tiers: ['待蓄力', '蓝 · I', '橙 · II', '紫 · III'], charging: '蓄力中', boostSeconds: n => n + ' 秒',
  pause: '暂停', paused: '已暂停', resume: '继续', restart: '重新开始', retry: '再来一局（R）', exit: '回到游戏厅',
  loading: '正在读取邮局信件…', mute: '静音', unmute: '打开声音', lessMotion: '减少动态效果',
  controls: 'WASD / 方向键 / 鼠标指向开车 · 按住空格 / 左键加速 · 按住 Shift / 右键转弯漂移 · Esc 暂停',
  rules: '捡信变长 · 别撞别人车尾 · 引别人撞你 · 进邮筒存分',
  help: '加速条能撑 3 秒，用完再踩，每 0.25 秒烧一封信。转弯时按住漂移，看到火花就能松手提速，紫火的免费加速能持续 1.4 秒。停在任意邮筒圈内连续送信，40 封一单可达 ×3，热门邮筒再翻倍。',
  gold: '金色信', hotLabel: '热门邮筒 ×2', previewLabel: '下个热门邮筒', recoveryLabel: '你的散落信',
  hotChange: spot => spot + ' 号邮筒翻倍！', hotSoon: spot => '5 秒后 · ' + spot + ' 号邮筒翻倍',
  bellRush: '收工冲刺 ×1.5', burst: bag => '爆单！' + bag + ' 来信', audit: (key, n) => '查岗！' + names.zh[key] + ' 掉了 ' + n + ' 封',
  liveLabel: (bag, edge = false) => (edge ? '实时 ' : '实时 · ') + bag,
  kill: key => '击翻 ' + names.zh[key] + '！', crash: (key, n) => '被 ' + names.zh[key] + ' 截了 · 掉了 ' + n + ' 封',
  respawn: (seconds, n) => seconds + ' 秒后重生 · 地上还剩你的 ' + n + ' 封',
  targeted: key => names.zh[key] + '在截你', rankUp: n => '↑ 第 ' + n + ' 名',
  ranking: '实时排名', active: n => n + ' 车同场', driver: '邮差', points: '已存分',
  receiving: '正在送信', delivered: '已送达', letters: n => n + ' 封', hotOrder: '热门 ×2',
  settlement: '收工结算', kills: '击翻', crashes: '翻车', longest: '最长长龙', biggest: '最大一单',
  nemesis: '头号仇人', none: '没人截过你', best: '本会话最好名次', pointsUnit: n => n + ' 分',
  lead: n => '领先第 2 名 ' + n + ' 分',
  behind: (rank, n) => '离第 ' + rank + ' 名还差 ' + n + ' 分',
  close: (seconds, lost, rival) => '差一点 · 第 ' + seconds + ' 秒那次翻车掉了 ' + lost + ' 封，不然能超过' + rival,
  place: n => '第 ' + n + ' 名',
  recap({ key, params: p }) {
    switch (key) {
      case 'chainLegend': return '三分钟车轮朝下，收工还坐头把交椅。';
      case 'postalKing': return '信撒过，车翻过，头名还是你拿走。';
      case 'scatter': return names.zh[p.nemesis] + '一打方向，你就给全街发了回快递。';
      case 'biggest': return '一口气投了 ' + p.biggest + ' 封，邮筒都要松裤腰带了。';
      default: return '街口都认熟了，下回记得带邮筒一起发财。';
    }
  },
  titles: { intern: '实习邮差', rider: '熟路骑手', goldCourier: '金牌邮差', postalKing: '邮政之王', chainLegend: '长龙邮神' },
  stars: n => n + ' 星',
  empty: '没有真实信件。',
  source: (n, m) => '本局信件来自 Arc 主网最近 ' + n + ' 分钟的真实刷卡记录（' + m + ' 封）。',
  range: (a, b) => '信件时间范围 ' + a + ' 至 ' + b,
  looped: '真实信件不足 30 封，按原币种比例循环回放。',
  repeated: '真实信件已全部用完，按原币种比例循环回放。',
  bags: { EUR: 'EUR', USD: 'USD', GBP: 'GBP', SGD: 'SGD', other: '其他' },
};
const en = {
  name: sorterName.en, time: 'Time left', banked: 'Banked', tail: 'Tail', boost: 'Boost', burning: 'Burning mail', drift: 'Drift',
  tiers: ['Ready', 'Blue · I', 'Amber · II', 'Violet · III'], charging: 'Charging', boostSeconds: n => n + ' s',
  pause: 'Pause', paused: 'Paused', resume: 'Resume', restart: 'Restart', retry: 'Play again (R)', exit: 'Back to the arcade',
  loading: 'Reading mail from the post office…', mute: 'Mute', unmute: 'Turn sound on', lessMotion: 'Reduce motion',
  controls: 'WASD / arrows / point mouse to steer · Hold Space / left click to boost · Hold Shift / right click while turning to drift · Esc to pause',
  rules: 'Collect mail to grow your tail · Dodge rival tails · Lure rivals into yours · Bank mail at a mailbox',
  help: 'Boost lasts 3 seconds. Keep holding with an empty gauge to burn one letter every 0.25 seconds. Drift through a turn and release on sparks for a free boost. Violet lasts longest. Stay in any mailbox circle to deliver. A batch of 40 earns ×3, doubled again at the hot mailbox.',
  gold: 'Gold mail', hotLabel: 'Hot mailbox ×2', previewLabel: 'Next hot mailbox', recoveryLabel: 'Your dropped mail',
  hotChange: spot => 'Mailbox ' + spot + ' pays double!', hotSoon: spot => 'In 5s · Mailbox ' + spot + ' pays double',
  bellRush: 'Closing rush ×1.5', burst: bag => bag + ' mail rush!', audit: (key, n) => 'Spot check! ' + names.en[key] + ' lost ' + n,
  liveLabel: (bag, edge = false) => (edge ? 'Live ' : 'Live · ') + bag,
  kill: key => names.en[key] + ' wiped out!', crash: (key, n) => names.en[key] + ' cut you off · ' + n + ' lost',
  respawn: (seconds, n) => 'Respawn in ' + seconds + 's · ' + n + ' of yours on the road',
  targeted: key => names.en[key] + ' is cutting you off', rankUp: n => '↑ #' + n,
  ranking: 'Live standings', active: n => n + ' racing', driver: 'Courier', points: 'Banked',
  receiving: 'Delivering', delivered: 'Delivered', letters: n => n + (n === 1 ? ' letter' : ' letters'), hotOrder: 'Hot ×2',
  settlement: 'End of run', kills: 'Knockouts', crashes: 'Wipeouts', longest: 'Longest tail', biggest: 'Biggest delivery',
  nemesis: 'Top rival', none: 'Nobody got you', best: 'Session best place', pointsUnit: n => n + ' pts',
  lead: n => 'Won by ' + n + (n === 1 ? ' point' : ' points'),
  behind: (rank, n) => n + (n === 1 ? ' point' : ' points') + ' behind ' + en.place(rank),
  close: (seconds, lost, rival) => 'Photo finish · You lost ' + en.letters(lost) + ' in the wipeout at ' + seconds + 's. You could have passed ' + rival + '.',
  place: n => n + (['st', 'nd', 'rd'][n - 1] ?? 'th'),
  recap({ key, params: p }) {
    switch (key) {
      case 'chainLegend': return 'First place, three minutes, all wheels still pointing down.';
      case 'postalKing': return 'You left letters all over town and still took first. That’s service.';
      case 'scatter': return names.en[p.nemesis] + ' took a turn. Suddenly the whole block had mail.';
      case 'biggest': return p.biggest + ' letters in one gulp. That mailbox skipped dinner.';
      default: return 'Scenic route today. Next time, take the mailboxes some business.';
    }
  },
  titles: { intern: 'Trainee Courier', rider: 'Street Rider', goldCourier: 'Gold Courier', postalKing: 'Postal Royalty', chainLegend: 'Tail Legend' },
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
    nearMiss({ place, nearMiss, worstCrash, neighbor }) {
      if (place === 1) return copy.lead(nearMiss);
      if (worstCrash?.letters > 0 && nearMiss <= worstCrash.letters * 10) {
        return copy.close(Math.round(worstCrash.time), worstCrash.letters, courierName(neighbor, lang));
      }
      return copy.behind(place - 1, nearMiss);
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
