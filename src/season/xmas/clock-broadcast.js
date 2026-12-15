import { adventSundays, localDay, seasonPhase, seasonWindow } from '../calendar.js';
import { lang } from '../../i18n.js';

export function festiveBroadcast({ place, kind, p, sample, prefix, pick, value, number, compact, formatFxRate, route, phase }) {
  if (sample?.incremental && place === 'post') {
    return prefix + pick(`${number(sample.count)} 笔新邮局活动 · 节日贺卡`, `${number(sample.count)} new postal events · Holiday cards`) +
      (compact ? '' : pick('（抽样）', ' (sampled)'));
  }
  if (sample && place === 'bazaar') {
    const market = prefix ? pick('圣诞市集 · ', 'Christmas Market · ') : '';
    const n = number(sample.count);
    return market + (sample.incremental ? pick(`${n} 笔新成交（抽样）`, `${n} new trades (sampled)`)
      : pick(`近 ${number(sample.blocks)} 块 ${n} 笔成交（抽样）`, `${n} trades in ${number(sample.blocks)} blocks (sampled)`));
  }
  if (sample) return;
  switch (kind) {
    case 'usdc.transfer':
    case 'eurc.transfer':
    case 'whale': return prefix + pick(`一笔 ${value()} 转账`, `A ${value()} transfer`) +
      (kind === 'whale' ? pick(' · 雪橇掠过', ' · Sleigh overhead') : '');
    case 'mint': return prefix + pick(`新铸 ${value()} · 节日金币`, `Minted ${value()} · Holiday coins`);
    case 'burn': return prefix + pick(`销毁 ${value()} · 造币厂原木`, `Burned ${value()} · Mint log`);
    case 'bridge': return prefix + pick(p.direction === 'in' ? '回家过节 · ' : '出门探亲 · ',
      p.direction === 'in' ? 'Home for the holidays · ' : 'Off to visit · ') + route() + ' ' + value();
    case 'fx.settle': {
      const id = p.tradeIds?.at(-1);
      return prefix + pick('明信片成交', 'Postcard trade') + (id == null ? '' : ' #' + number(id)) + ' · ' + formatFxRate(p.rate);
    }
    case 'x402': return prefix + pick(`一笔 ${value()} 自动付款 · 热可可`, `A ${value()} micropayment · Hot cocoa`);
    case 'vault':
      if (p.type === 'deposit' && p.usdc) {
        const sum = number(Number(p.value) / 1e6) + ' USDC';
        return prefix + pick(`存入 ${sum} · 节日袋`, `Deposited ${sum} · Holiday sack`);
      }
      break;
    case 'goal': return prefix + (phase === 'boxing-day' ? pick('节礼日进球', 'Boxing Day goal') : pick('雪中进球', 'Goal in the snow')) + (p.score ? ' · ' + p.score.join('–') : '');
    case 'record.volume': return prefix + pick('观测期单分钟转账纪录 · ', 'Observed one-minute transfer record · ') + value();
  }
}

const messages = {
  solstice: ['最长的夜，Arc 继续出块。', 'The longest night of the year. Arc keeps producing blocks.'],
  'christmas-eve': ['平安夜，钟楼将在本地午夜鸣钟。', 'Christmas Eve. The clock tower rings at local midnight.'],
  christmas: ['圣诞快乐。', 'Merry Christmas.'],
  'boxing-day': ['节礼日，向出块的守夜人致意。', 'Boxing Day. Thank you to the validators on the night shift.'],
  'new-years-eve': ['跨年夜，午夜在各时区接力。', 'New Year’s Eve. Midnight passes from time zone to time zone.'],
  'new-years-day': ['新年快乐。', 'Happy New Year.'],
  'twelfth-night': ['节日第十二夜。', 'Twelfth Night.'],
};

export function createClockBroadcast(broadcast) {
  const greeting = document.createElement('span');
  greeting.className = 'xmas-stage-greeting';
  greeting.setAttribute('aria-live', 'polite');
  greeting.hidden = true;
  broadcast.root.append(greeting);
  let phase, stage, featured, newYear, until, next = 0, year, sundays;
  broadcast.season(entry => festiveBroadcast({ ...entry, phase }));
  function paint() {
    const selected = featured ?? (phase === 'new-years-day' ? newYear : undefined) ?? stage;
    greeting.hidden = !selected;
    const text = selected ? selected[lang() === 'zh' ? 0 : 1] + ' · Night City' : '';
    if (greeting.textContent !== text) greeting.textContent = text;
  }
  broadcast.greeting = (kind, { city, block, year }) => {
    if (kind === 'relay') {
      featured = [city[0] + '迎来午夜。', 'Midnight in ' + city[1] + '.'];
      until = performance.now() + 20_000;
    } else {
      newYear = [`新年快乐。区块 #${block} 为 Arc 开启 ${year} 年。`,
        `Happy New Year. Block #${block} opened ${year} on Arc.`];
    }
    paint();
  };
  return {
    update(now, date) {
      if (now < next) return;
      next = now + 1000;
      if (featured && now >= until) featured = undefined;
      const season = seasonWindow(date).year;
      if (year !== undefined && season !== year) newYear = undefined;
      if (season !== year) { year = season; sundays = adventSundays(year).map(localDay); }
      phase = seasonPhase(date);
      const nth = sundays.indexOf(localDay(date));
      stage = nth >= 0 ? [`第 ${nth + 1} 支降临烛点亮。`, `Advent candle ${nth + 1} is lit.`]
        : phase === 'christmas-eve' && date.getHours() >= 18
          ? ['平安夜，午夜《静夜》即将到来。', 'Christmas Eve. Silent Night is coming at midnight.']
          : messages[phase];
      paint();
    },
    localize: paint,
    dispose() {
      greeting.remove();
      delete broadcast.greeting;
      broadcast.season(undefined);
    },
  };
}
