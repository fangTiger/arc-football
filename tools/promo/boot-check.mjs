export const frameSettleMs = 1500;

export function bootFinished(boot = document.getElementById('city-boot'), style = boot && getComputedStyle(boot)) {
  return !boot || boot.dataset.phase === 'ready' &&
    (boot.hidden || style.display === 'none' || style.visibility === 'hidden' && Number(style.opacity) === 0);
}

export function requireCleanTake(id, meta) {
  if (id === 'S1') return;
  if (meta?.id !== id || !Number.isFinite(meta?.bootHiddenAt) || !Number.isFinite(meta?.recordingStartedAt) ||
      meta.recordingStartedAt - meta.bootHiddenAt < frameSettleMs) {
    throw new Error(`${id} 素材缺少加载页淡出和首帧稳定记录，请重新录制`);
  }
  if (id === 'S9:search' && (!Number.isFinite(meta.startViewReadyAt) || meta.startViewReadyAt < meta.bootHiddenAt ||
      meta.recordingStartedAt - meta.startViewReadyAt < frameSettleMs)) {
    throw new Error('S9:search 素材缺少查地址面板预检关闭后的首帧稳定记录，请重新录制');
  }
}
