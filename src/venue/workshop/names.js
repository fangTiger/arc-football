// 只在详情打开时调用，结果和正在进行的请求按地址共享。
export function createNameReader(fetchName = globalThis.fetch) {
  const names = new Map();
  return (address, signal) => {
    const key = address.toLowerCase();
    if (!names.has(key)) {
      const read = Promise.resolve().then(async () => {
        if (!/^0x[0-9a-f]{40}$/.test(key) || signal?.aborted) return null;
        const timeout = AbortSignal.timeout(8_000);
        const response = await fetchName('https://sourcify.dev/server/v2/contract/5042/' + key + '?fields=metadata',
          { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
        if (!response.ok) return null;
        const result = await response.json();
        const targets = result?.metadata?.settings?.compilationTarget;
        return Object.values(targets ?? {}).find(name => typeof name === 'string' && name.trim()) ?? null;
      }).catch(() => null);
      names.set(key, read);
    }
    return names.get(key);
  };
}
