import { t } from '../../world/i18n-city.js';
import { newsTime } from '../../world/i18n-city-common.js';
import { createHudCollapse } from '../hud/collapse.js';
import { headline, localNews, newsCopy, officialLinks } from './copy.js';

function element(tag, className, content = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = content;
  return node;
}

function button(content, className) {
  const node = element('button', className, content);
  node.type = 'button';
  return node;
}

function link(href, content, className) {
  const node = element('a', className, content);
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
  return node;
}

export function createNewsHud({ source, filter, more }) {
  const root = element('aside', 'newsstand-hud');
  const brand = element('header', 'newsstand-brand');
  const attribution = element('span');
  const title = element('h1');
  brand.append(title, attribution);
  const tabs = element('div', 'newsstand-tabs');
  const live = button(), official = button();
  tabs.append(live, official);
  const livePage = element('section', 'newsstand-live');
  const officialPage = element('section', 'newsstand-official');
  const form = element('form', 'newsstand-filters');
  const search = element('input'), channel = element('select'), coin = element('input');
  search.type = 'search';
  search.maxLength = 100;
  search.autocomplete = 'off';
  coin.maxLength = 24;
  coin.autocomplete = 'off';
  const quick = element('div', 'newsstand-quick');
  for (const word of ['Circle', 'USDC', 'Arc']) {
    const chip = button(word);
    chip.onclick = () => { search.value = word; submit(); };
    quick.append(chip);
  }
  const facets = element('div', 'newsstand-facets');
  const labels = [element('span'), element('span')];
  for (const [index, field] of [channel, coin].entries()) {
    const label = element('label');
    label.append(labels[index], field);
    facets.append(label);
  }
  form.append(search, quick, facets);
  const counting = element('div', 'newsstand-counting');
  const count = element('span', 'newsstand-count');
  count.setAttribute('aria-live', 'polite');
  const toggle = element('label');
  const all = element('input');
  all.type = 'checkbox';
  const allLabel = element('span');
  toggle.append(all, allLabel);
  counting.append(count, toggle);
  const status = element('p', 'newsstand-status');
  status.setAttribute('role', 'status');
  const list = element('ol', 'newsstand-list');
  const moreButton = button('', 'newsstand-more');
  const scroll = element('div', 'newsstand-scroll');
  scroll.append(status, list, moreButton);
  livePage.append(form, counting, scroll);

  const detail = element('section', 'newsstand-detail');
  detail.setAttribute('role', 'dialog');
  const close = button('', 'newsstand-close');
  const article = element('article');
  detail.append(close, article);
  const disclaimer = element('footer', 'newsstand-attribution');
  root.append(brand, tabs, livePage, officialPage, detail, disclaimer);
  const collapse = createHudCollapse('drawer', document, 'newsstand');
  collapse.attach(root);

  let state, item, triggerId, channelKey, paintedChannels, paintedItems, paintedFresh, facilityNote;
  let selectedTab = 'live';
  let flash = new Set();
  let flashTimer;

  function submit(delay = 0) {
    all.checked = false;
    scroll.scrollTop = 0;
    filter({ query: search.value, channel: channel.value, coin: coin.value }, delay);
  }

  form.onsubmit = event => { event.preventDefault(); submit(); };
  search.oninput = coin.oninput = () => submit(500);
  search.onkeydown = coin.onkeydown = event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    submit();
  };
  channel.onchange = () => submit();
  all.onchange = () => { scroll.scrollTop = 0; render(); };
  moreButton.onclick = more;

  function switchTab(tab) {
    facilityNote?.remove();
    facilityNote = undefined;
    selectedTab = tab;
    live.setAttribute('aria-pressed', String(tab === 'live'));
    official.setAttribute('aria-pressed', String(tab === 'official'));
    showPage();
  }

  function showPage() {
    livePage.hidden = Boolean(item) || selectedTab !== 'live';
    officialPage.hidden = Boolean(item) || selectedTab !== 'official';
    detail.hidden = !item;
    tabs.hidden = Boolean(item);
  }

  function closeDetail({ focus = true } = {}) {
    if (!item) return false;
    item = null;
    article.replaceChildren();
    showPage();
    if (focus) list.querySelector('[data-news-id="' + triggerId + '"]')?.focus();
    return true;
  }

  live.onclick = () => switchTab('live');
  official.onclick = () => switchTab('official');
  close.onclick = () => closeDetail();

  function choose(entry) {
    facilityNote?.remove();
    facilityNote = undefined;
    item = entry;
    triggerId = entry.id;
    renderDetail();
    showPage();
    detail.scrollTop = 0;
    close.focus();
  }

  function metadata(entry) {
    const time = element('time', '', newsTime(entry.time));
    time.dateTime = new Date(entry.time).toISOString();
    const meta = element('span', 'newsstand-meta');
    const names = entry.channels.map(key => localNews(channelKey?.get(key)) || key);
    meta.append(time, element('span', 'newsstand-channel', names.join(' · ')), element('span', 'newsstand-source', entry.source));
    return meta;
  }

  function renderDetail() {
    if (!item) return;
    const copy = newsCopy();
    const h = element('h2', '', headline(item));
    const bodyText = localNews(item.text).trim();
    const body = element('p', 'newsstand-body', bodyText === h.textContent ? '' : bodyText);
    const nodes = [metadata(item), h];
    if (body.textContent) nodes.push(body);
    if (item.ai?.summary?.length) {
      const summary = element('section', 'newsstand-ai');
      const points = element('ul');
      for (const point of item.ai.summary) points.append(element('li', '', localNews(point)));
      summary.append(element('h3', '', copy.ai), points);
      nodes.push(summary);
    }
    if (item.coins.length) nodes.push(element('p', 'newsstand-coins', copy.coins + ' · ' + item.coins.join(' · ')));
    if (item.sourceUrl) nodes.push(link(item.sourceUrl, copy.original, 'newsstand-link'));
    if (item.url && item.url !== item.sourceUrl) nodes.push(link(item.url, copy.provider, 'newsstand-link'));
    article.replaceChildren(...nodes);
  }

  function render() {
    if (!state) return;
    const copy = newsCopy();
    if (state.channels !== paintedChannels) {
      const selected = channel.value;
      paintedChannels = state.channels;
      channelKey = new Map((state.channels ?? []).map(row => [row.key, row]));
      const options = [new Option(copy.allChannels, ''), ...[...channelKey.values()].map(row => {
        const option = element('option', '', localNews(row) || row.key);
        option.value = row.key;
        return option;
      })];
      channel.replaceChildren(...options);
      channel.value = channelKey.has(selected) ? selected : '';
      paintedItems = null;
    }
    counting.hidden = !state.query;
    const loading = state.status === 'loading';
    const failed = ['limited', 'error'].includes(state.status);
    count.textContent = (loading || failed) && !state.items.length ? '' : copy.count(state.items.length, state.matches.length);
    const items = state.query && !all.checked ? state.matches : state.items;
    status.textContent = failed ? copy.unavailable
      : loading ? copy.loading : state.query && !state.matches.length && !all.checked ? copy.noMatches : !items.length ? copy.empty : '';
    status.hidden = !status.textContent;
    moreButton.hidden = !state.next;
    moreButton.disabled = loading || state.status === 'limited';
    if (paintedItems !== items || paintedFresh !== flash) {
      const focusId = list.contains(document.activeElement) && document.activeElement.dataset.newsId;
      paintedItems = items;
      paintedFresh = flash;
      list.replaceChildren(...items.map(entry => {
        const li = element('li');
        const row = button('', 'newsstand-row');
        row.dataset.newsId = entry.id;
        if (flash.has(entry.id)) row.classList.add('newsstand-new');
        row.append(metadata(entry), element('strong', '', headline(entry)));
        row.onclick = () => choose(entry);
        li.append(row);
        return li;
      }));
      if (focusId) list.querySelector('[data-news-id="' + focusId + '"]')?.focus({ preventScroll: true });
    }
  }

  function localize() {
    const copy = newsCopy();
    collapse.refresh();
    root.setAttribute('aria-label', t('cityPlace_newsstand'));
    title.textContent = t('cityPlace_newsstand');
    attribution.textContent = localNews(source.label);
    live.textContent = copy.live;
    official.textContent = copy.official;
    search.setAttribute('aria-label', copy.search);
    search.placeholder = copy.search;
    labels[0].textContent = copy.channel;
    labels[1].textContent = copy.coin;
    coin.placeholder = copy.coinHint;
    allLabel.textContent = copy.showAll;
    moreButton.textContent = copy.more;
    close.textContent = copy.close;
    detail.setAttribute('aria-label', copy.detail);
    disclaimer.textContent = localNews(source.attribution);
    officialPage.replaceChildren(...officialLinks.map(([url, name, description]) => {
      const card = link(url, '', 'newsstand-card');
      card.append(element('strong', '', localNews(name)), element('p', '', localNews(description)),
        element('small', '', new URL(url).hostname + ' · ' + copy.external));
      return card;
    }));
    paintedChannels = undefined;
    paintedItems = null;
    render();
    renderDetail();
  }

  switchTab('live');
  return {
    root, localize, closeDetail, dispose: collapse.detach,
    showFacility(tab, note) {
      closeDetail({ focus: false });
      switchTab(tab === 1 ? 'official' : 'live');
      facilityNote = note;
      tabs.after(note);
      collapse.expand();
    },
    update(next) {
      state = next;
      if (next.fresh.length) {
        flash = new Set(next.fresh.map(entry => entry.id));
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => { flash = new Set(); render(); }, 6000);
      }
      render();
    },
    reset() {
      clearTimeout(flashTimer);
      flash = new Set();
      closeDetail({ focus: false });
      search.value = coin.value = channel.value = '';
      all.checked = false;
      scroll.scrollTop = 0;
      switchTab('live');
    },
  };
}
