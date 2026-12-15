import { twelfthDay } from '../../calendar.js';
import { extendLessons } from './eve-guide.js';
import { lang } from '../../../i18n.js';
import { canReplay, canTakeDown, checklist, doors, locked, opened, ready } from './state.js';
import { heirlooms } from './data/heirlooms.js';
import { drawHeirloom } from './tree/ornaments.js';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const button = (id, text, extra = '') => '<button type="button" data-house="' + id + '" ' + extra + '>' + text + '</button>';
const selected = value => 'aria-pressed="' + !!value + '"';
export const lessons = ['lights', 'box', 'top', 'power'];
const titles = {
  lights: ['String the lights', '挂灯串'], box: ['Heirloom box', '传家饰品盒'],
  top: ['Place the topper', '放顶星'], power: ['Light the tree', '点亮圣诞树'],
};
const steps = {
  lights: [['Hold on the tree','按住树身'], ['Move slowly up','缓缓向上移动'], ['Follow the gold spiral','跟着金色带绕到顶']],
  box: [['Choose a date','点开一格'], ['Peel back two layers','揭开两层纸巾'], ['Drag onto a branch','拖到树枝上']],
  top: [['Choose a topper','挑一件顶饰'], ['Hold Space to rise','按住空格升高'], ['Aim and release','对准树尖，松开']],
  power: [['Tap 3, 2, 1','点按倒数'], ['Drag the plug across','拖动插头到插座'], ['Find the tilted bulb','找出歪掉的灯泡']],
};
const drawings = {
  lights: ['M15 34V14a4 4 0 0 1 8 0v10l12 3v9l-5 6H18L8 31q-1-7 7-2 M12 10a8 8 0 0 1 15 0','M24 39V7m-9 10 9-10 9 10M9 40h30','M24 4 6 39h36ZM13 25l17-5M10 34l25-6'],
  box: ['M6 10h36v30H6ZM6 19h36M18 19v21m12-21v21M6 29h36M14 6v8m20-8v8','M7 8h34v20L27 41H7ZM27 41V27h14M12 14h21M12 20h13','M6 13q19 0 36-7M25 11v11m-10 10a10 10 0 1 0 20 0 10 10 0 1 0-20 0'],
  top: ['M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2Z','M6 29h36v10H6ZM24 23V5l-7 7m7-7 7 7','M8 43l16-27 16 27M24 4v8M14 17H4m30 0h10M14 17a10 10 0 1 0 20 0 10 10 0 1 0-20 0'],
  power: ['M17 11q15-9 15 4 0 8-10 8 13 0 10 10-4 10-17 3','M3 26h11m0-10h9v20h-9ZM23 21h7m-7 10h7M40 9v32','M21 36l-3-8a12 12 0 1 1 12 0l-3 8Zm0 5h6M4 18h3m34 0h3'],
};
lessons.push(...extendLessons(titles, steps, drawings));
function instructions(id) {
  const cells = steps[id].map((pair, i) => '<div><svg viewBox="0 0 48 48" aria-hidden="true"><path d="' +
    drawings[id][i] + '"/></svg>' + local(...pair) + '</div>').join('');
  return '<div class="house-shade"><section class="house-help" role="dialog"><h2>' + local(...titles[id]) +
    '</h2><div style="--cells:' + steps[id].length + '">' + cells + '</div>' + button('start', local('Start','开始')) + '</section></div>';
}

export const radioLabel = paused => paused ? local('Resume radio','继续收音机') : local('Pause radio','暂停收音机');

