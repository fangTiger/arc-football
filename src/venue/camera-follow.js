const pref = 'arc-mint-camera-follow';
let follow;
export const cameraFollow = {
  get() {
    if (follow !== undefined) return follow;
    try { return follow = localStorage.getItem(pref) !== '0'; } catch { return follow = true; }
  },
  set(on) {
    follow = on;
    try { localStorage.setItem(pref, on ? '1' : '0'); } catch { /* 浏览器禁用存储时沿用本页偏好 */ }
  },
};
