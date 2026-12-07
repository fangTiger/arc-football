import { bus } from '../../bus.js';
import { attachTransferCache, createTransferCache } from './transfers.js';

export const beatCache = createTransferCache({ max: 600 });
export let beatCoveredFromBlock;
let attached = false;

export function startBeatCache() {
  if (attached) return;
  attached = true;
  attachTransferCache(bus, beatCache);
  bus.on('city:events', ({ ranges }) => {
    const from = ranges?.primary?.from;
    if (Number.isSafeInteger(from) && from >= 0) {
      beatCoveredFromBlock = Math.min(beatCoveredFromBlock ?? from, from);
    }
  });
}
