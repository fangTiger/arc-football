import { extendLessons } from './eve-guide.js';
import { lang } from '../../../i18n.js';
import { checklist, doors, opened, packingTree, ready } from './state.js';
import { boxedItems } from './packing.js';
import { heirlooms } from './data/heirlooms.js';
import { icon } from './interface.js';
import { drawHeirloom } from './tree/ornaments.js';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const button = (id, text, extra = '') => '<button type="button" data-house="' + id + '" ' + extra + '>' +
  String(text).replace(/^← /, icon('back') + ' ').replace(/ →$/, ' ' + icon('next')) + '</button>';
const labeled = label => 'aria-label="' + label + '" title="' + label + '"';
const primary = 'class="house-primary"';
const option = (id, text, pressed, swatch = '') => button(id,
  '<span class="house-swatch ' + swatch + '" aria-hidden="true"></span><span>' + text + '</span>',
  'class="house-choice" ' + selected(pressed));
const selected = value => 'aria-pressed="' + !!value + '"';
export const lessons = ['lights', 'box', 'top', 'power'];
const titles = {
  lights: ['String the lights', '挂灯串'], box: ['Heirloom box', '传家饰品盒'],
  top: ['Place the topper', '放顶星'], power: ['Light the tree', '点亮圣诞树'],
};
const steps = {
  lights: [['Hold on the tree','按住树身'], ['Move slowly up','缓缓向上移动'], ['Follow the gold spiral','跟着金色带绕到顶']],
  box: [['Choose a compartment','点开一格'], ['Peel back two layers','揭开两层纸巾'], ['Drag onto a branch','拖到树枝上']],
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
  const cells = steps[id].map((pair, i) => '<div><span class="house-step" aria-hidden="true">' + (i + 1) + '</span><svg viewBox="0 0 48 48" aria-hidden="true"><path d="' +
    drawings[id][i] + '"/></svg>' + local(...pair) + '</div>').join('');
  return '<div class="house-shade"><section class="house-help" role="dialog"><h2>' + local(...titles[id]) +
    '</h2><div style="--cells:' + steps[id].length + '">' + cells + '</div>' + button('start', local('Start','开始'), primary) + '</section></div>';
}

export const radioLabel = paused => paused ? local('Resume radio','继续收音机') : local('Pause radio','暂停收音机');

