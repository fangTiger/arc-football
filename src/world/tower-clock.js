import { POLL_MS } from '../config.js';

// 链头只取自总线。可见帧每次至多补一格，积压较多时将步距均摊到下一轮之前。
export function createTowerClock() {
  let height, target, stepMs, nextStep;
  return {
    get height() { return height; },
    update(feed, now, interval = POLL_MS, numbersOnly = false) {
      const head = feed?.head;
      if (!Number.isSafeInteger(head) || head <= 0) return false;
      if (numbersOnly || height == null || head < height) {
        height = target = head;
        return false;
      }
      if (head !== target) {
        const blockMs = feed.blockTime > 0 ? feed.blockTime * 1000 : 500;
        const pending = head - height;
        target = head;
        if (pending > 0) {
          stepMs = Math.min(blockMs, interval / pending);
          nextStep = now;
        }
      }
      if (height === target || now < nextStep) return false;
      height++;
      // 与首格对齐以免累计帧取整误差，恢复渲染后也不会在单帧内连跳。
      nextStep += stepMs;
      return true;
    },
  };
}
