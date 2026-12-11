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

// 检查楼块在场地轴向上的外包范围，路对面的视廊也可沿用同一组轴线。
export function lotOverlapsSite(site, { x, z, w, d, rot }, pad = 0, front = site.front) {
  const [u, v] = siteUV(site, x, z), angle = rot + site.angle;
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
  const halfU = (w * c + d * s) / 2, halfV = (w * s + d * c) / 2;
  return u + halfU > site.left - pad && u - halfU < site.right + pad &&
    v + halfV > site.back - pad && v - halfV < front + pad;
}

