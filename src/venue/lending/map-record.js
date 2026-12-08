// 地图只读取该网络上次离场的快照。
const visits = new Map();
export const lendingMapRecord = net => visits.get(net.key);
export function recordLendingVisit(net, utilization) {
  visits.set(net.key, utilization == null ? undefined : { utilization });
}
