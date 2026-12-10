import { backfill } from '../backfill.js';
import { adaptVaultLogs, vaultFilter } from './filters.js';

const MINUTES = 30;
const BLOCK_SECONDS = .5;
const PAGE_BLOCKS = MINUTES * 60 / BLOCK_SECONDS;

export function createVaultBackfill({ read = backfill, now = Date.now } = {}) {
  return async ({ net, retained = [], ...range }) => {
    const { address } = vaultFilter(net);
    const beforeBlock = range.signal ? Infinity : retained.reduce((first, { block }) => Math.min(first, block ?? Infinity), Infinity);
    const started = range.now ?? now();
    const { logs, head, ...status } = await read({
      id: 'vault:' + net.key, net, address, minutes: MINUTES,
      maxBytes: 80_000, strictMaxBytes: true, pageBlocks: PAGE_BLOCKS, beforeBlock, ...range,
      blockSeconds: range.blockSeconds ?? BLOCK_SECONDS, includeHead: true,
    });
    const events = adaptVaultLogs(logs, { net, beforeBlock, since: range.fromBlock == null ? started - MINUTES * 60_000 : undefined,
      until: started, at: block => started - (head - block) * (status.blockSeconds ?? BLOCK_SECONDS) * 1000 });
    const emptyReason = events.length ? undefined : !address.length ? 'unsupported' : status.truncated ? 'limit' : 'noLogs';
    return { ...status, ...(range.signal && { head }), events, ...(emptyReason && { emptyReason }) };
  };
}
