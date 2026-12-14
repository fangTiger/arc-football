import { createHudCollapse } from './collapse.js';
import { createFollowToggle } from './follow.js';
import { describeDetailCard } from './detail-card.js';
import { describeFeedList, feedActionKey as actionKey } from './feed-list.js';
import { node, renderNode } from './nodes.js';
import { describeScoreboard } from './scoreboard.js';
import { describeTicker } from './ticker.js';
import { createLazyTxAnatomy as createTxAnatomy } from './tx-anatomy-lazy.js';
import { isTxHash } from '../rules.js';
import { t } from '../../world/i18n-city.js';
import './hud.css';
import '../../ui/hud-scroll.css';
import './collapse.css';

const controlsSelector = 'button, a[href], summary, input, select, textarea';

function focusKey(element, drawer) {
  const row = element.closest('[data-action]');
  const section = row ?? element.closest('.venue-tabs, .venue-detail, .venue-drawer-content > section') ?? drawer;
  return [row?.dataset.action, section.className, [...section.querySelectorAll(controlsSelector)].indexOf(element)].join(':');
}

export function createVenueHud({ net, goToPlace, openLookup, onSelectionChange, document = globalThis.document } = {}) {
  const root = document.createElement('section');
  root.className = 'venue-hud';
  const drawer = document.createElement('aside');
  drawer.className = 'venue-drawer';
  const drawerContent = document.createElement('div');
  drawerContent.className = 'venue-drawer-content';
  drawer.append(drawerContent);
  const drawerToggle = createHudCollapse('drawer', document);
  drawerToggle.attach(drawer);
  const scoreToggle = createHudCollapse('scoreboard', document);
  const tickerToggle = createHudCollapse('ticker', document);
  let cleanupChart, anatomy, anatomyTx, legend, facilityNote;
  let state = {}, selected = null, chart = 0, timer, lastTimer, ticker, lastTicker, report, controls, status, quietScore, quietFeed;
  const render = description => renderNode(document, description);

  function close() {
    if (!selected && !chart && !facilityNote) return false;
    facilityNote = undefined;
    if (selected) {
      selected = null;
      state.onClose?.();
    }
    else chart = 0;
    onSelectionChange?.();
    paintDrawer();
    return true;
  }

  function select(action) {
    onSelectionChange?.();
    selected = action;
    facilityNote = undefined;
    drawerToggle.expand();
    paintDrawer();
    drawer.scrollTop = 0;
    state.onSelect?.(action);
    return true;
  }

  function paintDrawer(preserveScroll = false) {
    cleanupChart?.();
    cleanupChart = quietFeed = null;
    const charts = state.tabs ?? (state.drawChart ? [{ label: state.chartTitle, draw: state.drawChart }] : []);
    const selectedKey = selected && actionKey(selected);
    const resolved = selected && ((!selected.member && selectedKey && (state.actions?.find(action => actionKey(action) === selectedKey)
      ?? state.previousActions?.find(action => actionKey(action) === selectedKey))) ||
      state.describeAction?.(selected) || selected);
    const focus = drawerContent.contains(document.activeElement) ? focusKey(document.activeElement, drawerContent) : null;
    const tx = resolved?.ref?.tx;
    if (tx !== anatomyTx) {
      anatomyTx = tx;
      anatomy = net && isTxHash(tx) ? createTxAnatomy({ net, hash: tx, t, goToPlace, venue: true }) : null;
    }
    let content;
    if (resolved) {
      content = render(describeDetailCard(resolved, { net, close, select, anatomy, openLookup }));
      const key = actionKey(resolved);
      if (key && drawerContent.firstElementChild?.dataset.action === key) {
        const previous = drawerContent.querySelectorAll('details:not(.tx-anatomy)');
        content.querySelectorAll('details:not(.tx-anatomy)').forEach((detail, index) => { detail.open = previous[index]?.open ?? false; });
        const transaction = content.querySelector('.tx-anatomy');
        if (transaction) transaction.open = drawerContent.querySelector('.tx-anatomy')?.open ?? false;
      }
      if (key) content.dataset.action = key;
    }
    else if (chart && charts[chart - 1]) {
      const result = charts[chart - 1].draw(document, select);
      content = result.root ?? result;
      cleanupChart = result.dispose;
    } else {
      content = state.feedGroups
        ? render(node('div', null, state.feedGroups.map(({ title, actions }) => describeFeedList(actions, select, title))))
        : render(describeFeedList(state.actions ?? [], select, state.feedTitle,
          state.quietEmpty && state.quiet ? state.quiet : state.loading ? t('venueLoadingRecent') : state.feedEmpty, state.previousActions));
      if (state.quietEmpty && !state.actions?.length) quietFeed = content.querySelector('p');
      if (state.feedNotice) {
        const notice = render({ ...node('p', state.feedNotice), className: 'venue-feed-notice', live: 'polite' });
        const heading = content.querySelector('h3');
        if (heading) heading.after(notice);
        else content.prepend(notice);
      }

    }
    const scroll = resolved || preserveScroll ? drawer.scrollTop : 0;
    const sections = facilityNote ? [facilityNote, content] : [content];
    if ((!charts.length && !state.feedTab) || resolved) drawerContent.replaceChildren(...sections);
    else {
      const tabs = document.createElement('nav');
      tabs.className = 'venue-tabs';
      tabs.setAttribute('aria-label', t('venueFields'));
      [state.feedTab ?? state.feedTitle ?? t('venueFeed'), ...charts.map(item => item.label)].forEach((label, index) => {
        const button = render({ ...node('button', label), onClick: () => showTab(index) });
        button.setAttribute('aria-pressed', String(chart === index));
        tabs.append(button);
      });
      drawerContent.replaceChildren(tabs, ...sections);
    }
    drawer.scrollTop = scroll;
    if (focus) {
      const replacement = [...drawerContent.querySelectorAll(controlsSelector)].find(control => focusKey(control, drawerContent) === focus);
      replacement?.focus({ preventScroll: true });
    }
  }

  function tick() {
    if (!timer) return;
    const value = state.countdown.read();
    if (value !== lastTimer) timer.textContent = lastTimer = value;
  }

  function updateQuiet(text) {
    state.quiet = text;
    if (quietScore && quietScore.textContent !== text) quietScore.textContent = text;
    if (quietFeed && text && quietFeed.textContent !== text) quietFeed.textContent = text;
  }

  function update(next) {
    state = next;
    const { title, metrics, loading, coverage, ticker: entries = [], tickerSeparator, countdown, follow, shiftReport } = state;
    const previousScore = root.querySelector('.venue-scoreboard');
    const values = loading ? [] : metrics;
    const score = render(describeScoreboard(title, countdown ? [...values, { label: countdown.label, value: '' }] : values, {
      coverage, quiet: state.quiet, loading: loading && t('venueLoadingRecent'),
    }));
    root.prepend(score);
    scoreToggle.attach(score);
    previousScore?.remove();
    drawerToggle.refresh();
    quietScore = score.querySelector('.venue-score-quiet');
    timer = countdown ? score.querySelector('dd:last-child') : null;
    lastTimer = undefined;
    tick();

    const message = entries === false ? null : t('venueRecent') + entries.join('\n');
    if (message !== lastTicker) {
      const previousTicker = ticker;
      ticker = message === null ? null : render(describeTicker(entries, tickerSeparator));
      if (ticker) {
        root.append(ticker);
      }
      if (ticker && entries.length) tickerToggle.attach(ticker);
      else tickerToggle.detach();
      previousTicker?.remove();
      lastTicker = message;
    } else if (entries.length) tickerToggle.refresh();

    legend?.remove();
    legend = state.legend ? render(state.legend) : null;
    if (legend) root.append(legend);

    if (follow) {
      if (!controls) {
        controls = createFollowToggle(document, checked => state.follow.set(checked));
        root.append(controls);
      }
      controls.firstElementChild.checked = follow.get();
      controls.lastElementChild.textContent = follow.label ?? t('venueCameraFollow');
    }
    if (shiftReport) {
      if (!report) {
        report = render({ ...node('button', ''), className: 'venue-shift-report', onClick: () => state.shiftReport.open() });
        root.append(report);
      }
      report.textContent = shiftReport.label;
    }
    if (report) report.hidden = !shiftReport;
    if (state.status) {
      if (!status) {
        status = render({ ...node('p'), className: 'venue-status-toast', live: 'polite' });
        root.append(status);
      }
      if (status.textContent !== state.status) status.textContent = state.status;
    }
    if (status) status.hidden = !state.status;
    paintDrawer(state.preserveDrawerScroll);
  }

  root.append(drawer);
  function suspend(reset) {
    facilityNote = undefined;
    if (reset) { onSelectionChange?.(); selected = null; chart = 0; anatomy = null; anatomyTx = undefined; }
    cleanupChart?.();
    cleanupChart = null;
  }

  function dispose() {
    suspend();
    for (const toggle of [drawerToggle, scoreToggle, tickerToggle]) toggle.detach();
    root.remove();
  }

  function showTab(index, note) {
    onSelectionChange?.();
    const hadSelection = Boolean(selected);
    facilityNote = note;
    selected = null;
    if (hadSelection) state.onClose?.();
    chart = index;
    drawerToggle.expand();
    paintDrawer();
    return true;
  }

  return { root, update, updateQuiet, tick, select, close, suspend, dispose, showTab };
}
