import { registerTranslations, t } from '../i18n.js';
import { storyArt } from './story-art-data.js';

registerTranslations({
  zh: { storyView: '查看大图：{title}', storyUnavailable: '插画加载失败' },
  en: { storyView: 'View full illustration: {title}', storyUnavailable: 'Illustration unavailable' },
});

const series = 'Arc City Stories';
const shortTitle = art => art.file.slice(0, 2) + ' · ' + art.title;
const imageUrl = (art, width) => import.meta.env.BASE_URL + 'stories/' + art.file + '-' + width + '.webp';
let closeLightbox, escapeClosedLightbox = false;

// 依赖模块先于城市和漫游注册快捷键，遮罩打开时在捕获阶段优先处理。
globalThis.window?.addEventListener('keydown', event => {
  const escape = event.key === 'Escape';
  if (escape && !event.repeat) escapeClosedLightbox = false;
  if (!closeLightbox && !(escape && event.repeat && escapeClosedLightbox)) return;
  event.stopImmediatePropagation();
  if (!escape) return;
  event.preventDefault();
  if (!event.repeat) {
    escapeClosedLightbox = true;
    closeLightbox();
  }
}, { capture: true });

export function createStoryArt(key, { seriesCaption = false, defer = false } = {}) {
  const art = Object.hasOwn(storyArt, key) ? storyArt[key] : null;
  if (!art || typeof window === 'undefined' || !matchMedia('(min-width: 768px) and (pointer: fine)').matches) return null;

  const button = document.createElement('button');
  button.className = 'story-art';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.style.setProperty('--story-focus', art.focus + '%');
  button.style.setProperty('--story-pan', art.pan + '%');
  const image = new Image(720, 240);
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('load', () => { button.dataset.loaded = ''; }, { once: true });
  const caption = document.createElement('span');
  caption.textContent = seriesCaption ? series : shortTitle(art);
  button.append(image, caption);
  button.onclick = () => openLightbox(art, button);

  const load = () => {
    if (!image.hasAttribute('src')) image.src = imageUrl(art, 720);
  };
  const localize = () => button.setAttribute('aria-label', t('storyView', { title: art.title }));
  if (!defer) load();
  localize();
  return { button, load, localize };
}

function openLightbox(art, trigger) {
  if (closeLightbox) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'story-lightbox';
  const figure = document.createElement('figure');
  const caption = document.createElement('figcaption');
  caption.id = 'story-lightbox-title';
  caption.textContent = shortTitle(art) + ' · ' + series;
  dialog.setAttribute('aria-labelledby', caption.id);
  const image = new Image(1800, 600);
  image.alt = art.title;
  image.decoding = 'async';
  const frame = document.createElement('div');
  frame.className = 'story-lightbox-frame';
  frame.append(image);
  image.addEventListener('error', () => {
    frame.textContent = t('storyUnavailable');
    frame.setAttribute('role', 'status');
  }, { once: true });
  figure.append(frame, caption);
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.autofocus = true;
  closeButton.textContent = '×';
  closeButton.setAttribute('aria-label', t('close'));
  dialog.append(figure, closeButton);

  const listeners = new AbortController();
  function close() {
    listeners.abort();
    dialog.close();
    dialog.remove();
    closeLightbox = null;
    trigger.focus({ preventScroll: true });
  }
  closeButton.onclick = close;
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  window.addEventListener('popstate', close, { signal: listeners.signal });
  document.body.append(dialog);
  dialog.showModal();
  closeLightbox = close;
  image.src = imageUrl(art, 1800);
}
