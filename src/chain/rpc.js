// 只读 JSON-RPC：带超时和可选的调用方取消信号。
import { RPC_TIMEOUT_MS } from '../config.js';
import { rpcPool } from './rpc-pool.js';

import { readBoundedBody } from './bounded-body.js';
export { RPC_RESPONSE_LIMIT } from './bounded-body.js';

let rid = 0;

async function readRpc(url, method, params, timeoutMs, onText, maxBytes, signal) {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      body: JSON.stringify({ jsonrpc: '2.0', id: ++rid, method, params }) });
    const { text, bytes } = maxBytes == null ? { text: await r.text() } : await readBoundedBody(r, maxBytes);
    onText?.(text, bytes);
    let j = null;
    try { j = JSON.parse(text); } catch { /* 非 JSON 响应按 HTTP 状态处理 */ }
    // 退避同时识别节点错误码与 HTTP 429。
    if (j?.error) {
      throw Object.assign(new Error(j.error.message || 'RPC 错误'), {
        code: j.error.code, ...(r.ok ? {} : { status: r.status }),
      });
    }
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status, ...(r.status === 429 ? { code: -32005 } : {}) });
    if (!j) throw new Error('RPC 响应不是 JSON');
    return j.result;
  } catch (e) {
    if (e === timeout.reason) throw new DOMException(`请求超时（${timeoutMs}ms）`, 'TimeoutError');
    throw e;
  }
}

/** 可选统计解码后响应文本的 UTF-8 字节数。 */
export function rpc(url, method, params, timeoutMs = RPC_TIMEOUT_MS, onBytes, maxBytes, signal, routing) {
  return rpcPool.request(url, method, params, endpoint => readRpc(endpoint, method, params, timeoutMs,
    onBytes && ((text, bytes) => onBytes(bytes ?? new TextEncoder().encode(text).byteLength)), maxBytes, signal),
    { ...routing, signal });
}

/** 地址扫描沿用按响应文本长度计量的口径。 */
export function rpcText(url, method, params, onLength, routing) {
  return rpcPool.request(url, method, params, endpoint =>
    readRpc(endpoint, method, params, RPC_TIMEOUT_MS, onLength && (text => onLength(text.length)), undefined, routing?.signal), routing);
}
