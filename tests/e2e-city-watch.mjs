import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG, ZERO } from '../src/config.js';
import { watchKey } from '../src/ui/watch-key.js';

const address = '0x' + 'ab12'.padStart(40, '0');
const sender = '0x' + 'ba21'.padStart(40, '0');
const other = '0x' + 'f001'.padStart(40, '0');
const key = watchKey('mainnet');
const hex = number => '0x' + number.toString(16);
const topic = value => '0x' + value.slice(2).padStart(64, '0');
const hash = n => '0x' + n.toString(16).padStart(64, '0');
const items = [241, 242, 243].map((block, i) => ({ id: hash(i + 1) + ':0', hash: hash(i + 1), block,
  from: ZERO, to: address, amountRaw: String((i + 1) * 1_000_000), kind: 'erc20' }));
const transfers = query => ({ items: {
  in: items, out: [], call: [{ to: address, from: sender, hash: hash(8), block: 244 }],
}[query.get('dir')], cursor: null });
const shots = process.env.CITY_WATCH_SHOTS;
async function screenshot(page, name) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: shots + '/' + name + '.png', animations: 'disabled' });
}

export async function testWatchAddresses(test, open, settled) {
  await test('关注地址：星标、备注、刷新后直查和取消', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const lookup = page.locator('#lookup');
    const toolbar = page.locator('#lookupBtn');
    await toolbar.click();
    const search = lookup.locator('.lookup-form input');
    await search.fill(address);
    await search.press('Enter');
    await lookup.getByRole('button', { name: '关注地址', exact: true }).click();
    const group = lookup.locator('.lookup-watch');
    await group.getByText('我的关注', { exact: true }).waitFor();
    await group.getByRole('button', { name: '编辑备注' }).click();
    const input = group.getByRole('textbox', { name: '备注', exact: true });
    await input.fill('<b>港口</b>');
    await input.press('Enter');
    await group.getByRole('button', { name: '<b>港口</b>', exact: true }).waitFor();
    assert.equal(await group.locator('b').count(), 0);
    await group.getByRole('button', { name: '编辑备注' }).click();
    await input.fill('港口钱包');
    await input.press('Enter');
    await lookup.locator('.lookup-footprint').getByRole('button', { name: '造币厂' }).waitFor();
    await screenshot(page, 'watch-list-zh');
    await page.reload();
    await settled(page, 'map');
    await toolbar.click();
    await group.getByRole('button', { name: '港口钱包', exact: true }).click();
    assert.equal(await search.inputValue(), address);
    await page.locator('#langBtn').click();
    await group.getByText('My watchlist', { exact: true }).waitFor();
    await lookup.locator('.lookup-address').getByRole('button', { name: 'Unwatch address', exact: true }).click();
    await group.getByText('No watched addresses yet.').waitFor();
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).addresses, key), []);
  }, { respondTransfers: transfers, reducedMotion: 'reduce' });

  await test('关注地址：离开两天的回顾、场所飞行和转账回放', async page => {
    await page.addInitScript(({ key, address }) => {
      localStorage.setItem(key, JSON.stringify({ addresses: [{ address, note: '港口' }],
        exit: { block: 240, at: Date.now() - 2 * 86_400_000 } }));
    }, { key, address });
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const recap = page.locator('.watch-recap');
    await recap.getByRole('heading', { name: '你离开以后' }).waitFor();
    await recap.getByText('离开了 2 天').waitFor();
    await recap.getByText('收到 3 笔').waitFor();
    await recap.getByText('6 USDC').waitFor();
    await recap.getByText('调用 1 次').waitFor();
    assert.doesNotMatch(await recap.innerText(), /预算|不完整|请求|字节/);
    await screenshot(page, 'watch-recap-zh');
    await page.locator('#langBtn').click();
    await recap.getByRole('heading', { name: 'While you were away' }).waitFor();
    await recap.getByText('1 contract call').waitFor();
    await screenshot(page, 'watch-recap-en');
    await page.locator('#langBtn').click();
    await recap.getByRole('button', { name: '去看看' }).click();
    await page.waitForURL(url => url.searchParams.get('focus') === 'mint');
    await page.locator('.city-panel').getByRole('heading', { name: '造币厂' }).waitFor();
    const replay = page.locator('.watch-replay');
    await replay.getByText(/收到 1 USDC/).waitFor();
    if (shots) await page.waitForTimeout(400);
    await screenshot(page, 'watch-replay-zh');
    await replay.getByText(/收到 2 USDC/).waitFor();
    await replay.getByText(/收到 3 USDC/).waitFor();
    await page.waitForURL(url => url.searchParams.get('focus') === 'stadium');
    await replay.getByText('港口被调用').waitFor();
    await replay.waitFor({ state: 'hidden' });
  }, {
    respondTransfers: transfers,
    respond: (method, params) => method === 'eth_getCode' && params[0] === address ? '0x1234' : undefined,
  });

  await test('关注地址：球场首页回访可直接回城市播放', async page => {
    await page.addInitScript(({ key, address }) => {
      localStorage.setItem(key, JSON.stringify({ addresses: [{ address, note: '港口' }],
        exit: { block: 240, at: Date.now() - 45 * 60_000 } }));
    }, { key, address });
    await open(page, '?place=stadium&lang=zh');
    await settled(page, 'stadium');
    const recap = page.locator('.watch-host .watch-recap');
    await recap.getByText('离开了 45 分钟').waitFor();
    await recap.getByRole('button', { name: '去看看' }).click();
    await settled(page, 'map');
    await page.locator('.watch-replay').getByText(/收到 1 USDC/).waitFor();
  }, { respondTransfers: transfers, reducedMotion: 'reduce' });

  let head = 256;
  await test('关注地址：实时到账光柱与同地址限频', async page => {
    await page.addInitScript(({ key, address, other }) => {
      localStorage.setItem(key, JSON.stringify({ addresses: [{ address, note: '我的钱包' }, { address: other, note: '另一个钱包' }] }));
    }, { key, address, other });
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.feed()?.lastBlock === 256);
    head = 257;
    const toast = page.locator('.watch-live');
    await toast.getByText(/我的钱包收到 3 USDC/).waitFor();
    await page.waitForFunction(() => Number(document.querySelector('.watch-live')?.style.opacity) > .8);
    if (shots) await page.waitForTimeout(400);
    await screenshot(page, 'watch-live-zh');
    head = 258;
    await page.waitForFunction(() => window.__debug.feed()?.lastBlock === 258);
    assert.doesNotMatch(await toast.textContent(), /9 USDC/);
    head = 259;
    await toast.getByText(/另一个钱包收到 4 USDC/).waitFor();
    await toast.waitFor({ state: 'hidden' });
  }, {
    watchNative: true,
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      const filter = params[0];
      if (method === 'eth_getLogs' && filter?.address === USDC_NATIVE_LOG) {
        assert.ok(Array.isArray(filter.topics[1] ?? filter.topics[2]), '关注地址仅读取定向原生日志');
        assert.ok(Number(filter.toBlock) - Number(filter.fromBlock) < 32);
        if (filter.topics.length !== 3 || 259 < Number(filter.fromBlock) || 259 > Number(filter.toBlock)) return [];
        return [{ address: USDC_NATIVE_LOG, blockNumber: hex(259), transactionHash: hash(259), logIndex: '0x1',
          topics: [TRANSFER_TOPIC, topic(sender), topic(other)], data: hex(4n * 10n ** 18n) }];
      }
      if (method !== 'eth_getLogs' || !filter?.address?.includes(USDC) || filter.topics?.[0] == null) return undefined;
      return [257, 258].filter(block => block >= Number(filter.fromBlock) && block <= Number(filter.toBlock)).map(block => ({
        address: USDC, blockNumber: hex(block), transactionHash: hash(block), logIndex: '0x0',
        topics: [TRANSFER_TOPIC, topic(sender), topic(address)], data: hex(block === 257 ? 3_000_000 : 9_000_000),
      }));
    },
  });
}
