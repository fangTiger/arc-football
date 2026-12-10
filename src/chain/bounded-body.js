export const RPC_RESPONSE_LIMIT = 'RPC_RESPONSE_LIMIT';

// 仅在调用方设置硬上限时流式读取；超限的 JSON 响应无法作为完整结果使用。
export async function readBoundedBody(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return { text: '', bytes: 0 };
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { text: text + decoder.decode(), bytes };
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        throw Object.assign(new RangeError('RPC 响应超过字节上限'), { code: RPC_RESPONSE_LIMIT });
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

