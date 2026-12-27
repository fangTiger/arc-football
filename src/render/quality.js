// 画质档位：卡顿时逐级下降，恢复流畅后逐级回升。
// 中档只降清晰度；低档才停用写实层，所以要连续卡 10 秒才进入。
export function createQuality() {
  let level = 0, slow = 0, smooth = 0, wait = 10;
  return {
    get level() { return ['high', 'medium', 'low'][level]; },
    get ratio() { return Math.min(devicePixelRatio, [1.75, 1.25, 1][level]); },
    /**
     * 每帧调用一次，档位变化时返回非零值。
     * @param {number} dt 距上一帧的秒数，超过 1 秒视为页面被切走
     * @param {boolean} canRise 当前画面能否回升，漫游途中不改画布
     */
    watch(dt, canRise = true) {
      slow = dt > 1 / 40 && dt < 1 ? slow + dt : 0;
      smooth = dt < 1 / 45 ? smooth + dt : Math.max(0, smooth - 1); // 偶尔一帧慢不必重新计时
      const step = level < 2 && slow >= (level ? 10 : 2) ? 1 : level && canRise && smooth >= wait ? -1 : 0;
      if (step) { level += step; slow = smooth = 0; }
      if (step < 0) wait *= 2; // 每升一次，下次多等一倍时间，吃力的设备不会来回跳
      return step;
    },
  };
}
