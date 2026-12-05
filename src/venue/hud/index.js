import { bus } from '../../bus.js';
import { describeDetailCard } from './detail-card.js';
import { describeFeedList } from './feed-list.js';
import { renderNode } from './nodes.js';
import { describeScoreboard } from './scoreboard.js';
import { describeTicker } from './ticker.js';
import './hud.css';

export function createVenueHud({ net, document = globalThis.document } = {}) {
  const root = document.createElement('section');
  root.className = 'venue-hud';
  const drawer = document.createElement('aside');
  drawer.className = 'venue-drawer';
  let state = {}, selected = null;
  function close() {
    if (!selected) return false;
    selected = null;
    paintDrawer();
    return true;
  }

  function paintDrawer() {
    const content = selected
      ? describeDetailCard(selected, { net, close }) : describeFeedList(state.actions ?? [], action => {
        selected = action; paintDrawer();
      });
    drawer.replaceChildren(renderNode(document, content));
  }

  function paint() {
    const { title, metrics, ticker = [] } = state;
    root.replaceChildren(renderNode(document, describeScoreboard(title, metrics)),
      renderNode(document, describeTicker(ticker)), drawer);
    paintDrawer();
  }

  const localize = bus.on('lang', paint);
  paint();
  return {
    root,
    update(next) { state = next; paint(); },
    close,
    dispose() { localize(); root.remove(); },
  };
}
