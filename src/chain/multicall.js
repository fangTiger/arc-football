import { NETS } from '../config.js';

export const MULTICALL3 = '0xca11bde05977b3631167028862be2a173976ca11';
const AGGREGATE3 = '0x82ad56cb';
const word = value => BigInt(value).toString(16).padStart(64, '0');
const paddedSize = size => Math.ceil(size / 32) * 32;

export function encodeAggregate3(calls) {
  // 动态数组中的偏移从长度字之后起算，tuple 内的 bytes 偏移从 tuple 起算。
  let offset = calls.length * 32;
  const offsets = [], tuples = [];
  for (const { target, callData } of calls) {
    const bytes = callData.slice(2), size = bytes.length / 2;
    const tuple = target.slice(2).padStart(64, '0') + word(1) + word(96) + word(size)
      + bytes.padEnd(paddedSize(size) * 2, '0');
    offsets.push(word(offset));
    tuples.push(tuple);
    offset += tuple.length / 2;
  }
  return AGGREGATE3 + word(32) + word(calls.length) + offsets.join('') + tuples.join('');
}

export function decodeAggregate3(data, count) {
  const malformed = () => new Error('Multicall3 返回格式异常');
  if (typeof data !== 'string' || !/^0x[0-9a-f]+$/i.test(data) || (data.length - 2) % 64) throw malformed();
  const size = (data.length - 2) / 2;
  const read = offset => {
    if (offset + 32 > size) throw malformed();
    return BigInt('0x' + data.slice(2 + offset * 2, 2 + (offset + 32) * 2));
  };
  if (read(0) !== 32n || read(32) !== BigInt(count)) throw malformed();
  let offset = count * 32;
  const results = [];
  for (let i = 0; i < count; i++) {
    const tuple = 64 + offset;
    if (read(64 + i * 32) !== BigInt(offset) || read(tuple + 32) !== 64n) throw malformed();
    const success = read(tuple), length = read(tuple + 64), start = tuple + 96;
    if (success > 1n || length > BigInt(size - start)) throw malformed();
    const bytes = Number(length);
    offset += 96 + paddedSize(bytes);
    if (64 + offset > size) throw malformed();
    // EOA 的子调用也可能返回 success=true，但没有可读的 ABI 字。
    results.push(success === 1n && bytes >= 32 ? '0x' + data.slice(2 + start * 2, 2 + (start + bytes) * 2) : null);
  }
  if (64 + offset !== size) throw malformed();
  return results;
}

export class MulticallBatchError extends Error {
  constructor(cause) {
    super(cause?.message ?? 'Multicall3 批量请求失败', { cause });
  }
}

export function createCallBatcher({
  net, rpc, bucket, acquireBatch, windowMs = 30, maxCalls = 40, maxBytes = 64_000,
}) {
  const queue = new Map();
  let timer, ready = false, running = false, unavailable = false;

  async function read(target, data, bytes, signal, markBatchSent) {
    const gate = async () => {
      await bucket.acquire('receipt', signal);
      signal?.throwIfAborted();
      markBatchSent?.();
    };
    const routing = { immutable: true };
    if (net.rpc === NETS.mainnet.rpc) routing.gate = gate;
    else await gate();
    return rpc(net.rpc, 'eth_call', [{ to: target, data }, 'latest'], undefined, undefined, bytes, signal, routing);
  }

  async function single(target, data, signal, beforeSingle) {
    signal?.throwIfAborted();
    beforeSingle?.();
    const result = await read(target, data, 2048, signal);
    signal?.throwIfAborted();
    return typeof result === 'string' && result.length >= 66 ? result : null;
  }

  function schedule() {
    if (!queue.size || queue.size >= maxCalls || ready || unavailable) {
      clearTimeout(timer);
      timer = undefined;
      if (!queue.size) ready = false;
      else if (!running) void flush();
    } else if (timer === undefined) {
      timer = setTimeout(() => {
        timer = undefined;
        ready = true;
        schedule();
      }, windowMs);
    }
  }

  async function flush() {
    running = true;
    ready = false;
    const entries = [...queue.values()].slice(0, maxCalls + 1);
    if (entries.length > maxCalls) {
      const next = entries.pop();
      // V3 的两个读数构成一组，批次边界留一个空位也一起移到下一批。
      if (maxCalls > 1 && next.group && entries.at(-1).group === next.group) entries.pop();
    }
    for (const entry of entries) queue.delete(entry.key);
    schedule();
    const active = new AbortController();
    const abortIfEmpty = () => {
      if (entries.every(entry => !entry.listeners.size)) active.abort();
    };
    for (const entry of entries) entry.onRemove = abortIfEmpty;
    const settle = (entry, method, value) => {
      for (const listener of entry.listeners) listener[method](value);
    };
    try {
      if (!unavailable) {
        const markBatchSent = await acquireBatch?.(active.signal);
        active.signal.throwIfAborted();
        const sent = entries.filter(entry => entry.listeners.size);
        // 同批所有调用方都离场时才取消共同请求。
        const data = await read(MULTICALL3, encodeAggregate3(sent), maxBytes, active.signal, markBatchSent);
        if (data === '0x') unavailable = true;
        else {
          const results = decodeAggregate3(data, sent.length);
          sent.forEach((entry, index) => settle(entry, 'resolve', results[index]));
        }
      }
      if (unavailable) {
        await Promise.all(entries.flatMap(({ target, callData, listeners }) => [...listeners].map(listener =>
          single(target, callData, listener.signal, listener.beforeSingle).then(listener.resolve, listener.reject))));
      }
    } catch (error) {
      const failure = new MulticallBatchError(error);
      for (const entry of entries) settle(entry, 'reject', failure);
    } finally {
      running = false;
      schedule();
    }
  }

  async function enqueue(target, callData, { signal, beforeSingle } = {}, group) {
    signal?.throwIfAborted();
    if (unavailable) return single(target, callData, signal, beforeSingle);
    const key = target.toLowerCase() + callData.toLowerCase();
    return new Promise((resolve, reject) => {
      let entry = queue.get(key);
      if (!entry) {
        entry = { key, target, callData, group, listeners: new Set() };
        queue.set(key, entry);
      }
      const close = () => {
        signal?.removeEventListener('abort', abort);
        entry.listeners.delete(listener);
      };
      const abort = () => {
        close();
        if (!entry.listeners.size && queue.get(key) === entry) {
          queue.delete(key);
          schedule();
        }
        entry.onRemove?.();
        reject(signal.reason);
      };
      const listener = {
        signal, beforeSingle,
        resolve(value) { close(); resolve(value); },
        reject(error) { close(); reject(error); },
      };
      entry.listeners.add(listener);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }

  return {
    call(target, callData, options) {
      const task = enqueue(target, callData, options);
      schedule();
      return task;
    },
    callTogether(target, [first, second], options) {
      const group = {};
      const tasks = [enqueue(target, first, options, group), enqueue(target, second, options, group)];
      schedule();
      return Promise.all(tasks);
    },
  };
}
