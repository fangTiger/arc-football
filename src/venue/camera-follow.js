function followPreference(pref, initial) {
  let follow;
  return {
    get() {
      if (follow !== undefined) return follow;
      try {
        const saved = localStorage.getItem(pref);
        return follow = saved == null ? initial : saved !== '0';
      } catch { return follow = initial; }
    },
    set(on) {
      follow = on;
      try { localStorage.setItem(pref, on ? '1' : '0'); } catch { /* 禁用存储时沿用本页偏好 */ }
    },
  };
}

export const cameraFollow = followPreference('arc-mint-camera-follow', true);
export const lighthouseFollow = followPreference('arc-lighthouse-camera-follow', false);

export const postFollow = followPreference('arc-post-camera-follow', false);
