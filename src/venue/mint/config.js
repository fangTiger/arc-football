import { backfill } from '../backfill.js';
import { adaptMintBackfill, mintBackfillConfig } from './filters.js';

export { adaptMintBackfill, mintBackfillConfig, MINT_SHIFT_MS, MINT_SYMBOLS } from './filters.js';

/** 同页复用请求及适配结果，调用方传入城市总线观测的出块间隔。 */
export function createMintBackfill({ read = backfill, now = Date.now } = {}) {
  const visits = new Map();
  return options => {
    const { net } = options;
    if (options.signal || !visits.has(net.key)) {
      const started = options.now ?? now();
      const result = read(mintBackfillConfig(options)).then(({ logs, companionFromBlock, ...status }) => {
        const events = adaptMintBackfill(logs, { net, now: options.fromBlock == null ? started : undefined, companionFromBlock });
        if (!events.length) {
          status.emptyReason = status.companionFailed ? 'bridge-incomplete'
            : status.truncated ? 'byte-limit' : logs.length ? 'no-matching-events' : 'no-logs';
        }
        return { ...status, events };
      });
      if (options.signal) return result;
      visits.set(net.key, result);
      void result.catch(() => visits.delete(net.key));
    }
    return visits.get(net.key);
  };
}
