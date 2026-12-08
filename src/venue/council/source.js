import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { address } from '../log-fields.js';

const INTERVAL = 2000;
const HISTORY_BLOCKS = 40;
const HISTORY_BYTES = 80_000;

function quantity(value) {
  const number = typeof value === 'string' && /^0x[\da-f]+$/i.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(number) ? number : null;
}

export function parseHeader(header) {
  const proposer = address(header?.miner);
  const height = quantity(header?.number);
  const seconds = quantity(header?.timestamp);
  const gasUsed = quantity(header?.gasUsed);
  if (!proposer || height == null || seconds == null || seconds > 8.64e12 ||
      gasUsed == null || !Array.isArray(header.transactions)) return null;
  return { proposer, height, at: seconds * 1000, gasUsed, transactions: header.transactions.length };
}

export function createCouncilSource({
  net, onBlocks, onStatus, rpc = readRpc, clock = () => performance.now(),
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
}) {
  let visit, metrics = {};
  const status = () => ({ ...metrics, backfill: { ...metrics.backfill }, running: Boolean(visit) });

  async function read(active, tag, limit, routing) {
    active.signal.throwIfAborted();
    const history = tag !== 'latest';
    metrics.requests++;
    if (history) metrics.backfill.requests++;
    const count = bytes => {
      if (active.signal.aborted) return;
      metrics.bytes += bytes;
      if (history) metrics.backfill.bytes += bytes;
    };
    let result;
    try {
      result = await rpc(net.rpc, 'eth_getBlockByNumber', [tag, false], 5000,
        count, limit, active.signal, { singleAttempt: true, ...routing });
    } catch (error) {
      // 超限时响应被截断，历史预算剩余部分按耗尽记账。
      if (error.code === RPC_RESPONSE_LIMIT && limit != null) count(limit);
      throw error;
    }
    active.signal.throwIfAborted();
    const block = parseHeader(result);
    if (!block || (history && Number(tag) !== block.height)) throw new TypeError('议事厅区块头响应无效');
    return block;
  }

  async function backfill(active, head) {
    const blocks = [];
    const history = metrics.backfill;
    const target = Math.min(HISTORY_BLOCKS, head.height);
    history.status = 'loading';
    try {
      for (let offset = 1; offset <= target; offset++) {
        if (history.bytes >= HISTORY_BYTES) break;
        const tag = '0x' + (head.height - offset).toString(16);
        blocks.push(await read(active, tag, HISTORY_BYTES - history.bytes, { immutable: true, head: head.height }));
      }
    } catch (error) {
      if (active.signal.aborted) return;
      history.status = blocks.length || error.code === RPC_RESPONSE_LIMIT ? 'ready' : 'error';
    }
    if (active.signal.aborted) return;
    history.events = blocks.length;
    history.truncated = blocks.length < target;
    if (history.status === 'loading') history.status = 'ready';
    metrics.observed += blocks.length;
    onBlocks([...blocks.reverse(), ...active.initial], false);
    active.initial = null;
    onStatus?.(status());
  }

  async function poll(active) {
    if (active.signal.aborted) return;
    const startedAt = clock();
    let filling;
    try {
      const block = await read(active, 'latest');
      const previous = metrics.cursor;
      if (previous == null || block.height > previous) {
        metrics.cursor = block.height;
        metrics.observed++;
        metrics.unobserved += previous == null ? 0 : block.height - previous - 1;
        if (active.initial) active.initial.push(block);
        if (previous == null) filling = backfill(active, block);
        else if (!active.initial) onBlocks([block], true);
      }
      metrics.error = undefined;
    } catch (error) {
      if (!active.signal.aborted) metrics.error = error.message;
    } finally {
      if (!active.signal.aborted) {
        active.timer = setTimer(() => poll(active), Math.max(0, INTERVAL - (clock() - startedAt)));
        onStatus?.(status());
      }
    }
    await filling;
  }

  return {
    start() {
      if (visit) return;
      const controller = new AbortController();
      metrics = { requests: 0, bytes: 0, observed: 0, unobserved: 0,
        backfill: { status: 'idle', requests: 0, bytes: 0, events: 0 } };
      visit = { controller, signal: controller.signal, timer: null, initial: [] };
      return poll(visit);
    },
    stop() {
      if (!visit) return;
      visit.controller.abort();
      clearTimer(visit.timer);
      visit = undefined;
    },
    status,
  };
}
