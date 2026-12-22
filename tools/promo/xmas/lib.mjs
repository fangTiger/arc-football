// 圣诞宣传片录制公共库：虚拟时钟逐帧截图，保证不掉帧。
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
export const W = 1920, H = 1080;
export const base = process.env.PROMO_BASE ?? 'http://127.0.0.1:8960';
export const takesDir = new URL('../../../output/promo/xmas/takes/', import.meta.url).pathname;
mkdirSync(takesDir, { recursive: true });

function isReadOnly(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return true;
  if (request.method() !== 'POST') return false;
  try {
    const payload = request.postDataJSON();
    const calls = Array.isArray(payload) ? payload : [payload];
    return calls.length > 0 && calls.every(call =>
      /^(?:eth_get[A-Za-z]+|eth_(?:call|chainId|blockNumber|feeHistory|gasPrice|maxPriorityFeePerGas|estimateGas)|net_version)$/.test(call?.method));
  } catch { return false; }
}

export async function launch() {
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--no-proxy-server',
    '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--js-flags=--max-old-space-size=1536'];
  const browser = await chromium.launch({ headless: true, channel: 'chromium', args, timeout: 20_000 });
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.route('**/*', route => isReadOnly(route.request()) ? route.continue() : route.abort('blockedbyclient'));
  await context.addInitScript(() => {
    window.__cityE2E = {};
    // 借用 three.js 开发者工具钩子拿到场景，只用于在近景里隐藏追雪橇的灯塔光束。
    window.__xvScenes = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener('observe', event => { if (event.detail?.isScene) window.__xvScenes.push(event.detail); });
    // 跳过首访引导卡，录制画面保持干净。
    try { localStorage.setItem('arc-city-hints', 'seen'); localStorage.setItem('arc-city-guide-seen', 'seen'); } catch {}
  });
  const page = await context.newPage();
  page.on('pageerror', error => console.log('页面错误', error.message));
  await page.clock.install();
  return { browser, context, page };
}

// 隐藏全部界面，只留 3D 画布和宣传片自己的字幕层。
export const cleanCss = `body * { visibility: hidden !important; }
canvas, #xv-overlay, #xv-overlay * { visibility: visible !important; }`;

// capture 参数会关掉午夜演出，录跨年时传 false。
export async function openCity(page, extra = '', capture = true) {
  await page.goto(base + '/?' + (capture ? 'capture=1&' : '') + 'lang=en&place=map&net=mainnet' + extra, { waitUntil: 'load' });
  await page.waitForFunction(() => { const p = window.__debug?.place?.(); return p?.current === 'map' && !p.transition; }, null, { timeout: 60_000 });
  // 等开屏插画淡出、节日装束和实时数据到位。
  await page.waitForFunction(() => !document.querySelector('#city-boot') || getComputedStyle(document.querySelector('#city-boot')).opacity === '0' || document.querySelector('#city-boot').hidden, null, { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(5000);
}

// 显示或隐藏灯塔光束（锥形、加色混合、带 strength 统一变量的着色器）。
// 光束每帧会重设 visible，所以改用渲染层把它移出镜头可见层。
export const setBeam = (page, visible) => page.evaluate(visible => {
  let count = 0;
  for (const scene of window.__xvScenes) scene.traverse(object => {
    if (object.isMesh && object.geometry?.type === 'CylinderGeometry' && object.material?.uniforms?.strength &&
        object.material.blending === 2) { visible ? object.layers.set(0) : object.layers.set(31); count++; }
  });
  return count;
}, visible);

// 在每次渲染主场景前直接摆放相机：城市控制器限制俯仰角，平视和低空穿行只能这样拍。
export const installPoseHook = page => page.evaluate(() => {
  for (const scene of window.__xvScenes) {
    if (scene.__xvHooked) continue;
    scene.__xvHooked = true;
    const previous = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, target, camera, ...rest) {
      const pose = window.__xvPose;
      if (pose?.push && camera.isPerspectiveCamera) {
        camera.translateZ(-pose.push);
        camera.updateMatrixWorld();
      } else if (pose?.pos && camera.isPerspectiveCamera) {
        camera.position.fromArray(pose.pos);
        camera.lookAt(...pose.target);
        if (pose.fov) camera.fov = pose.fov;
        camera.near = pose.near ?? 1.5;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      }
      return previous.call(this, renderer, target, camera, ...rest);
    };
  }
});
export const setPose = (page, pose) => page.evaluate(pose => { window.__xvPose = pose; }, pose);
