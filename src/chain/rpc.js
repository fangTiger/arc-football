// 只读 JSON-RPC：带超时（AbortController），不做任何签名或写操作
import { RPC_TIMEOUT_MS } from '../config.js';

let rid = 0;
export async function rpc(url, method, params, timeoutMs = RPC_TIMEOUT_MS, onBytes) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ jsonrpc: '2.0', id: ++rid, method, params }) });
    const text = await r.text(); onBytes?.(text.length);
    let j = null;
    try { j = JSON.parse(text); } catch { /* 非 JSON 响应按 HTTP 状态处理 */ }
    // 公共 RPC 限流时返回 HTTP 429 + JSON 错误体 {code:-32005}；先取 JSON 错误码，退避逻辑才能识别
    if (j?.error) throw Object.assign(new Error(j.error.message || 'RPC 错误'), { code: j.error.code });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), r.status === 429 ? { code: -32005 } : {});
    if (!j) throw new Error('RPC 响应不是 JSON');
    return j.result;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`请求超时（${timeoutMs}ms）`);
    throw e;
  } finally { clearTimeout(timer); }
}

/** 扫描专用计量包装；原 rpc 与比赛轮询仍保持原行为。 */
export function rpcText(url, method, params, onBytes) {
  return rpc(url, method, params, RPC_TIMEOUT_MS, onBytes);
}
