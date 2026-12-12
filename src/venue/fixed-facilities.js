// 文案与拾取范围沿用场所的按需加载路径。
const groups = {
  finance: { ids: ['fx', 'exchange', 'gold', 'lending', 'vault', 'mint'], load: () => import('./fixed-facilities/finance.js') },
  market: { ids: ['bazaar', 'launchpad', 'gallery', 'arcade', 'keys', 'vending'], load: () => import('./fixed-facilities/market.js') },
  harbor: { ids: ['workshop', 'dock', 'lighthouse', 'bridge'], load: () => import('./fixed-facilities/harbor.js') },
  civic: { ids: ['post', 'apartments', 'council', 'cinema', 'newsstand', 'agents'], load: () => import('./fixed-facilities/civic.js') },
};

export const fixedFacilityGroup = Object.fromEntries(Object.entries(groups)
  .flatMap(([group, { ids }]) => ids.map(id => [id, group])));

export async function loadFixedFacilities(id) {
  const group = fixedFacilityGroup[id];
  if (group) return (await groups[group].load()).default[id];
}

export function facility(key, tab, [zh, en], [descriptionZh, descriptionEn], ...bounds) {
  return { key, tab, label: { zh, en }, description: { zh: descriptionZh, en: descriptionEn }, bounds };
}

