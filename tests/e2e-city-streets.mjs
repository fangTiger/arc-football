// 写实街景（金融区、市集、市政、中心区、外城）：加载时机、素材缺失时的回退、反复进出后的资源回收，以及从街景开进场所。
import assert from 'node:assert/strict';

const STREET = '/assets/street/';
// 市集在总览里就显示写实夜市，这几个文件随城市加载，见 src/world/night-market.js
const NIGHT_MARKET = new Set(['market.json', 'market.pack', 'market-stalls.webp', 'market-gate.webp', 'market-ground.webp', 'pave-diff.webp']);
const roam = page => page.evaluate(() => window.__debug.roam());
const enter = async page => {
  await page.getByRole('button', { name: '漫游', exact: true }).click();
  await page.locator('.roam-hud').waitFor({ timeout: 30_000 });
};
const leave = async (page, settled) => {
  await page.keyboard.press('Escape');
  await page.locator('.roam-hud').waitFor({ state: 'detached' });
  await settled(page, 'map');
};

export async function testStreets({ test, open, settled, log }) {
  await test('写实街景：点击漫游后才加载，进出 5 次不累积资源', async page => {
    const requests = new Set(), problems = [];
    page.on('request', request => { const { pathname } = new URL(request.url()); if (pathname.startsWith(STREET)) requests.add(pathname.slice(STREET.length)); });
    page.on('console', message => { if (/Shader Error|街景|外壳|行人加载失败|漫游画质资源加载失败/.test(message.text())) problems.push(message.text()); });
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const early = [...requests].filter(name => !NIGHT_MARKET.has(name));
    assert.deepEqual(early, [], '总览只加载夜市外景，不应请求漫游街景素材');

    const rounds = [];
    for (let i = 0; i < 5; i++) {
      await enter(page);
      // 其余三个城区的地面图进场后才补，补好前由外城的图顶替
      await page.waitForFunction(() => window.__debug.roam().streets.detailed === 5, null, { timeout: 20_000 });
      // 依次到四个城区，让分块生成、回收和光照图切换都发生
      for (const [id, district] of [['fx', 'cbd'], ['keys', 'mkt'], ['council', 'civ'], ['stadium', 'mid']]) {
        await page.evaluate(id => window.__debug.roamChaseMove(id, { heading: 1.36, offset: [20, 10] }), id);
        await page.waitForTimeout(900);
        assert.equal((await roam(page)).streets.district, district, '光照图应随城区切换');
        assert.equal(await page.evaluate(() => window.__debug.skyline()), 0, '贴地时不应混入俯瞰写实层');
      }
      const { streets, stats } = await roam(page);
      assert.ok(streets?.ready && streets.buildings > 200 && streets.landmarks === 2, '街景覆盖金融区');
      assert.equal(streets.districts, 5, '四个城区和外城都已加载');
      assert.equal(streets.replaced, streets.expected, '每栋被替换的原楼都要隐去，不能新旧重叠');
      assert.ok(streets.tiles.built > 0 && streets.tiles.built < streets.tiles.cells, '只生成镜头附近的分块');
      rounds.push({ geometries: stats.geometries, textures: stats.textures });
      await leave(page, settled);
      assert.equal(await page.evaluate(() => window.__debug.skyline()), 1, '回到总览后恢复俯瞰写实层');
    }
    for (const name of ['plan.json', 'ground.json', 'ground-light.webp', 'kit.pack', 'landmarks.pack']) assert.ok(requests.has(name), '缺少 ' + name);
    log('街景反复进出', rounds);
    const [, second] = rounds, last = rounds.at(-1);
    assert.ok(last.geometries < second.geometries * 1.1 && last.textures <= second.textures + 4, '资源随进出次数增长 ' + JSON.stringify(rounds));
    assert.deepEqual(problems, []);
  });

  await test('写实街景：素材缺失时沿用原画面，仍可驾驶', async page => {
    const warnings = [];
    page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
    await page.route('**' + STREET + 'plan.json', route => route.fulfill({ status: 404, body: '' }));
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await enter(page);
    const start = await roam(page);
    assert.ok(!start.streets, '街景不应建立');
    assert.ok(warnings.some(text => text.includes('漫游画质资源加载失败')), '应给出中文警告');
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(([x, z]) => { const { point } = window.__debug.roam(); return Math.hypot(point[0] - x, point[1] - z) > 12; }, start.point, { timeout: 20_000 });
    } finally { await page.keyboard.up('w'); }
  });

  await test('写实街景：市集素材缺失时其他城区不受影响', async page => {
    const warnings = [];
    page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
    await page.route('**' + STREET + 'mkt/plan.json', route => route.fulfill({ status: 404, body: '' }));
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await enter(page);
    const { streets } = await roam(page);
    assert.ok(streets.ready && streets.districts === 4 && streets.replaced === streets.expected);
    assert.ok(warnings.some(text => text.includes('市集街景加载失败')), '应给出中文警告');
  });

  await test('写实街景：城区地面图补不上时沿用外城的图', async page => {
    const warnings = [];
    page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
    await page.route('**' + STREET + 'mkt/ground-light.webp', route => route.fulfill({ status: 404, body: '' }));
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await enter(page);
    await page.waitForFunction(() => window.__debug.roam().streets.detailed === 4, null, { timeout: 20_000 });
    await page.evaluate(() => window.__debug.roamChaseMove('keys', { heading: 1.36, offset: [20, 10] }));
    await page.waitForTimeout(900);
    const { streets } = await roam(page);
    assert.ok(streets.ready && streets.districts === 5 && streets.replaced === streets.expected, '楼体仍是写实的');
    assert.equal(streets.district, 'city');
    assert.ok(warnings.some(text => text.includes('街区地面图加载失败')), '应给出中文警告');
  });

  await test('写实街景：鼠标停在漫游按钮上就开始下载，路过不算', async page => {
    const asked = [];
    page.on('request', request => { const { pathname } = new URL(request.url()); if (pathname.startsWith(STREET + 'city/')) asked.push(pathname); });
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const button = page.getByRole('button', { name: '漫游', exact: true });
    await button.dispatchEvent('pointerenter');
    await button.dispatchEvent('pointerleave');
    await page.waitForTimeout(400);
    assert.deepEqual(asked, [], '一掠而过不应下载');
    await button.hover();
    await page.waitForTimeout(1500);
    const early = asked.length;
    assert.ok(early >= 5, '停留后应开始下载');
    await enter(page);
    assert.equal(asked.length, early, '点击后接着用，不重复下载');
  });

  await test('写实街景：场所外壳缺失时街景照常显示', async page => {
    const warnings = [];
    page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
    await page.route('**' + STREET + 'landmarks.pack', route => route.fulfill({ status: 404, body: '' }));
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await enter(page);
    const { streets } = await roam(page);
    assert.ok(streets.ready && streets.landmarks === 0);
    assert.ok(warnings.some(text => text.includes('场所写实外壳加载失败')));
  });

  await test('俯瞰写实层：直接打开灯塔时不启用，返回总览后启用', async page => {
    await open(page, '?place=lighthouse&lang=zh');
    await settled(page, 'lighthouse');
    await page.waitForFunction(() => window.__debug.skyline, null, { timeout: 20_000 });
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.__debug.skyline()), 0, '借出城市期间不应执行俯瞰后期');
    await page.keyboard.press('Escape');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.skyline?.() === 1, null, { timeout: 10_000 });
  });
}
