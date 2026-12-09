export const EQUIPMENT_MS = 1000;

// 现有交易流程的第四柜台负责结算，状态变更可先于实际结算到达。
export function settlementCounter(action) {
  return action.kind === 'settlement' && action.reason === 'fx.settle' && action.animate === true ? 3 : null;
}

export function counterEquipmentPose(age) {
  if (age < 0 || age >= EQUIPMENT_MS) return { angle: 0, feed: 0, drop: 0 };
  const t = age / EQUIPMENT_MS;
  const angle = 6 * Math.PI * (1 - (1 - t) ** 2);
  const feed = Math.max(0, Math.min(1, (t - .18) / .45));
  const drop = Math.max(0, (t - .78) / .22) ** 2;
  return { angle, feed, drop };
}
