// 只准备本地渲染资源。比赛、界面和数据订阅在真正进场时启动。
export function idleFrame() {
  return new Promise(resolve => requestAnimationFrame(() => {
    if (window.requestIdleCallback) requestIdleCallback(resolve, { timeout: 32 });
    else setTimeout(resolve, 0);
  }));
}

export async function warmStadium({ renderer, sceneTarget: target }, stadium, active) {
  // 节日分块先按需到齐，地图的分帧绘制预热只处理本地资源。
  await stadium.loadWinter().catch(error => console.warn('体育场冬季布置加载失败', error));
  if (!active()) return;
  const start = performance.now();
  do {
    await idleFrame();
    if (!active()) return;
  } while (!stadium.prepareStep());

  await idleFrame();
  if (!active()) return;
  const winter = stadium.prepareWinter();

  // 使用正式后期缓冲的精度和 MSAA，预热首帧实际使用的管线。
  function offscreen(action) {
    const previous = renderer.getRenderTarget();
    const counts = { ...renderer.info.render };
    try {
      renderer.setRenderTarget(target);
      return action();
    } finally {
      renderer.setRenderTarget(previous);
      Object.assign(renderer.info.render, counts);
    }
  }

  await idleFrame();
  if (!active()) return;
  await offscreen(() => renderer.compileAsync(stadium.scene, stadium.camera));
  await idleFrame();
  if (!active()) return;
  const draw = () => renderer.render(stadium.scene, stadium.camera);
  offscreen(() => winter ? winter.warmDraw(draw) : draw());
  // 给驱动一个地图帧完成提交，再允许进场。
  await idleFrame();
  if (!active()) return;
  performance.measure('stadium-warm', { start });
  return true;
}
