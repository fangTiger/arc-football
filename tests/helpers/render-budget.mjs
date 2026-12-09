const budgetOverages = [];

export function warnOverBudget(render, calls, triangles, label) {
  if (render.calls > calls || render.triangles > triangles) {
    const warning = `${label} 绘制 ${render.calls}/参考 ${calls}，三角面 ${render.triangles}/参考 ${triangles}`;
    console.warn('参考线超出：' + warning);
    budgetOverages.push(warning);
  }
}

export function reportBudgetOverages() {
  if (budgetOverages.length) {
    console.warn('参考线超出汇总\n - ' + budgetOverages.join('\n - '));
  }
}
