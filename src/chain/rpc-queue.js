// 地址读取专用串行队列；展开优先于下一次扫描请求，不接管比赛轮询。
export function createRpcQueue() {
  const pending = [];
  let running = false;
  function drain() {
    if (running || !pending.length) return;
    running = true;
    pending.sort((a, b) => b.priority - a.priority);
    const job = pending.shift();
    Promise.resolve().then(job.work).then(job.resolve, job.reject).finally(() => { running = false; drain(); });
  }
  return { run(work, priority = 0) { return new Promise((resolve, reject) => { pending.push({ work, priority, resolve, reject }); drain(); }); } };
}
const queues = new Map();
/** 同一网络默认共用一个队列；测试也可以显式注入独立队列。 */
export function getRpcQueue(net) {
  const key = `${net.key}:${net.rpc}`;
  if (!queues.has(key)) queues.set(key, createRpcQueue());
  return queues.get(key);
}
