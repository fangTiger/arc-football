// 只记录本页面会话上次离场时的统计，地图从内存读取。
let last;
export const councilMapRecord = () => last;
export function recordCouncilVisit(score) {
  if (score.proposers) last = { proposers: score.proposers };
}
