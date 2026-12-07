import { createFollowToggle } from './follow.js';
import { describeDetailCard } from './detail-card.js';
import { describeFeedList } from './feed-list.js';
import { node, renderNode } from './nodes.js';
import { describeScoreboard } from './scoreboard.js';
import { describeTicker } from './ticker.js';
import { t } from '../../world/i18n-city.js';
import './hud.css';

const actionKey = ({ ref }) => ref ? ref.tx + ':' + ref.logIndex : null;

export function createVenueHud({ net, document = globalThis.document } = {}) {
  const root = document.createElement('section');
  root.className = 'venue-hud';
  const drawer = document.createElement('aside');
  drawer.className = 'venue-drawer';
  let cleanupChart;
  let state = {}, selected = null, chart = 0, timer, lastTimer, ticker, lastTicker, report, controls;
  const render = description => renderNode(document, description);

  function close() {
    if (!selected && !chart) return false;
    if (selected) {
      selected = null;
      state.onClose?.();
    }
    else chart = 0;
    paintDrawer();
    return true;
  }

  function select(action) {
    selected = action;
    paintDrawer();
    drawer.scrollTop = 0;
    state.onSelect?.(action);
  }

  function retainFeedRows(content) {
    const nextList = content.querySelector('ol');
    if (!nextList) return;
    const previous = new Map([...drawer.querySelectorAll('.venue-feed li[data-action]')].map(row => [row.dataset.action, row]));
    for (const row of [...nextList.children]) {
      const old = previous.get(row.dataset.action);
      if (!old) continue;
      const button = old.firstElementChild, next = row.firstElementChild;
      if (button.children.length !== next.children.length) continue;
      if (next.children.length) {
        [...next.children].forEach(({ textContent, className }, index) => {
          const column = button.children[index];
          if (column.textContent !== textContent) column.textContent = textContent;
          if (column.className !== className) column.className = className;
        });
      } else if (button.textContent !== next.textContent) button.textContent = next.textContent;
      row.replaceWith(old);
    }
  }

  function paintDrawer() {
    cleanupChart?.();
    cleanupChart = null;
    const charts = state.tabs ?? (state.drawChart ? [{ label: state.chartTitle, draw: state.drawChart }] : []);
    const selectedKey = selected && actionKey(selected);
    const resolved = selected && ((!selected.member && selectedKey && state.actions?.find(action => actionKey(action) === selectedKey)) ||
      state.describeAction?.(selected) || selected);
    const focus = drawer.contains(document.activeElement) ? document.activeElement : null;
    let content;
    if (resolved) {
      content = render(describeDetailCard(resolved, { net, close, select }));
      const key = actionKey(resolved);
      if (key && drawer.firstElementChild?.dataset.action === key) {
        const previous = drawer.querySelectorAll('details');
        content.querySelectorAll('details').forEach((detail, index) => { detail.open = previous[index]?.open ?? false; });
      }
      if (key) content.dataset.action = key;
    }
    else if (chart && charts[chart - 1]) {
      const result = charts[chart - 1].draw(document, select);
      content = result.root ?? result;
      cleanupChart = result.dispose;
    } else {
      content = render(describeFeedList(state.actions ?? [], select, state.feedTitle));
      if (state.feedNotice) {
        const notice = render({ ...node('p', state.feedNotice), className: 'venue-feed-notice', live: 'polite' });
        content.firstElementChild.after(notice);
      }
      retainFeedRows(content);
    }
    const scroll = resolved ? drawer.scrollTop : 0;
    if ((!charts.length && !state.feedTab) || resolved) drawer.replaceChildren(content);
    else {
      const tabs = document.createElement('nav');
      tabs.className = 'venue-tabs';
      tabs.setAttribute('aria-label', t('venueFields'));
      [state.feedTab ?? state.feedTitle ?? t('venueFeed'), ...charts.map(item => item.label)].forEach((label, index) => {
        const button = render({ ...node('button', label), onClick: () => { chart = index; paintDrawer(); } });
        button.setAttribute('aria-pressed', String(chart === index));
        tabs.append(button);
      });
      drawer.replaceChildren(tabs, content);
    }
    drawer.scrollTop = scroll;
    if (drawer.contains(focus)) focus.focus({ preventScroll: true });
  }

  function tick() {
    if (!timer) return;
    const value = state.countdown.read();
    if (value !== lastTimer) timer.textContent = lastTimer = value;
  }

  function update(next) {
    state = next;
    const { title, metrics, ticker: entries = [], countdown, follow, shiftReport } = state;
    const previousScore = root.querySelector('.venue-scoreboard');
    const score = render(describeScoreboard(title, countdown ? [...metrics, { label: countdown.label, value: '' }] : metrics));
    if (previousScore) previousScore.replaceWith(score);
    else root.prepend(score);
    timer = countdown ? score.querySelector('dd:last-child') : null;
    lastTimer = undefined;
    tick();

    const message = entries === false ? null : t('venueRecent') + entries.join('\n');
    if (message !== lastTicker) {
      ticker?.remove();
      ticker = message === null ? null : render(describeTicker(entries));
      if (ticker) root.append(ticker);
      lastTicker = message;
    }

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
    paintDrawer();
  }

  root.append(drawer);
  function suspend() {
    cleanupChart?.();
    cleanupChart = null;
  }

  return { root, update, tick, select, close, suspend, showTab(index) { selected = null; chart = index; paintDrawer(); }, dispose() { suspend(); root.remove(); } };
}
