// 室内写实层：进场后才加载，素材缺失与触屏、降档时沿用原画面，反复进出不累积显存资源。
import assert from 'node:assert/strict';

const VENUE = '/assets/venue/';
const ready = (page, id) => page.waitForFunction(id => window.__debug?.venue?.(id)?.ambient?.real?.active, id, { timeout: 30_000 });
const real = (page, id) => page.evaluate(id => window.__debug.venue(id).ambient.real, id);

function watch(page) {
  const requests = new Set(), warnings = [], problems = [];
  page.on('request', request => { const { pathname } = new URL(request.url()); if (pathname.startsWith(VENUE)) requests.add(pathname.slice(VENUE.length)); });
  page.on('console', message => {
    if (message.type() === 'warning') warnings.push(message.text());
    if (/Shader Error|GL_INVALID|feedback loop/i.test(message.text())) problems.push(message.text());
  });
  return { requests, warnings, problems };
}

export async function testInteriors({ test, open, settled, focusVenue, log }) {
  await test('室内写实：进场后才加载，反复进出不累积资源', async page => {
    const { requests, problems } = watch(page);
    await open(page, '?place=map&focus=lending&lang=zh&xmas=0');
    await settled(page, 'map');
    await page.locator('.city-panel .city-primary').waitFor();
    assert.equal(requests.size, 0, '地图不应请求室内素材');
    const rounds = [];
    for (let i = 0; i < 5; i++) {
      if (i) await focusVenue(page, 'lending');  // 返回地图后会取消聚焦
      await page.locator('.city-panel .city-primary').click();
      await settled(page, 'lending');
      await ready(page, 'lending');
      await page.waitForTimeout(700);
      const state = await real(page, 'lending'), { geometries, textures } = await page.evaluate(() => window.__debug.place().render);
      assert.ok(state.people > 0 && state.surfaces > 5, '真人与表面纹理都应生效');
      rounds.push({ geometries, textures });
      await page.keyboard.press('Escape');
      await settled(page, 'map');
    }
    log('室内反复进出', rounds);
    for (const name of ['staff.json', 'staff.pack', 'surfaces.webp']) assert.ok(requests.has(name), '缺少 ' + name);
    const [, second] = rounds, last = rounds.at(-1);
    assert.ok(last.geometries <= second.geometries + 6 && last.textures <= second.textures + 4, '资源随进出次数增长 ' + JSON.stringify(rounds));
    assert.deepEqual(problems, []);
  });

  await test('室内写实：素材缺失时沿用原画面并给出中文警告', async page => {
    const { warnings } = watch(page);
    await page.route('**' + VENUE + 'surfaces.webp', route => route.fulfill({ status: 404, body: '' }));
    await open(page, '?place=gold&lang=zh&xmas=0');
    await settled(page, 'gold');
    for (let i = 0; i < 40 && !warnings.some(text => text.includes('写实层加载失败')); i++) await page.waitForTimeout(250);
    assert.ok(warnings.some(text => text.includes('写实层加载失败')), '应给出中文警告');
    assert.ok(!await real(page, 'gold'), '写实层不应建立');
    assert.ok(await page.evaluate(() => window.__debug.place().render.calls) > 20, '原画面应照常绘制');
  });

  await test('室内写实：触屏设备不下载写实素材', async page => {
    const { requests } = watch(page);
    await open(page, '?place=post&lang=zh&xmas=0');
    await settled(page, 'post');
    await page.waitForTimeout(2500);
    assert.equal(requests.size, 0, '触屏不应请求室内素材 ' + [...requests]);
  }, { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
}
