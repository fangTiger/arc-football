// 即使调用方忽略取消信号，也按时交还控制权。
export async function withDeadline(ms, work, parent) {
  const controller = new AbortController();
  const signal = parent ? AbortSignal.any([parent, controller.signal]) : controller.signal;
  signal.throwIfAborted();
  const timer = setTimeout(() => controller.abort(new DOMException('请求超时', 'TimeoutError')), ms);
  let cancel;
  try {
    return await Promise.race([
      new Promise((_, reject) => {
        cancel = () => reject(signal.reason);
        signal.addEventListener('abort', cancel, { once: true });
      }),
      work(signal),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
