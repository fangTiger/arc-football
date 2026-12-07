import { bus } from '../../bus.js';
import { attachTransferCache, createTransferCache } from './transfers.js';

export const beatCache = createTransferCache({ max: 600 });
let detach;

export function startBeatCache() {
  detach ??= attachTransferCache(bus, beatCache);
}
