// 场地坐标、边界与路网共享，避免道路、楼块和铺装各自估算占地。
export const SITE_ROAD_WIDTH = 8;

export function sitePoint(site, u, v) {
  return [site.x + u * site.cos - v * site.sin, site.z + u * site.sin + v * site.cos];
}

export function siteUV(site, x, z) {
  const dx = x - site.x, dz = z - site.z;
  return [dx * site.cos + dz * site.sin, -dx * site.sin + dz * site.cos];
}

export function siteBoundary(site, pad = 0) {
  const { left, back, right, front } = site;
  return [[left - pad, back - pad], [right + pad, back - pad], [right + pad, front + pad],
    [left - pad, front + pad], [left - pad, back - pad]].map(([u, v]) => sitePoint(site, u, v));
}

export function inSite(site, x, z, pad = 0) {
  const [u, v] = siteUV(site, x, z);
  return u > site.left - pad && u < site.right + pad && v > site.back - pad && v < site.front + pad;
}

