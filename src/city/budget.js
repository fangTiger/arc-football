import {
  CITY_BACKOFF_MS, CITY_BACKGROUND_POLL_MS, CITY_POLL_JITTER_MS, CITY_TOKEN_BURST, CITY_TOKEN_RATE,
} from '../config.js';

const TOKENS_PER_MS = CITY_TOKEN_RATE / 1000;
const TIMEOUT_WINDOW_MS = 60_000;
const RECOVERY_SUCCESSES = 5;

/** 每个网络创建一个桶，注入毫秒时钟和等待函数；每轮主查询和跨链查询分别申请。 */
export function createTokenBucket({ now, wait }) {
  let tokens = CITY_TOKEN_BURST;
  let lastRefill = now();
  let running = false;
  const queues = new Map([['L0', []], ['receipt', []], ['venue', []], ['backfill', []], ['ambient', []]]);
  const nextQueue = () => [...queues.values()].find(queue => queue.length);

  async function drain() {
    try {
      for (let queue; (queue = nextQueue());) {
        const time = now();
        tokens = Math.min(CITY_TOKEN_BURST, tokens + Math.max(0, time - lastRefill) * TOKENS_PER_MS);
        lastRefill = Math.max(lastRefill, time);
        if (tokens < 1) {
          await wait(Math.ceil((1 - tokens) / TOKENS_PER_MS));
          continue;
        }
        tokens -= 1;
        queue.shift().resolve();
      }
    } catch (error) {
      for (const queue of queues.values()) for (const request of queue.splice(0)) request.reject(error);
    } finally {
      running = false;
    }
  }

  return {
    acquire(priority, signal) {
      return new Promise((resolve, reject) => {
        const queue = queues.get(priority);
        if (!queue) {
          reject(new TypeError('未知的城市请求优先级'));
          return;
        }
        if (signal?.aborted) { reject(signal.reason); return; }
        const request = {
          resolve() { signal?.removeEventListener('abort', abort); resolve(); },
          reject(error) { signal?.removeEventListener('abort', abort); reject(error); },
        };
        function abort() {
          const index = queue.indexOf(request);
          if (index !== -1) queue.splice(index, 1);
          request.reject(signal.reason);
        }
        signal?.addEventListener('abort', abort, { once: true });
        queue.push(request);
        if (!running) {
          running = true;
          queueMicrotask(drain);
        }
      });
    },
  };
}

const networkBuckets = new Map();

/** 同一网络键的调用方共用一个桶。 */
export function getNetworkBucket(key, {
  now = Date.now,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  if (!networkBuckets.has(key)) networkBuckets.set(key, createTokenBucket({ now, wait }));
  return networkBuckets.get(key);
}

/** 每轮记录一次结果，首批查询与跨链查询的失败共用退避。 */
export function createBackoff({ now, random }) {
  let level = 0;
  let successes = 0;
  let lastTimeout = null;

  return {
    get level() { return level; },
    record(error) {
      if (!error) {
        successes += 1;
        if (successes === RECOVERY_SUCCESSES) {
          level = Math.max(0, level - 1);
          successes = 0;
        }
        return;
      }

      successes = 0;
      if (error.code === -32005 || error.status === 429 || /^HTTP 429\b/.test(error.message)) {
        level = Math.min(CITY_BACKOFF_MS.length - 1, level + 1);
        lastTimeout = null;
      } else if (level === 0 && (error.name === 'TimeoutError' || /^请求超时/.test(error.message))) {
        const at = now();
        if (lastTimeout !== null && at - lastTimeout <= TIMEOUT_WINDOW_MS) {
          level = 1;
          lastTimeout = null;
        } else {
          lastTimeout = at;
        }
      }
    },
    interval(hidden = false) {
      if (hidden) return CITY_BACKGROUND_POLL_MS;
      return CITY_BACKOFF_MS[level] + Math.round((2 * random() - 1) * CITY_POLL_JITTER_MS);
    },
  };
}
