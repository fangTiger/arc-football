import { NETS } from '../src/config.js';
import { RECENT_BLOCKS } from '../src/chain/recent-contract.js';
import { adaptBridgeBackfill, bridgeSnapshotFilter } from '../src/venue/bridge/filters.js';
import { LAUNCH_FILTER, parseLaunch } from '../src/venue/launchpad/filters.js';
import { POST_FILTER } from '../src/venue/post/filters.js';
import { parsePost } from '../src/venue/post/rules.js';
import { DOCK_FILTERS, parseLiquidity } from '../src/venue/dock/filters.js';
import { EXCHANGE_FILTERS, parseExchange } from '../src/venue/exchange/filters.js';

const adapt = parse => (logs, at) => logs.map(log => parse(log, { now: at(log), animate: false })).filter(Boolean);

export const recentSources = {
  launchpad: { filters: [LAUNCH_FILTER], blocks: RECENT_BLOCKS, adapt: adapt(parseLaunch) },
  bridge: { filters: [bridgeSnapshotFilter(NETS.mainnet)], blocks: RECENT_BLOCKS,
    adapt: (logs, at, fromBlock) => adaptBridgeBackfill(logs.map(log => log.blockTimestamp != null ? log : {
      ...log, blockTimestamp: '0x' + Math.floor(at(log) / 1000).toString(16),
    }), { net: NETS.mainnet, fromBlock }) },
  post: { filters: [POST_FILTER], blocks: 200, adapt: adapt((log, { now }) => parsePost(log, now)),
    count: event => event.kind !== 'account' },
  dock: { filters: DOCK_FILTERS, blocks: 350, adapt: adapt(parseLiquidity) },
  exchange: { filters: EXCHANGE_FILTERS, blocks: 120, adapt: adapt(parseExchange), count: event => event.kind !== 'listing' },
};
