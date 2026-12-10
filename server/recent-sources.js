import { NETS } from '../src/config.js';
import { RECENT_BLOCKS } from '../src/chain/recent-contract.js';
import { adaptBridgeBackfill, bridgeSnapshotFilter } from '../src/venue/bridge/filters.js';
import { LAUNCH_FILTER, parseLaunch } from '../src/venue/launchpad/filters.js';
import { POST_FILTER } from '../src/venue/post/filters.js';
import { parsePost } from '../src/venue/post/rules.js';
import { DOCK_FILTERS, parseLiquidity } from '../src/venue/dock/filters.js';
import { EXCHANGE_FILTERS, parseExchange } from '../src/venue/exchange/filters.js';

import { mintFilter, adaptMintBackfill } from '../src/venue/mint/filters.js';
import { vaultFilter, adaptVaultLogs } from '../src/venue/vault/filters.js';
import { fxFilter, classifyFxLogs } from '../src/venue/fx/filters.js';
import { lighthouseFilter, adaptWhales } from '../src/venue/lighthouse/filters.js';
import { adaptVendingEvents, classifyVendingLogs, vendingAuthorizationFilter, vendingTransferFilters } from '../src/venue/vending/filters.js';
import { BAZAAR_FILTERS } from '../src/venue/bazaar/filters.js';
import { parseSwap } from '../src/venue/bazaar/swap.js';
import { KEYS_FILTERS } from '../src/venue/keys/filters.js';
import { parseApproval } from '../src/venue/keys/approval.js';
import { GOLD_RECENT_FILTER } from '../src/venue/gold/filters.js';
import { parseGold } from '../src/venue/gold/rules.js';
import { APARTMENT_FILTERS } from '../src/venue/apartments/filters.js';
import { parseApartment } from '../src/venue/apartments/rules.js';
import { WORKSHOP_FILTER, parseWorkshop } from '../src/venue/workshop/filters.js';
import { LENDING_FILTERS, parseLending } from '../src/venue/lending/filters.js';
import { AGENT_FILTERS, parseAgent } from '../src/venue/agents/filters.js';
import { GALLERY_FILTERS, parseMint as parseGalleryMint } from '../src/venue/gallery/filters.js';

const net = NETS.mainnet;
const stamped = (logs, at) => logs.map(log => log.blockTimestamp != null ? log : {
  ...log, blockTimestamp: '0x' + Math.floor(at(Number(log.blockNumber)) / 1000).toString(16),
});
const adapt = parse => (logs, at) => logs.map(log => parse(log, { now: at(Number(log.blockNumber)), animate: false })).filter(Boolean);

export const recentSources = {
  launchpad: { filters: [LAUNCH_FILTER], blocks: RECENT_BLOCKS, adapt: adapt(parseLaunch) },
  bridge: { filters: [bridgeSnapshotFilter(net)], blocks: RECENT_BLOCKS,
    adapt: (logs, at, fromBlock) => adaptBridgeBackfill(stamped(logs, at), { net, fromBlock }) },
  post: { filters: [POST_FILTER], blocks: 200, adapt: adapt((log, { now }) => parsePost(log, now)),
    count: event => event.kind !== 'account' },
  dock: { filters: DOCK_FILTERS, blocks: 350, adapt: adapt(parseLiquidity) },
  exchange: { filters: EXCHANGE_FILTERS, blocks: 120, mapBlocks: 150, adapt: adapt(parseExchange), count: event => event.kind !== 'listing' },
  mint: { filters: [mintFilter(net)], blocks: RECENT_BLOCKS,
    adapt: (logs, at) => adaptMintBackfill(stamped(logs, at), { net }) },
  vault: { filters: [vaultFilter(net)], blocks: RECENT_BLOCKS, adapt: (logs, at) => adaptVaultLogs(logs, { net, at }) },
  fx: { filters: [fxFilter(net)], blocks: RECENT_BLOCKS, adapt: (logs, at) => classifyFxLogs(logs, { net, at }),
    count: event => event.kind === 'fx.step1' },
  lighthouse: { filters: [lighthouseFilter(net)], blocks: 240, adapt: (logs, at) => adaptWhales(logs, { net, at }) },
  vending: { filters: [vendingAuthorizationFilter(net)], blocks: 240, mapRequests: 2,
    extraFilters(logs, at) {
      return vendingTransferFilters(classifyVendingLogs(logs, { net, at }).filter(event => event.kind === 'usdc.auth'));
    },
    adapt: (logs, at) => adaptVendingEvents(classifyVendingLogs(logs, { net, at })) },
  bazaar: { filters: BAZAAR_FILTERS, blocks: 240, adapt: adapt(parseSwap) },
  keys: { filters: KEYS_FILTERS, blocks: 240, adapt: adapt(parseApproval) },
  gold: { filters: [GOLD_RECENT_FILTER], blocks: 240, adapt: adapt(parseGold) },
  apartments: { filters: APARTMENT_FILTERS, blocks: 240, adapt: adapt(parseApartment), count: event => event.kind !== 'before' },
  workshop: { filters: [WORKSHOP_FILTER], blocks: RECENT_BLOCKS, adapt: adapt(parseWorkshop) },
  lending: { filters: LENDING_FILTERS, blocks: RECENT_BLOCKS, adapt: adapt(parseLending) },
  agents: { filters: AGENT_FILTERS, blocks: RECENT_BLOCKS, adapt: adapt(parseAgent) },
  gallery: { filters: GALLERY_FILTERS, blocks: 240, adapt: adapt(parseGalleryMint) },
};
