// 比赛场与小游戏的写实画面：按需加载、素材缺失时沿用原画面、退出后回收。
import assert from 'node:assert/strict';

const MATCH = '/assets/match/', GAMES = ['bridge-hold', 'orbit-blades', 'sorter', 'chain-beat'];

function watch(page) {
  const requests = new Set(), warnings = [];
  page.on('request', request => { const { pathname } = new URL(request.url()); if (/\/assets\/(match|street)\//.test(pathname)) requests.add(pathname); });
  page.on('console', message => { if (/写实|Shader Error/.test(message.text())) warnings.push(message.text()); });
  return { requests, warnings };
}
const wait = async (page, check, label) => {
  for (let i = 0; i < 80; i++) { if (check()) return; await page.waitForTimeout(250); }
  assert.fail(label);
};
const render = page => page.evaluate(() => window.__debug.state().render);
const game = page => page.evaluate(() => window.__debug.minigame().render);

export async function testRemake({ test, open, settled, log, sorterRespond }) {
  await test('写实比赛场：进场后才加载，往返不累积资源', async page => {
    const { requests, warnings } = watch(page), samples = [];
    await open(page, '?place=map&focus=stadium&lang=zh');
    await settled(page, 'map');
    assert.ok(![...requests].some(path => path.includes(MATCH)), '总览不应请求比赛素材');
    for (let i = 0; i < 4; i++) {
      await page.locator('.city-panel .city-primary').click();
      await settled(page, 'stadium');
      await page.waitForFunction(() => window.__debug.state().render.realPlayers === 22, null, { timeout: 20_000 });
      assert.ok((await render(page)).realCrowd > 6000);
      await page.waitForTimeout(400);
      samples.push(await page.evaluate(() => { const { geometries, textures } = window.__debug.place().render; return { geometries, textures }; }));
      await page.goBack();
      await settled(page, 'map');
    }
    log('写实比赛场往返资源', samples);
    for (const field of ['geometries', 'textures']) assert.ok(samples.at(-1)[field] <= samples[1][field] * 1.03, field + ' 随往返增加');
    assert.deepEqual(warnings, []);
  });

  await test('写实比赛场：素材缺失时沿用原画面', async page => {
    const { warnings } = watch(page);
    await page.route('**' + MATCH + 'crowd.webp', route => route.fulfill({ status: 404, body: '' }));
    await open(page, '?place=stadium&lang=zh');
    await settled(page, 'stadium');
    await wait(page, () => warnings.some(text => text.includes('比赛场写实层加载失败')), '应给出中文警告');
    const state = await render(page);
    assert.ok(!state.realPlayers && state.crowd > 0, '应保留原球员和看台');
  });

  for (const id of GAMES) {
    await test('写实小游戏：' + id + ' 换上夜城背景，素材缺失时沿用原背景', async page => {
      const { warnings } = watch(page), start = async () => {
        await open(page, 'play.html?play=' + id + '&lang=zh&seed=713&quality=high');
        await page.waitForFunction(() => window.__debug?.minigame?.()?.render, null, { timeout: 20_000 });
      };
      await start();
      await page.waitForFunction(() => window.__debug.minigame().render.night, null, { timeout: 20_000 });
      assert.deepEqual(warnings, []);
      await page.route('**/assets/street/pave-diff.webp', route => route.fulfill({ status: 404, body: '' }));
      await start();
      await wait(page, () => warnings.some(text => text.includes('写实背景加载失败')), '应给出中文警告');
      // 等到真正绘制再判断；极速邮差要先收到信件才开局
      await page.waitForFunction(() => window.__debug.minigame().render.calls > 5, null, { timeout: 10_000 });
      assert.ok(!(await game(page)).night, '应继续绘制原背景');
    }, id === 'sorter' ? { respond: sorterRespond } : {});
  }
}
