// 规则只消费上轮状态、显式时钟和事件批次。
export const isTxHash = value => typeof value === 'string' && /^0x[0-9a-f]{64}$/i.test(value);

export function validateAction(action) {
  const { ref, reason } = action ?? {};
  if (!isTxHash(ref?.tx) || !Number.isSafeInteger(ref.logIndex) || ref.logIndex < 0) {
    throw new TypeError('场所动作缺少有效的交易哈希或日志序号');
  }
  const hasReason = typeof reason === 'string' ? reason.trim().length > 0
    : reason != null && typeof reason === 'object' && Object.keys(reason).length > 0;
  if (!hasReason) throw new TypeError('场所动作缺少映射原因');
  return action;
}

export function runRules(reducer, state, input) {
  const result = reducer(state, input);
  if (!result || !Object.hasOwn(result, 'state') || !Array.isArray(result.actions)) {
    throw new TypeError('场所规则必须返回状态和动作列表');
  }
  for (const action of result.actions) validateAction(action);
  return result;
}

export function replay(reducer, fixtures, state) {
  const actions = [];
  for (const { events, now } of fixtures) {
    const next = runRules(reducer, state, { events, now });
    state = next.state;
    for (const action of next.actions) actions.push(action);
  }
  return actions;
}