function markup(s, view, date) {
  const { station, task, help, day, paper, count, style, blocked } = view;
  const list = checklist(s, date, view.midnight, view.replayed);
  const next = list.find(row => !row.done)?.id;
  const n = s.lights.path.length;
  const closing = canTakeDown(date) || s.takenDownAt;
  const keep = [...(s.keepsakes.globe ? ['globe'] : []), ...(s.keepsakes.musicBox ? ['musicBox'] : [])];
  const names = lang() === 'zh' ? ['全屋','圣诞树','壁炉','书桌','手作桌','沙发'] :
    ['Room','Tree','Hearth','Desk','Craft table','Sofa'];
  const fireside = station === 6;
  const nav = names.map((name, i) => button('station-' + i, '<small>' + (i || 'Esc') + '</small> ' + name, selected(i === station))).join('');
  const rows = list.map(({id,done}) => button(id, '<i>' + (done ? '✓' : '') + '</i>' + (id === 'takedown' && done ? local('Our Christmas','个人回顾') :
      id === 'hunt' && done ? local('Found it! Good luck!','找到了！好运归你') : local(...titles[id])),
    'class="' + (done ? 'done' : '') + '" ' + selected((task || next) === id))).join('');
  const fire = button('poke', local('Stir the fire','拨火')) + button('log', local('Add a log','添一根柴'), s.bankedAt || view.morning ? 'disabled' : '') +
    (fireside ? button('full',local('Full screen','全屏')) : button('fire',local('Fireside','炉边模式')));
  const switchLang = button('lang', local('中文','English'));
  const radio = view.radioPaused === undefined ? '' : button('radio-toggle', radioLabel(view.radioPaused));
  const exit = button('exit', view.fromCinema ? local('← Back to cinema','← 回放映厅') : local('← Back to city','← 回到城里'));
  if (fireside) {
    return '<header>' + switchLang + button('mute', view.muted ? local('Sound on','开启声音') : local('Mute','静音')) +
      radio + exit + '</header><nav>' + fire + button('music', local('Music box','八音盒'), selected(view.music)) +
      button('room',local('Living room','回客厅')) + '</nav>';
  }
  let goal = local('Lights go on first','先把灯串绕上树'), panel = '', overlay = '';
  const options = ids => ids.map(id => button(id, local(...titles[id]))).join('');
  if (view.midnight) {
    goal = local('Shh — he only comes when you’re asleep.', '嘘，他只在你睡着以后才会来。');
    overlay = '<div class="house-ash" aria-hidden="true">' + Array.from({length: 22}, (_,i) =>
      '<i style="--i:' + i + ';left:' + (41 + (i * 13 % 19)) + '%"></i>').join('') + '</div>';
  } else if (task && !['lights','box','top','power'].includes(task)) {
    goal = local(...titles[task]);
  } else if (station === 2) {
    goal = local('Tap the fire to stir the embers','点一下炉火，拨动炭火');
    panel = options(s.takenDownAt ? keep : view.morning ? ['reply','unpack',...keep] : ['stockings', ...(view.eve ? ['treats','bank'] : [])]) +
      options(['chestnuts']) + fire;
  } else if (station === 3) {
    panel = options(['letter','cards']);
    goal = s.letter.sentAt ? local('Your letter is on its way','信已经飞走了') : local('Make a wish by the window','在窗前写下愿望');
  } else if (station === 4) {
    panel = options(closing ? ['takedown'] : ['craft','bauble']);
    goal = closing ? local('Twelfth Night','第十二夜') : local('Make something to keep','做一件留作纪念的饰品');
  } else if (station === 5) {
    panel = options(view.eve ? ['story','bed'] : ['story',...(twelfthDay(date) ? ['crackers'] : [])]);
    goal = local('A Visit from St. Nicholas · 1823','圣诞前夜 · 1823');
  } else if (!station && (view.eve || view.morning || closing)) {
    goal = closing ? (s.takenDownAt ? local('See you next Christmas.','明年圣诞见。') :
      local('Take down the tree and pack the ornaments','撤下圣诞树，把饰品放回盒子')) :
      view.morning && date.getDate() !== 25 && !view.replayed ? local(...titles[next || 'crackers']) :
      view.morning ? local('He’s been! Follow the sooty footprints','他来过了！看看地上的煤灰脚印') :
      next ? local(...titles[next]) : local('Sleep tight','晚安');
  } else if (task === 'lights') {
    panel = '<h3>' + local('Christmas · Fragile','圣诞 · 易碎') + '</h3>' +
      [['warm','Warm white','暖白小灯'],['vintage','Vintage colour','复古彩灯'],['bubble','Bubble lights','气泡灯']].map(
        ([id,en,zh]) => button(id, '<b class="lamp-' + id + '"></b>' + local(en,zh), selected(id === s.lights.style) +
          (locked(date) && n === 120 ? ' disabled' : ''))).join('');
    goal = local('Hold on the tree and move up the gold spiral','按住树身，沿金色引导带往上绕');
    panel += '<p class="house-progress"></p>';
    if (!locked(date)) panel += button('reset',local('Unwind & try again','拆了重绕'));
    else panel += '<p>' + local('The strings stay up tonight.','今晚灯串挂好就不拆了。') + '</p>';
    if (n === 120) {
      goal = local('Open the heirloom box','打开传家饰品盒，挑今天的那一件');
      panel += button('next', local('Open the box →','打开饰品盒 →'));
    }
  } else if (task === 'box') {
    goal = local('Choose an heirloom','打开传家饰品盒，挑今天的那一件');
    if (day && paper) {
      panel = '<h3>' + local('December ','12 月 ') + day + (lang() === 'zh' ? ' 日' : '') + '</h3>' +
        button('peel', local('Lift the tissue','揭开纸巾') + ' · ' + (3 - paper) + '/2', 'class="paper sheet-' + paper + '"');
      goal = local('Unwrap it, one layer at a time','轻轻揭开两层纸巾');
    } else if (day) {
      const [name, story] = heirlooms[day - 1][lang()];
      panel = '<article class="house-story"><h3>' + name + '</h3>' + button(day === 23 ? 'pickle' : 'ornament',
        '<canvas width="128" height="128"></canvas>', 'aria-label="' + name + '"') + '<p>' + story + '</p></article>' +
        button('doors',local('← All heirlooms','← 返回饰品盒'));
      goal = day === 23 ? (view.morning ? local('Look among the branches','去树枝间找找看') : local('The pickle stays on the mantel','酸黄瓜先放在壁炉架上')) :
        local('Drag the heirloom onto a branch','把饰品拖到树枝上');
    } else {
      panel = '<h3>' + local('December','十二月') + '</h3><div class="house-doors">' +
        Array.from({length: 24}, (_, i) => button('door-' + (i + 1), i + 1, (i >= doors(date) ? 'disabled' : '') +
          (opened(s,i + 1) ? ' class="open"' : ''))).join('') + '</div>';
      if (s.family) panel += button('family',local('Our family','我们家的') + ' · ' + s.family.year);
      if (s.plugged && s.bulbFixed) goal = local('Choose another heirloom','再挑一件传家饰品');
      else if (s.ornaments.length && ready(s)) goal = local('Lights out, plug it in','关灯，插上插头');
      else if (s.ornaments.length) goal = n === 120 ? local('Choose a topper','挑一件顶饰') : local('Finish both strings','把两串灯绕完');
    }
  } else if (task === 'top') {
    panel = '<h3>' + local('Tree topper','树顶装饰') + '</h3>' +
      [['straw','Straw star','北欧草编星'],['tin','Pierced tin star','镂空铁皮星'],['glass','Glass finial','玻璃尖顶']].map(
        ([id,en,zh]) => button(id,local(en,zh),selected(style === id))).join('');
    goal = local('Hold Space or press the tree to lift up','按住空格或按住树身，让人把你举起来');
    if (s.topper) {
      goal = local('Lights out, plug it in','关灯，插上插头');
      if (s.topper.tilt) panel += button('align',local('Straighten','扶正顶饰'));
      panel += button('next',local('Light the tree →','去点灯 →'));
    }
  } else if (task === 'power' && !s.plugged) {
    goal = count ? local('Tap to count down','点一下，跟着倒数') : local('Drag the plug to the socket','把插头拖到墙上的插座');
    overlay = count ? button('count',count) :
      button('plug','<span></span>', 'aria-label="' + local('Plug','插头') + '"') +
      button('socket','┃ ┃', 'aria-label="' + local('Socket','插座') + '"');
  } else if (s.plugged && !s.bulbFixed) {
    goal = local('One bulb is loose. Find the tilted one and tighten it','有一颗灯泡松了，找到歪的那颗拧紧');
    overlay = '<div class="house-repair">' + Array.from({length:8}, (_,i) =>
      button(i === 3 ? 'loose' : 'bulb-' + i, '', 'aria-label="' + local('Bulb ','灯泡 ') + (i+1) + '"')).join('') + '</div>';
  } else if (s.litAt && s.plugged) {
    goal = local('The tree is ready','圣诞树装好了');
    panel = button('switch',s.on ? local('Turn lights off','关树灯') : local('Turn lights on','开树灯'));
  } else {
    if (next && next !== 'lights') goal = local(...titles[next]);
    panel = button('begin',local('Open the box →','打开纸箱 →'));
  }
  if (blocked) goal = blocked === 'lights' ? local('Finish both strings first','先绕好两串灯') : local('Place the topper first','先放好顶饰');
  if (station === 1 && !task && (view.eve || view.morning)) panel = options(['lights','box','top','power']) +
    (s.litAt ? button('switch', s.on ? local('Turn lights off','关树灯') : local('Turn lights on','开树灯')) : '');
  if (!task && closing && station === 1) {
    goal = s.takenDownAt ? local('See you next Christmas.','明年圣诞见。') : local('Pack the ornaments away','把饰品收进盒子');
    panel = canReplay(s,date) ? options(['replay']) : '';
  }
  else if (!task && view.morning && station === 1) panel = options(['gifts','hunt']) + panel;
  if (!task && closing && !station && canReplay(s,date)) panel = options(['replay']);
  return '<aside class="house-list"><h2>' + local("Tonight’s list",'今晚的清单') + '</h2>' + rows + '</aside>' +
    '<header>' + switchLang + radio + button('help','?', 'aria-label="' + local('Instructions','玩法说明') + '"') + exit + '</header>' +
    (panel ? '<section class="house-kit">' + panel + '</section>' : '') + overlay +
    '<p class="house-goal" aria-live="polite">' + goal + '</p><nav>' + nav + '</nav>' +
    (help ? instructions(help) : '');
}

// 只接收内置双语文案、图形常量与受限的日期序号。后续用户手写内容必须另用文本节点。
export function paint(ui, s, view, date) {
  ui.dataset.station = view.station;
  ui.dataset.task = view.task;
  ui.dataset.phase = view.midnight ? 'midnight' : s.takenDownAt ? 'packed' : view.morning ? 'morning' : view.eve ? 'eve' : 'advent';
  ui.innerHTML = markup(s, view, date);
  const { day } = view;
  const canvas = ui.querySelector('canvas');
  if (canvas) drawHeirloom(canvas.getContext('2d'), day);
}

export function progress(ui, n) {
  const p = ui.querySelector('.house-progress');
  if (!p) return;
  if (n === 120) { p.textContent = local('Both strings are up','两串灯都绕好了'); return; }
  const practice = n < 20 ? local('Practice · ','练习 · ') : '';
  p.textContent = practice + local('String ','灯串 ') + (n < 60 ? 1 : 2) + '/2 · ' +
    local('Turn ','圈数 ') + Math.min(3, Math.floor((n % 60) / 20) + 1) + '/3';
}
