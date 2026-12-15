import { bus } from '../../../bus.js';
import { lang } from '../../../i18n.js';
import { sceneDressing } from './stage.js';
import './print.css';

const english = 'Yes, Virginia, there is a Santa Claus. He exists as certainly as love and generosity and devotion exist.';
const chinese = '是的，弗吉尼娅，世上有圣诞老人。他的存在，就像爱、慷慨和无私一样真切。';

export function mount(context) {
  const room = context.engine.webgl ? sceneDressing('newsstand', {
    at: [-1.35, .68, .28], scale: .95, arrangement: 'window', width: 3.4,
    sign: ['圣诞特刊', 'Christmas Edition'],
  })(context) : undefined;
  const label = document.createElement('button');
  label.className = 'xmas-news-edition';
  label.type = 'button';
  const story = document.createElement('dialog');
  story.className = 'xmas-news-story';
  const headline = document.createElement('h2'), masthead = document.createElement('small');
  const original = document.createElement('blockquote'), translation = document.createElement('p');
  const source = document.createElement('a');
  source.href = 'https://guides.loc.gov/chronicling-america-yes-virginia';
  source.target = '_blank';
  source.rel = 'noopener';
  const close = document.createElement('button');
  close.type = 'button';
  original.lang = 'en';
  original.textContent = english;
  translation.lang = 'zh';
  translation.textContent = chinese;
  story.append(masthead, headline, original, translation, source, close);
  label.onclick = () => story.showModal();
  close.onclick = () => story.close();
  story.addEventListener('keydown', event => event.stopPropagation());
  context.overlay.querySelector('.newsstand-scroll')?.prepend(label);
  context.overlay.append(story);
  let date = context.state.date;
  function sync() {
    const zh = lang() === 'zh';
    label.textContent = zh ? '圣诞特刊 · 纽约《太阳报》' : 'Christmas Edition · The Sun';
    masthead.textContent = zh ? '纽约《太阳报》 · 1897 年 9 月 21 日 · 节选' : 'The New York Sun · September 21, 1897 · Excerpt';
    headline.textContent = zh ? '是的，弗吉尼娅，世上有圣诞老人' : 'Yes, Virginia, There Is a Santa Claus';
    source.textContent = zh ? '美国国会图书馆馆藏' : 'Library of Congress archive';
    close.textContent = zh ? '合上报纸' : 'Close edition';
    label.hidden = date.getMonth() !== 11 || date.getDate() !== 24;
    if (label.hidden && story.open) story.close();
  }
  sync();
  const off = bus.on('lang', sync);
  return {
    ...room,
    state(next) { date = next.date; room?.state(next); sync(); },
    dispose() { off(); story.remove(); label.remove(); room?.dispose(); },
  };
}