function markup(s, view, date) {
  const { station, task, help, day, paper, count, style, blocked } = view;
  const list = checklist(s, date);
  const next = list.find(row => !row.done)?.id;
  const n = s.lights.path.length;
  const closing = packingTree(s) || s.takenDownAt;
  const keep = [...(s.keepsakes.globe ? ['globe'] : []), ...(s.keepsakes.musicBox ? ['musicBox'] : [])];
  const names = lang() === 'zh' ? ['全屋','圣诞树','壁炉','书桌','手作桌','沙发'] :
    ['Room','Tree','Hearth','Desk','Craft table','Sofa'];
  const fireside = station === 6;
  const nav = names.map((name, i) => button('station-' + i, '<small>' + (i || 'Esc') + '</small><span>' + name + '</span>',
    selected(i === station))).join('');
  const rows = list.map(({id,done}, i) => {
    const current = (task || next) === id;
    const check = '<svg class="house-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.7C4.3 1.1 1.2 4.6 1.7 8.5c.4 4.5 3.4 5.9 6.6 5.7 4.3-.2 6.1-2.4 6-6.2S11.9 1.7 8 1.7Z"/>' +
      (done ? '<path d="m4 8 2.5 2.6 5.1-5.5"/>' : '') +
      (current ? '<path class="house-check-arrow" d="M1 8c4-1 7-1 11 0m-3-3 4 3-4 3"/>' : '') + '</svg>';
    const label = id === 'takedown' && done ? local('Rebuild the tree','重新装树') :
      id === 'hunt' && done ? local('Found it! Good luck!','找到了！好运归你') : local(...titles[id]);
    const dip = 2 + i % 4;
    const strike = done ? '<svg class="house-strike" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">' +
      '<path pathLength="1" d="M0 5Q17 ' + dip + ' 34 5T67 5T100 5"/></svg>' : '';
    return button(id, check + '<span>' + label + strike + '</span>', 'class="' + (done ? 'done' : '') + '" ' + selected(current));
  }).join('');
  const fire = button('poke', local('Stir the fire','拨火')) + button('log', local('Add a log','添一根柴'), s.bankedAt || view.morning ? 'disabled' : '') +
    (fireside ? button('full',local('Full screen','全屏')) : button('fire',local('Fireside','炉边模式')));
  const switchLang = button('lang', icon('language'), labeled(local('中文','English')));
  const radio = view.radioPaused === undefined ? '' : button('radio-toggle', icon(view.radioPaused ? 'muted' : 'speaker'), labeled(radioLabel(view.radioPaused)) + ' ' + selected(!view.radioPaused));
  const exit = button('exit', view.fromCinema ? local('← Back to cinema','← 回放映厅') : local('← Back to city','← 回到城里'));
  if (fireside) {
    return '<header class="house-system">' + switchLang + button('mute', view.muted ? local('Sound on','开启声音') : local('Mute','静音')) +
      radio + exit + '</header><nav class="house-fire-nav">' + fire + button('music', local('Music box','八音盒'), selected(view.music)) +
      button('room',local('Living room','回客厅')) + '</nav>';
  }
  let goal = local('Lights go on first','先把灯串绕上树'), panel = '', overlay = '', tag = '';
  const options = ids => ids.map(id => button(id, local(...titles[id]))).join('');
  if (view.midnight) {
    overlay = '<div class="house-ash" aria-hidden="true">' + Array.from({length: 22}, (_,i) =>
      '<i style="--i:' + i + ';left:' + (41 + (i * 13 % 19)) + '%"></i>').join('') + '</div>';
  }
  if (task && !['lights','box','top','power'].includes(task)) {
    goal = local(...titles[task]);
  } else if (station === 2) {
    goal = local('Tap the fire to stir the embers','点一下炉火，拨动炭火');
    const group = contents => '<div class="house-tools-group">' + contents + '</div>';
    panel = group(options(['stockings','treats','bank','chestnuts'])) +
      (view.morning ? group(options(['reply','unpack',...keep])) : '') + group(fire);
  } else if (station === 3) {
    panel = options(['letter','cards']);
    goal = s.letter.sentAt ? local('Your letter is on its way','信已经飞走了') : local('Make a wish by the window','在窗前写下愿望');
  } else if (station === 4) {
    panel = options(['craft','bauble']);
    goal = local('Make something to keep','做一件留作纪念的饰品');
  } else if (station === 5) {
    panel = options(['story','bed','crackers']);
    goal = local('A Visit from St. Nicholas · 1823','圣诞前夜 · 1823');
  } else if (!station && !task && (view.morning || closing)) {
    goal = closing ? local('Open your Christmas memories or rebuild the tree','翻看圣诞回顾，或重新装树') :
      local('He’s been! Follow the sooty footprints','他来过了！看看地上的煤灰脚印');
  } else if (task === 'lights') {
    panel = '<h3>' + local('Christmas · Fragile','圣诞 · 易碎') + '</h3>' +
      [['warm','Warm white','暖白小灯'],['vintage','Vintage colour','复古彩灯'],['bubble','Bubble lights','气泡灯']].map(
        ([id,en,zh]) => option(id, local(en,zh), id === s.lights.style, 'lamp-' + id)).join('');
    goal = local('Hold on the tree and move up the gold spiral','按住树身，沿金色引导带往上绕');
    panel += button('reset',local('Unwind & try again','拆了重绕'));
    if (n === 120) {
      goal = local('Open the heirloom box','打开传家饰品盒，挑一件喜欢的饰品');
      panel += button('next', local('Open the box →','打开饰品盒 →'), primary);
    }
  } else if (task === 'box') {
    goal = local('Choose an heirloom','打开传家饰品盒，挑一件喜欢的饰品');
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
      if (s.family || boxedItems(s).length) panel += button('family',local('Family keepsakes','家庭纪念品'));
      if (s.plugged && s.bulbFixed) goal = local('Choose another heirloom','再挑一件传家饰品');
      else if (s.ornaments.length && ready(s)) goal = local('Lights out, plug it in','关灯，插上插头');
      else if (s.ornaments.length) goal = n === 120 ? local('Choose a topper','挑一件顶饰') : local('Finish both strings','把两串灯绕完');
    }
  } else if (task === 'top') {
    panel = '<h3>' + local('Tree topper','树顶装饰') + '</h3>' +
      [['straw','Straw star','北欧草编星'],['tin','Pierced tin star','镂空铁皮星'],['glass','Glass finial','玻璃尖顶']].map(
        ([id,en,zh]) => option(id, local(en,zh), style === id, 'top-' + id)).join('');
    goal = local('Hold Space or press the tree to lift up','按住空格或按住树身，让人把你举起来');
    if (s.topper) {
      goal = local('Lights out, plug it in','关灯，插上插头');
      if (s.topper.tilt) panel += button('align',local('Straighten','扶正顶饰'));
      panel += button('next',local('Light the tree →','去点灯 →'), primary);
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
    tag = button('begin',local('Open me','打开我'),
      'class="house-box-tag" aria-label="' + local('Open the box →','打开纸箱 →') + '"');
  }
  if (blocked) goal = blocked === 'lights' ? local('Finish both strings first','先绕好两串灯') : local('Place the topper first','先放好顶饰');
  if (station === 1 && !task && !closing && (ready(s) || view.morning) && (!s.plugged || s.bulbFixed)) {
    tag = '';
    panel = options(['lights','box','top','power']) +
      (s.litAt ? button('switch', s.on ? local('Turn lights off','关树灯') : local('Turn lights on','开树灯')) : '');
  }
  if (!task && closing && station === 1) {
    tag = '';
    goal = s.takenDownAt ? local('The ornaments are packed away','饰品已经收进盒子') : local('Pack the ornaments away','把饰品收进盒子');
    panel = (s.takenDownAt ? button('takedown',local('Rebuild the tree','重新装树')) : options(['takedown'])) + options(['recap']);
  } else if (!task && station === 1 && (!s.plugged || s.bulbFixed)) {
    if (view.morning) panel = options(['gifts','hunt']) + panel;
    panel += options(['takedown','recap']);
  }
  const tool = task === 'box' && day && !paper ? 'house-cloth' : 'house-tag';
  return '<aside class="house-list"><h2>' + local("Christmas checklist",'节日清单') + '</h2><div class="house-list-rows">' + rows + '</div></aside>' +
    '<header class="house-system">' + switchLang + radio + button('help', icon('help'), labeled(local('Instructions','玩法说明'))) + exit + '</header>' +
    (panel ? '<section class="house-kit ' + tool + '" data-leader>' + panel + '</section>' : '') + tag + overlay +
    '<p class="house-goal" aria-live="polite">' + goal + '</p>' +
    (task === 'lights' ? '<div class="house-progress" role="img"></div>' : '') + '<nav class="house-dial">' +
    '<i class="house-dial-pointer" aria-hidden="true" style="--station:' + Math.min(5, station) + '"></i>' + nav + '</nav>' +
    (help ? instructions(help) : '');
}

