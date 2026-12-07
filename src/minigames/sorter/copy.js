export const sorterName = { zh: '分拣邮差', en: 'Mail Sorter' };

const zh = {
  name: sorterName.zh, desk: '分拣台', type: '反应小游戏', wallet: '不需要钱包',
  pitch: '世界各地的真实刷卡信件涌进邮局，在它们掉下传送带前分进对应币种的邮袋。',
  score: '分数', best: '本会话最高分', time: '剩余时间', lives: '剩余命数', combo: '连击',
  pause: '暂停', paused: '已暂停', resume: '继续分拣', motion: '屏幕震动',
  restart: '再来一局', exit: '← 回到游戏厅', loading: '正在读取邮局信件…',
  howTo: '怎么玩', start: '开始分拣', backToPause: '返回暂停菜单', space: '空格',
  steps: [
    '看信上的邮戳币种。',
    '用 ← → 或 A/D 选同币种的邮袋，也可以直接点邮袋投递。',
    '按空格投递，赶在信走到传送带尽头之前。',
  ],
  guideRules: '90 秒 · 3 条命 · 连对加速加倍 · 金色信是刚刚发生的真实刷卡，分对双倍。',
  guideSource: '信件来自 Arc 主网邮局的真实刷卡记录。',
  current: '这封信 → ', bagSuffix: ' 袋', waiting: '等待下一封信', live: '金色实时信 · 双倍分',
  next: '下一封', choose: (arrow, bag) => '按 ' + arrow + ' 选 ' + bag, deliver: '按空格投递',
  practice: (n, total) => '练习 ' + n + '/' + total,
  practiceHint: bag => '按 ← → 选 ' + bag + ' 袋，再按空格',
  practiceUnavailable: '暂时没有足够的练习信件',
  scoring: '开始计分！', goldPoints: '（金色）',
  wrong: (actual, chosen) => '投错了：这是 ' + actual + ' 信，你投进了 ' + chosen + ' 袋',
  missed: (bag, practice) => bag + ' 信掉下了传送带' + (practice ? '' : ' · −1 命'), chain: n => n + ' 连击',
  timeUp: '分拣时间到', outOfLives: '本班次已结束', bestCombo: '最高连击', distribution: '分对的币种分布',
  empty: '没有真实信件。', noCorrect: '本局还没有分对的信件。',
  source: (n, m) => '本局信件来自 Arc 主网最近 ' + n + ' 分钟的真实刷卡记录（' + m + ' 封）。',
  range: (a, b) => '信件时间范围 ' + a + ' 至 ' + b,
  looped: '真实信件不足 30 封，按原币种比例循环回放。',
  repeated: '真实信件已全部用完，按原币种比例循环回放。',
  category: { pos: '刷卡', epos: '线上刷卡', atm: 'ATM', bank: '银行转账', push: '推送转账', ramp: '入金', other: '其他类型' },
  tier: { small: '小额', medium: '中额', large: '大额' },
  kind: { in: '入账', out: '出账' },
  bags: { EUR: 'EUR', USD: 'USD', GBP: 'GBP', SGD: 'SGD', other: '其他' },
};
const en = {
  name: sorterName.en, desk: 'SORTING DESK', type: 'Reflex game', wallet: 'No wallet needed',
  pitch: 'Real card payments from around the world pour in — sort each letter into the right currency bag before it falls off the belt.',
  score: 'Score', best: 'Session best', time: 'Time left', lives: 'Lives left', combo: 'Streak',
  pause: 'Pause', paused: 'Paused', resume: 'Resume sorting', motion: 'Screen shake',
  restart: 'Play again', exit: '← Back to the arcade', loading: 'Reading mail from the post office…',
  howTo: 'How to play', start: 'Start sorting', backToPause: 'Back to pause menu', space: 'Space',
  steps: [
    'Read the currency on the letter’s postmark.',
    'Use ← → or A/D to select the matching bag. You can also click a bag to deliver.',
    'Press Space to deliver before the letter reaches the end of the belt.',
  ],
  guideRules: '90 sec · 3 lives · Streaks boost speed and points · Gold letters are live card payments worth 2×.',
  guideSource: 'Letters come from real card payments at the Arc Mainnet post office.',
  current: 'This letter → ', bagSuffix: ' bag', waiting: 'Waiting for mail', live: 'Gold live letter · Double points',
  next: 'NEXT', choose: (arrow, bag) => 'Press ' + arrow + ' to select ' + bag, deliver: 'Press Space to deliver',
  practice: (n, total) => 'Practice ' + n + '/' + total,
  practiceHint: bag => 'Use ← → to select the ' + bag + ' bag, then press Space',
  practiceUnavailable: 'Too few practice letters',
  scoring: 'Start scoring!', goldPoints: ' (gold)',
  wrong: (actual, chosen) => 'Wrong bag: this was a ' + actual + ' letter, delivered to the ' + chosen + ' bag',
  missed: (bag, practice) => 'The ' + bag + ' letter fell off the belt' + (practice ? '' : ' · −1 life'), chain: n => n + ' in a row',
  timeUp: 'Time is up', outOfLives: 'Your shift is over', bestCombo: 'Best streak', distribution: 'Correctly sorted by currency',
  empty: 'No real letters.', noCorrect: 'No letters were sorted correctly this round.',
  source: (n, m) => 'Letters in this round come from real card payment records on Arc Mainnet from the past ' + n + ' min (' + m + ' letters).',
  range: (a, b) => 'Letter timestamps ' + a + ' to ' + b,
  looped: 'With fewer than 30 real letters, replay repeats them in their original currency proportions.',
  repeated: 'All real letters were used, so replay repeats them in their original currency proportions.',
  category: { pos: 'Card payment', epos: 'Online card payment', atm: 'ATM', bank: 'Bank transfer', push: 'Push transfer', ramp: 'On-ramp', other: 'Other type' },
  tier: { small: 'Small', medium: 'Medium', large: 'Large' },
  kind: { in: 'Incoming', out: 'Outgoing' },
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
    data({ real, sinceMs, untilMs, looped, replayCount = real }, startedAt) {
      if (!real) return [copy.empty];
      const minutes = Math.max(1, Math.ceil((Math.max(startedAt, untilMs) - sinceMs) / 60_000));
      const since = new Date(sinceMs), until = new Date(untilMs);
      const start = date.format(since) + ' ' + time.format(since);
      const end = (since.toDateString() === until.toDateString() ? '' : date.format(until) + ' ') + time.format(until);
      return [copy.source(number.format(minutes), number.format(real)),
        copy.range(start, end), ...(looped ? [replayCount < 30 ? copy.looped : copy.repeated] : [])];
    },
  };
}
