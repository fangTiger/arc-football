import { assemble } from '../../city/assemble.js';
import { classify } from '../../city/classify.js';
import { REGISTRY } from '../../city/registry.js';
import { backfill } from '../backfill.js';

const MINUTES = 30;
const BLOCK_SECONDS = .5;
const PAGE_BLOCKS = MINUTES * 60 / BLOCK_SECONDS;

export function createVaultBackfill({ read = backfill, now = Date.now } = {}) {
  return async ({ net, retained = [], ...range }) => {
    const registry = REGISTRY[net.key];
    const address = Object.keys(registry?.bridge?.contracts ?? {}).filter(key => registry.bridge.contracts[key].role === 'gateway');
    const beforeBlock = range.signal ? Infinity : retained.reduce((first, { block }) => Math.min(first, block ?? Infinity), Infinity);
    const started = range.now ?? now();
    const { logs, head, ...status } = await read({
      id: 'vault:' + net.key, net, address, minutes: MINUTES, blockSeconds: BLOCK_SECONDS,
      maxBytes: 80_000, strictMaxBytes: true, pageBlocks: PAGE_BLOCKS, beforeBlock, ...range, blockSeconds: range.blockSeconds ?? BLOCK_SECONDS,
      includeHead: true,
    });
    const start = started - MINUTES * 60_000;
    const raw = logs.map(log => classify(log, registry)).filter(event => event && event.block < beforeBlock)
      .map(event => ({ ...event, blockTime: event.blockTime ?? started - (head - event.block) * (status.blockSeconds ?? BLOCK_SECONDS) * 1000 }))
      .filter(event => (range.fromBlock != null || event.blockTime >= start) && event.blockTime <= started);
    const events = assemble(raw).events.filter(event => event.kind === 'vault');
    const emptyReason = events.length ? undefined : !address.length ? 'unsupported' : status.truncated ? 'limit' : 'noLogs';
    return { ...status, ...(range.signal && { head }), events, ...(emptyReason && { emptyReason }) };
  };
}
