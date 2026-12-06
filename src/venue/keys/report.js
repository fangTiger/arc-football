export function summarizeKeys(state, { start, end }, { net, url } = {}) {
  const shift = state?.shift.start === start ? state.shift : null;
  const { made = 0, unlimited = 0, recycled = 0, blocks = null } = shift ?? {};
  return { start, end, made, unlimited, recycled, unlimitedRatio: made ? unlimited / made : 0,
    recycledRatio: made + recycled ? recycled / (made + recycled) : 0,
    topSpender: shift ? state.topSpenders[0] ?? null : null, blocks, url, network: net?.name, disclaimer: '非官方数据可视化。' };
}
