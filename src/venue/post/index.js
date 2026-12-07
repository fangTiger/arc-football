import { latestCityQueryState } from '../../city/query-state.js';
import { loadMarketVenue } from '../market-venue.js';
import { createLiveQuery } from '../live-query.js';
import { postFollow } from '../camera-follow.js';
import { configurePost } from './config.js';
import { postHud, postReport } from './hud.js';
import { postSummary, tallyIntents } from './rules.js';
import { createInterior } from './scene.js';
import './style.css';

export function loadPost(net) {
  const config = configurePost(net);
  let board, update;
  const query = createLiveQuery({
    net, query: config.boardQuery,
    apply(types, _now, { from, to }) {
      board = { counts: tallyIntents(types), blocks: to - from + 1, blockSeconds: latestCityQueryState(net.key)?.blockSeconds ?? .55 };
      update?.(board);
    },
    onSkip(blocks) {
      board = { skipped: true, blocks };
      update?.(board);
    },
  });
  return loadMarketVenue('post', config, context => {
    const { runtime, refreshHud } = context;
    runtime.board = board;
    runtime.follow = postFollow;
    const interior = createInterior(context);
    return {
      ...interior,
      resume() {
        interior.resume();
        update = next => {
          runtime.board = next;
          interior.localize();
          refreshHud();
        };
        void query.start();
      },
      suspend() {
        query.stop();
        update = undefined;
        interior.suspend();
      },
      stats: () => ({ ...interior.stats(), boardQuery: query.status(), board: runtime.board }),
    };
  }, postHud, postSummary, postReport, { periodTitle: 'postShift' });
}
