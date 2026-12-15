import './copy.js';
import './style.css';
import { bus } from '../../bus.js';
import { t } from '../../world/i18n-city.js';
import { defineVenue } from '../define.js';
import { HOUR_MS } from '../hourly.js';
import { createPeriod } from '../period.js';
import { councilHud, councilReport } from './hud.js';
import { recordCouncilVisit } from './map-record.js';
import { createCouncilState, proposerLabel } from './rules.js';
import { createInterior } from './scene.js';
import { createCouncilSource } from './source.js';

export async function loadCouncil(net) {
  let state = createCouncilState(), period, report, source, scene, open, lastRender;
  const venue = await defineVenue({
    id: 'council',
    hud: () => councilHud(state, source.status(), period.current, report, open),
    load: async () => ({ createInterior({ engine, showDetail, refreshHud, showReport, recordActivity }) {
      scene = createInterior({ engine, showDetail });
      let notice;
      function roll() {
        const snapshot = period.roll();
        if (!snapshot) return;
        state.resetPeriod();
        scene.paint(state);
        if (snapshot.data?.observed) {
          report = snapshot;
          open();
        }
        refreshHud();
      }
      open = () => showReport(() => councilReport(report, net));
      period = createPeriod({ lengthMs: HOUR_MS, snapshot: () => state.summary() });
      source = createCouncilSource({
        net,
        onBlocks(blocks, live) {
          roll();
          const previous = state.recent[0];
          state.add(blocks, period.current.start);
          recordActivity(blocks.map(({ height, at }) => ({ key: 'block:' + height, block: height, at })));
          const block = state.recent[0];
          scene.paint(state);
          const animate = live && block.at >= period.current.start;
          scene.move(previous, block, state.seats, animate);
          if (live) for (const observed of blocks) {
            if (observed.height > (previous?.height ?? -1) && observed.at >= period.current.start) {
              bus.emit('season:council-block', observed);
            }
          }
          if (animate && previous && previous.proposer !== block.proposer) bus.emit('market:sound', { place: 'council', kind: 'councilGavel' });
        },
        onStatus: refreshHud,
      });
      return {
        ...scene,
        seasonCouncil: () => state,
        resetHudOnSuspend: true,
        mountHud(overlay) {
          notice = document.createElement('p');
          notice.className = 'council-notice';
          overlay.append(notice);
        },
        localize() {
          notice.textContent = t('councilNotice');
          scene.paint(state);
        },
        resume() {
          state = createCouncilState();
          period = createPeriod({ lengthMs: HOUR_MS, snapshot: () => state.summary() });
          report = undefined;
          scene.reset();
          scene.paint(state);
          void source.start();
        },
        suspend() {
          source.stop();
          recordCouncilVisit({ proposers: state.proposerCount() });
        },
        update() { roll(); scene.update(); },
      };
    } }),
  })();

  const debug = window.__debug ??= {};
  const previous = debug.venue;
  debug.venue = name => {
    if (name !== 'council') return previous?.(name);
    const place = debug.place?.();
    if (place?.current === name && !place.transition) lastRender = place.render;
    const score = state.summary();
    score.rows = score.rows.map(row => ({ ...row, proposer: proposerLabel(row.proposer) }));
    return { seats: state.seats.size, proposers: state.proposerCount(), score,
      ...source?.status(), ...scene?.stats(), render: lastRender };
  };
  return venue;
}
