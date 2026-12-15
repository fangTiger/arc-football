import '../market-copy.js';
import './copy.js';
import './map-copy.js';
import './style.css';
import { t } from '../../world/i18n-city.js';
import { loadMarketVenue } from '../market-venue.js';
import { launchpadHud } from './hud.js';
import { createMetadataReader } from './names.js';
import { configureLaunchpad, createTransferReader } from './source.js';
import { launchpadInitial, launchpadSummary, localMidnight } from './rules.js';
import { rememberLaunchpadDay } from './daily-count.js';
import { createInterior } from './scene.js';

export function loadLaunchpad(net) {
  let mounted;
  const metadata = createMetadataReader(net, () => mounted?.repaint());
  const transfers = createTransferReader(net, events => mounted?.applyDetails(events), () => mounted?.refreshHud());
  return loadMarketVenue('launchpad', configureLaunchpad(net), context => {
    const { runtime, refreshHud, applyDetails } = context;
    const scene = createInterior(context);
    mounted = { applyDetails, refreshHud, repaint() { scene.repaint(); refreshHud(); } };
    let controller, notice, state = launchpadInitial;
    runtime.page = 0;
    runtime.names = metadata.names;
    runtime.senders = metadata.senders;
    runtime.sender = metadata.sender;
    runtime.senderLoading = metadata.senderLoading;
    runtime.transferStats = transfers.stats;
    runtime.setPage = page => { runtime.page = page; scene.repaint(); refreshHud(); };

    function observe(actions = []) {
      if (!controller) return;
      transfers.update(state.launches, actions.filter(action => action.animate));
      metadata.queue(state.launches.keys());
    }

    return {
      ...scene,
      seasonName: address => metadata.names.get(address)?.name,
      resetHudOnSuspend: true,
      mountHud(overlay) {
        notice = document.createElement('p');
        notice.className = 'launchpad-notice';
        overlay.querySelector('.venue-hud').append(notice);
      },
      localize() {
        notice.textContent = t('launchpadNotice');
        scene.localize();
      },
      apply(actions, next) {
        state = next;
        scene.apply(actions, next);
        observe(actions);
      },
      resume() {
        controller = new AbortController();
        runtime.page = 0;
        metadata.start(controller.signal);
        transfers.start(controller.signal);
        scene.resume();
        observe();
      },
      suspend() {
        controller?.abort();
        controller = undefined;
        scene.suspend();
      },
      stats: () => ({ ...scene.stats(), transfers: transfers.stats() }),
      dispose() { mounted = undefined; scene.dispose(); },
    };
  }, (data, runtime) => {
    const now = Date.now();
    const { today } = launchpadSummary(data.state, now);
    rememberLaunchpadDay(net.key, localMidnight(now), now, today, data.backfill?.stage === 'complete');
    return launchpadHud(data, runtime);
  }, state => {
    const { ranked, counts, ...summary } = launchpadSummary(state, Date.now());
    return summary;
  }, undefined, { periodTitle: 'cityPlace_launchpad' });
}
