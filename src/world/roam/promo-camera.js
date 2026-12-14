const views = {
  low: { side: 1.5, forward: -13, height: 2.25, lead: 10, targetHeight: 1.65, fov: 53 },
  side: { side: 15, forward: -3.8, height: 5.2, lead: 2.2, targetHeight: 1.1, fov: 61 },
  front: { side: 6.6, forward: 17, height: 5.8, lead: -.6, targetHeight: 1.5, fov: 60 },
};

export function createPromoCamera(enabled) {
  if (!enabled) return null;
  let preset = 'default', orbit = .63;
  const orbitView = { side: 0, forward: 0, height: 5.4, lead: .7, targetHeight: 1.55, fov: 58 };
  return {
    select(value) {
      if (value !== 'default' && value !== 'orbit' && !Object.hasOwn(views, value)) return false;
      if (value !== preset) orbit = .63;
      preset = value;
      return true;
    },
    sample(dt, air, rolling) {
      if ((preset === 'orbit' || preset === 'front') && !air) return null;
      if (preset !== 'orbit') return views[preset] ?? null;
      // 翻滚时以较快但连续的角速度绕车，保持镜头方向与车身转动独立。
      orbit += dt * (rolling ? .84 : .29);
      orbitView.side = 14 * Math.sin(orbit);
      orbitView.forward = -14 * Math.cos(orbit);
      return orbitView;
    },
    get preset() { return preset; },
  };
}