// 只接收内置双语文案、图形常量与受限的日期序号。后续用户手写内容必须另用文本节点。
export function paint(ui, s, view, date) {
  ui.lang = lang() === 'zh' ? 'zh-CN' : 'en';
  ui.toggleAttribute('data-midnight', !!view.midnight);
  ui.dataset.station = view.station;
  ui.dataset.task = view.task;
  ui.dataset.phase = s.takenDownAt ? 'packed' : view.morning ? 'morning' : view.eve ? 'eve' : 'advent';
  const scroll = ui.querySelector('.house-list-rows')?.scrollTop;
  ui.innerHTML = markup(s, view, date);
  const rows = ui.querySelector('.house-list-rows');
  if (rows && scroll) rows.scrollTop = scroll;
  const { day } = view;
  const canvas = ui.querySelector('canvas');
  if (canvas) drawHeirloom(canvas.getContext('2d'), day);
}

export function progress(ui, n) {
  const p = ui.querySelector('.house-progress');
  if (!p) return;
  if (n === 120) {
    p.removeAttribute('role');
    p.removeAttribute('aria-label');
    p.textContent = local('Both strings are up','两串灯都绕好了');
    return;
  }
  const completed = Math.floor(n / 20);
  const practice = n < 20 ? local('Practice · ','练习 · ') : '';
  p.setAttribute('aria-label', practice + local('String ','灯串 ') + (n < 60 ? 1 : 2) + '/2 · ' +
    local('Turn ','圈数 ') + Math.min(3, Math.floor((n % 60) / 20) + 1) + '/3');
  if (p.childElementCount) {
    Array.from(p.children).forEach((dot, i) => dot.classList.toggle('filled', i < completed));
    return;
  }
  for (let i = 0; i < 6; i++) {
    const dot = document.createElement('span');
    dot.classList.toggle('filled', i < completed);
    dot.setAttribute('aria-hidden', 'true');
    p.append(dot);
  }
}
