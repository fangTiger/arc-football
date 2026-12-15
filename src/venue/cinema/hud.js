import { episodesIn, filterEpisodes, isReleased, series, seriesFor } from '../../cinema/catalog.js';
import { cinemaVisit } from '../../cinema/releases.js';
import { lesson, posterImage } from '../../cinema/poster.js';
import { badge, button, duration, el, local, placeName, venueButtons, watched } from '../../cinema/ui.js';
import { lang, t } from '../../world/i18n-city.js';

export function createProgram(context, selectEpisode) {
  const root = el('section', 'cinema-program');
  root.id = 'cinema-program';
  const toggle = button('', () => setExpanded(root.hidden), 'cinema-program-toggle');
  toggle.setAttribute('aria-controls', root.id);
  const header = el('header', 'cinema-header');
  const heading = el('h1');
  const tabs = el('div', 'cinema-tabs');
  tabs.setAttribute('role', 'tablist');
  header.append(heading, tabs);
  const body = el('div', 'cinema-program-body');
  const summary = el('div', 'cinema-summary');
  const description = el('p');
  const count = el('small');
  const start = button('', () => {
    chooseShow(show);
    select(episodesIn(show)[0]);
  }, 'cinema-start');
  summary.append(description, count, start);
  const filters = el('div', 'cinema-filters');
  const venues = el('select');
  const search = el('input');
  search.type = 'search';
  filters.append(venues, search);
  const wall = el('div', 'cinema-wall');
  wall.id = 'cinema-program-wall';
  wall.setAttribute('role', 'tabpanel');
  body.append(summary, filters, wall);
  root.append(header, body);

  let show = series[0], selected, filter = '';
  const seen = watched();
  function updateToggle() {
    toggle.textContent = root.hidden ? local('节目单', 'Program') : local('收起节目单', 'Hide program');
    toggle.setAttribute('aria-expanded', String(!root.hidden));
  }

  function setExpanded(expanded) {
    root.hidden = !expanded;
    updateToggle();
  }
  venues.onchange = () => { filter = venues.value; paintWall(); };
  search.oninput = paintWall;

  function highlight(ep) {
    selected = ep;
    for (const card of wall.querySelectorAll('[data-episode]')) {
      card.dataset.selected = String(card.dataset.episode === ep.slug);
      card.querySelector('.cinema-select').setAttribute('aria-current', card.dataset.selected);
    }
  }

  function select(ep) {
    if (!ep) return;
    selectEpisode(ep);
  }

  function refreshWatched() {
    for (const slug of watched()) seen.add(slug);
    for (const card of wall.querySelectorAll('[data-episode]')) {
      if (seen.has(card.dataset.episode)) card.querySelector('.cinema-badge').textContent = local('已看过', 'Watched');
    }
  }

  function makeCard(ep) {
    const card = el('article', 'cinema-card');
    card.dataset.episode = ep.slug;
    const pick = button('', () => select(ep), 'cinema-select');
    const released = isReleased(ep);
    card.dataset.selected = String(selected === ep);
    pick.setAttribute('aria-current', card.dataset.selected);
    const art = el('div', 'cinema-art');
    art.append(posterImage(ep), el('small', 'cinema-badge', badge(ep, released, seen)));
    if (cinemaVisit.isNew(ep, released)) art.append(el('small', 'cinema-new', t('cinemaNew')));
    pick.append(art, el('small', 'cinema-meta', lesson(ep) + ' · ' + duration(ep)),
      el('strong', '', ep.title[lang()]));
    const links = el('div', 'cinema-links');
    links.append(...venueButtons(ep, context.go));
    card.append(pick, links);
    return card;
  }

  function paintWall() {
    wall.replaceChildren();
    if (!episodesIn(show).length) {
      wall.append(el('p', 'cinema-empty', local('敬请期待', 'Stay tuned')));
      return;
    }
    for (const season of show.seasons) {
      const matches = filterEpisodes(season.episodes, { venue: filter, query: search.value });
      if (!matches.length) continue;
      const group = el('section', 'cinema-season');
      const grid = el('div', 'cinema-grid');
      grid.append(...matches.map(makeCard));
      group.append(el('h2', '', season.title[lang()]), grid);
      wall.append(group);
    }
    if (!wall.childElementCount) wall.append(el('p', 'cinema-empty', local('没有符合条件的剧集', 'No matching episodes')));
  }

  function chooseShow(next) {
    show = next;
    filter = search.value = '';
    body.scrollTop = 0;
    paint();
  }

  tabs.onkeydown = event => {
    const index = series.indexOf(show);
    const next = { ArrowLeft: (index + series.length - 1) % series.length,
      ArrowRight: (index + 1) % series.length, Home: 0, End: series.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    chooseShow(series[next]);
    tabs.querySelector('[aria-selected=true]').focus();
  };

  function paint() {
    updateToggle();
    const language = lang();
    heading.textContent = t('cityPlace_cinema');
    tabs.setAttribute('aria-label', local('栏目', 'Series'));
    tabs.replaceChildren(...series.map(item => {
      const tab = button(item.title[language], () => {
        chooseShow(item);
        tabs.querySelector('[aria-selected=true]').focus();
      });
      tab.id = 'cinema-tab-' + item.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(item === show));
      tab.setAttribute('aria-controls', wall.id);
      tab.tabIndex = item === show ? 0 : -1;
      return tab;
    }));
    wall.setAttribute('aria-labelledby', 'cinema-tab-' + show.id);
    const episodes = episodesIn(show);
    const released = episodes.filter(ep => isReleased(ep)).length;
    description.textContent = show.description[language];
    count.textContent = t(episodes.length === 1 ? 'cityNow_cinemaOne' : 'cityNow_cinema', { n: episodes.length, released });
    start.hidden = !episodes.length;
    start.textContent = local('从第 1 集看起', 'Start with episode 1');
    filters.hidden = !episodes.length;
    venues.setAttribute('aria-label', local('对应场所', 'Location'));
    const ids = [...new Set(episodes.flatMap(ep => ep.venues))];
    venues.replaceChildren(new Option(local('全部场所', 'All locations'), ''),
      ...ids.map(id => new Option(placeName(id), id)));
    venues.value = filter;
    search.hidden = episodes.length <= 12;
    search.placeholder = local('搜索片名', 'Search titles');
    search.setAttribute('aria-label', search.placeholder);
    paintWall();
  }

  return {
    root, toggle, selected: () => selected, highlight, refreshWatched, setExpanded, localize: paint,
    showFacility(note) {
      body.prepend(note);
      body.scrollTop = 0;
      setExpanded(true);
    },
    focus(ep) {
      if (!ep) {
        if (!selected) select(episodesIn(show)[0]);
        return;
      }
      selected = ep;
      chooseShow(seriesFor(ep));
      select(ep);
    },
  };
}
