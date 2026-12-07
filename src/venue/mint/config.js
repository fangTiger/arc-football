import { classify } from '../../city/classify.js';
import { assemble } from '../../city/assemble.js';
import { BRIDGE_REASON_TOPICS, buildBridgeFilter, REGISTRY } from '../../city/registry.js';
import { backfill } from '../backfill.js';

export const MINT_SHIFT_MS = 600_000;
export const MINT_SYMBOLS = Object.freeze(['USDC', 'EURC']);
const MINUTES = MINT_SHIFT_MS / 60_000;

export function mintBackfillConfig({ net, head, blockSeconds, ...range }) {
  const registry = REGISTRY[net.key];
  const address = Object.keys(registry.contracts).filter(key => MINT_SYMBOLS.includes(registry.contracts[key].symbol));
  const topics = Object.keys(registry.events).filter(key => ['Mint', 'Burn'].includes(registry.events[key]));
  const bridgeFilter = buildBridgeFilter(net);
  // 证据查询只取判定原因用的 5 个事件，避免 MessageSent 占满字节上限。
  const companion = bridgeFilter && { ...bridgeFilter, topics: [BRIDGE_REASON_TOPICS] };
  return { id: 'mint:' + net.key, net, address, topics: [topics], head, blockSeconds, ...range, minutes: MINUTES,
    maxBytes: 60_000, strictMaxBytes: true, companion, pageBlocks: companion ? 600 : undefined };
}

/** 保留链上时间；只有调用方提供了真实的整笔日志时才可能校验到零地址转账。 */
export function adaptMintBackfill(logs, { net, now, companionFromBlock = Infinity }) {
  const registry = REGISTRY[net.key];
  const start = now - MINT_SHIFT_MS;
  const raw = logs.filter(log => !log?.removed).map(log => classify(log, registry))
    .filter(event => event && (event.blockTime == null || event.blockTime >= start || !Number.isFinite(start)));
  return assemble(raw).events.filter(event => event.kind === 'mint' || event.kind === 'burn')
    .map(event => {
      const reason = event.payload.reason === 'pending'
        ? (registry.bridge && event.block < companionFromBlock ? 'backfill' : 'other') : event.payload.reason;
      return { ...event, backfilled: true, payload: { ...event.payload, reason } };
    });
}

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
