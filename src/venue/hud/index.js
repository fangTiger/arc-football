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
  let state = {}, selected = null, chart = false, timer, lastTimer, ticker, lastTicker, report, controls;
  const render = description => renderNode(document, description);

  function close() {
    if (!selected && !chart) return false;
    if (selected) selected = null;
    else chart = false;
    paintDrawer();
    return true;
  }

  function select(action) {
    selected = action;
    paintDrawer();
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
    const resolved = selected && (state.actions?.find(action => actionKey(action) === actionKey(selected)) ??
      state.describeAction?.(selected) ?? selected);
    const content = resolved ? render(describeDetailCard(resolved, { net, close, select }))
      : chart && state.drawChart ? state.drawChart(document, select)
        : render(describeFeedList(state.actions ?? [], select));
    const focus = drawer.contains(document.activeElement) ? document.activeElement : null;
    if (!resolved && !chart) retainFeedRows(content);
    if (!state.drawChart || resolved) {
      drawer.replaceChildren(content);
      if (drawer.contains(focus)) focus.focus({ preventScroll: true });
      return;
    }
    const tabs = document.createElement('nav');
    tabs.className = 'venue-tabs';
    tabs.setAttribute('aria-label', t('venueFields'));
    for (const [active, label] of [[false, t('venueFeed')], [true, state.chartTitle]]) {
      const button = render({ ...node('button', label), onClick: () => { chart = active; paintDrawer(); } });
      button.setAttribute('aria-pressed', String(chart === active));
      tabs.append(button);
    }
    drawer.replaceChildren(tabs, content);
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

    const message = entries.join('\n');
    if (message !== lastTicker) {
      ticker?.remove();
      ticker = render(describeTicker(entries));
      root.append(ticker);
      lastTicker = message;
    }

    if (follow) {
      if (!controls) {
        controls = document.createElement('label');
        controls.className = 'venue-follow';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = follow.get();
        input.onchange = () => state.follow.set(input.checked);
        controls.append(input, document.createElement('span'));
        root.append(controls);
      }
      controls.lastElementChild.textContent = follow.label;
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
  return { root, update, tick, select, close, dispose() { root.remove(); } };
}
