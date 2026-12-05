// 只读 JSON-RPC：带超时（AbortController），不做任何签名或写操作
import { RPC_TIMEOUT_MS } from '../config.js';

let rid = 0;
export const RPC_RESPONSE_LIMIT = 'RPC_RESPONSE_LIMIT';

// 仅在调用方设置硬上限时流式读取；超限的 JSON 响应无法作为完整结果使用。
async function readBoundedBody(response, maxBytes) {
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

async function readRpc(url, method, params, timeoutMs, onText, maxBytes) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ jsonrpc: '2.0', id: ++rid, method, params }) });
    const { text, bytes } = maxBytes == null ? { text: await r.text() } : await readBoundedBody(r, maxBytes);
    onText?.(text, bytes);
    let j = null;
    try { j = JSON.parse(text); } catch { /* 非 JSON 响应按 HTTP 状态处理 */ }
    // 退避同时识别节点错误码与 HTTP 429。
    if (j?.error) {
      throw Object.assign(new Error(j.error.message || 'RPC 错误'), {
        code: j.error.code, ...(r.status === 429 ? { status: 429 } : {}),
      });
    }
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), r.status === 429 ? { code: -32005 } : {});
    if (!j) throw new Error('RPC 响应不是 JSON');
    return j.result;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`请求超时（${timeoutMs}ms）`);
    throw e;
  } finally { clearTimeout(timer); }
}

/** 可选统计解码后响应文本的 UTF-8 字节数。 */
export function rpc(url, method, params, timeoutMs = RPC_TIMEOUT_MS, onBytes, maxBytes) {
  return readRpc(url, method, params, timeoutMs,
    onBytes && ((text, bytes) => onBytes(bytes ?? new TextEncoder().encode(text).byteLength)), maxBytes);
}

/** 地址扫描沿用按响应文本长度计量的口径。 */
export function rpcText(url, method, params, onLength) {
  return readRpc(url, method, params, RPC_TIMEOUT_MS, onLength && (text => onLength(text.length)));
}
