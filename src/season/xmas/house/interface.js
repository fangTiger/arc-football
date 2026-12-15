// 室内控件共用细线图形，文字标签仍由原来的双语文案提供。
const paths = {
  back: 'M16 10H4m5-5-5 5 5 5',
  next: 'M4 10h12m-5-5 5 5-5 5',
  language: 'M10 2a8 8 0 1 0 0 16 8 8 0 1 0 0-16ZM2 10h16M10 2c-5 4-5 12 0 16 5-4 5-12 0-16Z',
  help: 'M6.8 6.4a3.3 3.3 0 1 1 5.4 3.1c-1.5 1.1-2.2 1.4-2.2 3m0 3.5h.01',
  speaker: 'M3 8h3l4-4v12l-4-4H3Z',
  muted: 'M3 8h3l4-4v12l-4-4H3Zm10 .2 4 4m0-4-4 4',
  pencil: 'm5 14 1-3 7-7 3 3-7 7-4 1Zm7-9 3 3',
};
export function icon(name) {
  return '<svg class="house-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="' + paths[name] + '"/>' +
    (name === 'speaker' ? '<path class="house-sound-wave" d="M13 7a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>' : '') + '</svg>';
}

export function syncRadioButton(button, paused, label) {
  button.setAttribute('aria-label', label);
  button.title = label;
  button.setAttribute('aria-pressed', String(!paused));
  // 这里的图形始终取自上面的固定路径。
  button.replaceChildren(document.createRange().createContextualFragment(icon(paused ? 'muted' : 'speaker')));
}

export function optionRow(button, sample = '') {
  button.classList.add('house-choice');
  const mark = document.createElement('span');
  mark.className = 'house-swatch ' + sample;
  mark.setAttribute('aria-hidden', 'true');
  button.prepend(mark);
}

export function warmHouseFonts(ui) {
  const title = ui.querySelector('.house-list h2')?.textContent;
  const goal = ui.querySelector('.house-goal')?.textContent;
  if (!title || !goal) return;
  // 只提交眼前实际展示的字形，英文访问不请求中文切片。
  const chinese = ui.lang === 'zh-CN';
  const fonts = chinese ? ['22px "LXGW WenKai Screen"', '21px "LXGW WenKai Screen"'] :
    ['24px "IM Fell English"', '21px Alegreya'];
  void Promise.allSettled([document.fonts.load(fonts[0], title), document.fonts.load(fonts[1], goal)]);
}

// Canvas 不会随网页字体重排。文字就绪后才落笔，加载失败时走字体栈的下一项。
export function withHouseType(family, text, draw) {
  const latin = [...text].filter(char => char.codePointAt(0) < 0x3000).join('');
  const han = [...text].filter(char => char.codePointAt(0) >= 0x3000).join('');
  const requests = [];
  for (const [font, letters] of [['32px ' + family, latin], ['32px "LXGW WenKai Screen"', han]]) {
    if (letters && !document.fonts.check(font, letters)) requests.push(document.fonts.load(font, letters));
  }
  if (requests.length) void Promise.allSettled(requests).then(draw);
  else draw();
}
