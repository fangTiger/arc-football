import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { NETS, TRANSFER_TOPIC, USDC_NATIVE_LOG } from '../src/config.js';
import { runRules } from '../src/venue/rules.js';
import { collection, mintLog, word } from './fixtures/gallery/logs.mjs';

const now = 5 * 3_600_000 + 120_000;
const sample = mintLog(100, 0, now, collection(1), (1n << 256n) - 1n);
const seriesMints = (series, count, at = now, firstBlock = 100) => Array.from({ length: count }, (_, index) =>
  mintLog(firstBlock + index, series, at, collection(series), BigInt(firstBlock + index)));

test('画廊只查询零地址铸造，识别四 topic 并排除专用合约', async () => {
  const { GALLERY_FILTERS, galleryMapSample, parseMint } = await import('../src/venue/gallery/filters.js');
  assert.deepEqual(GALLERY_FILTERS, [{ topics: [TRANSFER_TOPIC, word(0)] }]);
  assert.equal(galleryMapSample.matches(sample), true);
  assert.equal(parseMint(sample).tokenId, ((1n << 256n) - 1n).toString());
  for (const address of ['0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
    '0x6049c9a0e26405c0985f9e3685c87d0ae917f82b', USDC_NATIVE_LOG]) {
    assert.equal(galleryMapSample.matches({ ...sample, address }), false);
  }
  for (const topics of [sample.topics.slice(0, 3), [...sample.topics, word(1)],
    [TRANSFER_TOPIC, word(12), word(42), word(3)], [...sample.topics.slice(0, 3), '0x1234']]) {
    assert.equal(parseMint({ ...sample, topics }), null);
  }
  assert.equal(parseMint({ ...sample, removed: true }), null);
});

test('两段回填独立计量，旧区块只查已观测的铸造系列且不触发动作', async () => {
  const { configureGallery } = await import('../src/venue/gallery/config.js');
  const calls = [];
  const older = mintLog(79, 0, now - 15_000, collection(1));
  const venue = configureGallery(NETS.mainnet, async params => {
    calls.push(params);
    return calls.length === 1
      ? { logs: [sample, { ...sample, topics: sample.topics.slice(0, 3) }], head: 100, coveredFromBlock: 80,
        blockSeconds: .55, requests: 1, bytes: 500, truncated: true }
      : { logs: [older], requests: 2, bytes: 800, coveredFromBlock: 35, truncated: true };
  });
  venue.liveQuery.parse(mintLog(101, 0, now, collection(2)));
  venue.liveQuery.parse({ ...sample, address: '0x6049c9a0e26405c0985f9e3685c87d0ae917f82b' });
  const result = await venue.backfill(null, [], { now });
  const [discovery, targeted] = calls;
  assert.deepEqual([discovery.minutes, discovery.maxRequests, discovery.maxBytes], [20, 6, 120_000]);
  assert.deepEqual([targeted.minutes, targeted.maxRequests, targeted.maxBytes], [120, 4, 80_000]);
  assert.equal(targeted.beforeBlock, 80);
  assert.equal(targeted.head, 100);
  // 定向补读数据稀疏，每页 4000 块，4 次即可覆盖约 2 小时。
  assert.deepEqual([targeted.pageBlocks, targeted.maxPageBlocks], [4000, 4000]);
  assert.equal(discovery.strictMaxBytes && targeted.strictMaxBytes, true);
  assert.deepEqual(discovery.topics, venue.liveQuery.filters[0].topics);
  assert.deepEqual(targeted.topics, discovery.topics);
  assert.deepEqual(new Set(targeted.address), new Set([collection(1), collection(2)]));
  assert.equal(venue.liveQuery.intervalMs, 15_000);
  assert.deepEqual(result.events.map(event => [event.block, event.animate]), [[79, false], [100, false]]);
  assert.equal(result.coveredFromBlock, 80);
  assert.deepEqual(Object.values(result.stages).map(({ events, requests, bytes }) => [events, requests, bytes]),
    [[1, 1, 500], [1, 2, 800]]);
});

test('定向回填最多查询二十个去重系列', async () => {
  const { configureGallery } = await import('../src/venue/gallery/config.js');
  const logs = Array.from({ length: 25 }, (_, i) => mintLog(100, i, now, collection(i + 1)));
  const calls = [];
  const venue = configureGallery(NETS.mainnet, async params => {
    calls.push(params);
    return { logs: calls.length === 1 ? [...logs, logs.at(-1)] : [], head: 100, blockSeconds: .55,
      coveredFromBlock: 90, bytes: 500, requests: 1 };
  });
  await venue.backfill(null, [], { now });
  assert.equal(calls[1].address.length, 20);
  assert.equal(new Set(calls[1].address).size, 20);
});

test('展厅按时段排名，前四系列各一厅，其他合并，每厅最新八幅', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const events = [11, 10, 9, 8, 7, 6].flatMap((count, i) =>
    Array.from({ length: count }, (_, j) => parseMint(mintLog(100 + j, i * 12 + j, now, collection(i + 1)))));
  const { state } = runRules(reduceGallery, undefined, { now, events: [...events].reverse().concat(events[0]) });
  const rooms = galleryRooms(state);
  assert.deepEqual(rooms.map(room => room.series), [1, 2, 3, 4].map(collection).concat(null));
  assert.deepEqual(rooms.map(room => room.works.length), [8, 8, 8, 8, 8]);
  assert.equal(rooms[0].works[0].block, 110);
  assert.equal(rooms[0].works.at(-1).block, 103);
  assert.ok(rooms[4].works.every(work => [collection(5), collection(6)].includes(work.series)));
});

test('不足三件的小系列在续展分配后填厅', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const events = Array.from({ length: 14 }, (_, j) => parseMint(mintLog(100 + j, j, now, collection(1))))
    .concat(parseMint(mintLog(120, 30, now, collection(2))));
  const { state } = reduceGallery(undefined, { now, events });
  const rooms = galleryRooms(state);
  assert.deepEqual(rooms.map(room => room.works.length), [8, 6, 1, 0, 0]);
  assert.ok(rooms[1].works.every(work => work.series === collection(1)));
  const shown = rooms.flatMap(room => room.works.map(work => work.block));
  assert.equal(new Set(shown).size, shown.length);
});

test('两个大系列按排名轮流续展，更多藏品先挂其余系列，再挂剩余作品', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const events = [...seriesMints(1, 30), ...seriesMints(2, 2), ...seriesMints(2, 10, now - 180_000, 70),
    ...seriesMints(3, 1, now, 102), ...seriesMints(4, 1)].map(parseMint);
  const { state } = reduceGallery(undefined, { now, events });
  const rooms = galleryRooms(state);
  assert.deepEqual(rooms.map(room => room.series), [1, 2, 1, 2].map(collection).concat(null));
  assert.deepEqual(rooms.map(room => room.continued), [false, false, true, true, false]);
  assert.deepEqual(rooms.map(room => room.works.length), [8, 8, 8, 4, 8]);
  assert.deepEqual(rooms[1].works.slice(0, 2).map(work => work.block), [101, 100]);
  assert.deepEqual(rooms[2].works.map(work => work.block), [121, 120, 119, 118, 117, 116, 115, 114]);
  assert.deepEqual(rooms[3].works.map(work => work.block), [73, 72, 71, 70]);
  assert.deepEqual(rooms[4].works.map(work => work.series), [3, 4, 1, 1, 1, 1, 1, 1].map(collection));
  assert.deepEqual(rooms[4].works.slice(2).map(work => work.block), [113, 112, 111, 110, 109, 108]);
});

test('全部是小系列时按时段铸造数各占一厅', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const events = [...seriesMints(1, 1), ...seriesMints(2, 2), ...seriesMints(3, 1), ...seriesMints(4, 2)].map(parseMint);
  const { state } = reduceGallery(undefined, { now, events });
  const rooms = galleryRooms(state);
  assert.deepEqual(rooms.map(room => room.series), [2, 4, 1, 3].map(collection).concat(null));
  assert.deepEqual(rooms.map(room => room.works.length), [2, 2, 1, 1, 0]);
  assert.ok(rooms.every(room => room.continued === false));
});

test('同一系列可以多次续展，每个续展厅只挂本系列作品', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const events = [...seriesMints(1, 34), ...seriesMints(2, 1)].map(parseMint);
  const { state } = reduceGallery(undefined, { now, events });
  assert.equal(state.series.get(collection(1)).works.length, 32);
  const rooms = galleryRooms(state);
  assert.deepEqual(rooms.map(room => room.continued), [false, true, true, true, false]);
  const shown = rooms.slice(0, 4).flatMap(room => room.works);
  assert.ok(shown.every(work => work.series === collection(1)));
  assert.deepEqual(shown.map(work => work.block), Array.from({ length: 32 }, (_, index) => 133 - index));
  assert.deepEqual(rooms[4].works.map(work => work.series), [collection(2)]);
});

test('实时新作挂到该系列第一个展厅的最前位置', async t => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const { galleryHud } = await import('../src/venue/gallery/hud.js');
  const { createInterior } = await import('../src/venue/gallery/scene.js');
  await import('../src/venue/gallery/copy.js');
  const nameplates = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    fillText: text => nameplates.push(text),
  }, {
    get: (target, key) => target[key] ?? (key.startsWith('create') ? () => gradient : () => {}),
  });
  const globals = { document: { createElement: () => ({ getContext: () => context }) },
    matchMedia: () => ({ matches: true }) };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  let clock = 0;
  t.mock.method(performance, 'now', () => clock);
  const interior = createInterior({ engine: {} });
  t.after(() => interior.dispose());
  const initial = reduceGallery(undefined, { now, events: seriesMints(1, 12).map(parseMint) }).state;
  interior.apply([], initial);
  const [firstSlot, continuationSlot] = interior.scene.children.flatMap(room => room.children
    .filter(art => art.userData.work?.series === collection(1)).slice(0, 1));
  assert.ok(continuationSlot);

  const work = parseMint(mintLog(120, 0, now, collection(1), 999n));
  const live = reduceGallery(initial, { now, events: [work] });
  interior.apply(live.actions, live.state, { active: true });
  assert.equal(firstSlot.visible, false);
  assert.equal(continuationSlot.userData.work, galleryRooms(live.state)[1].works[0]);
  for (const tick of [70, 140, 210]) {
    clock = tick;
    interior.update();
  }
  assert.equal(interior.stats().phase, 'lit');
  assert.equal(firstSlot.userData.work.tokenId, work.tokenId);
  assert.equal(firstSlot.visible, true);
  assert.equal(continuationSlot.userData.work, galleryRooms(live.state)[1].works[0]);

  const document = { createElement: () => ({
    children: [],
    append(...children) { this.children.push(...children); },
    addEventListener() {},
  }) };
  const [tab] = galleryHud({ state: live.state }).tabs;
  const [, continuation] = tab.draw(document).children;
  assert.equal(continuation.children[0].textContent, 'Room 2 · 0x0101…0101 · cont.');
  assert.ok(nameplates.includes('Room 2 / 0x0101…0101 · cont.'));
});

test('展厅同分时优先选择未出现的构图', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const { seriesStyle } = await import('../src/venue/gallery/paint.js');
  const events = [1, 2, 7, 8, 9, 10].map((id, index) => parseMint(mintLog(100, index, now, collection(id))));
  const { state } = reduceGallery(undefined, { now, events });
  const featured = galleryRooms(state).slice(0, 4);
  assert.equal(new Set(featured.map(({ series }) => seriesStyle(series).composition)).size, 4);
});

test('当前时段的系列不足四个时，旧藏品可以填充空闲展厅', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { galleryRooms, gallerySummary, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const old = now - 180_000;
  const events = [
    mintLog(100, 0, now, collection(1)), mintLog(90, 0, old, collection(1)),
    mintLog(80, 0, old, collection(2)), mintLog(81, 0, old, collection(3)),
  ].map(log => parseMint(log));
  const { state } = reduceGallery(undefined, { now, events });
  assert.deepEqual(galleryRooms(state).map(room => room.works.length), [2, 1, 1, 0, 0]);
  assert.equal(gallerySummary(state).series, 1);
  assert.equal(gallerySummary(state).count, 1);
});

test('报告记录本时段铸造最多的系列、铸造数和首次观测到的系列数', async () => {
  const { parseMint } = await import('../src/venue/gallery/filters.js');
  const { gallerySummary, reduceGallery } = await import('../src/venue/gallery/rules.js');
  const event = (block, at, series) => parseMint(mintLog(block, 0, at, collection(series)));
  const first = reduceGallery(undefined, { now, events: [event(90, now - 180_000, 2),
    event(100, now, 1), event(101, now, 1), event(102, now, 2)] }).state;
  assert.deepEqual(gallerySummary(first), { count: 3, series: 2, top: collection(1), newSeries: 1, blocks: [100, 102] });
  const later = now + 3_600_000;
  const second = reduceGallery(first, { now: later, events: [event(200, later, 1), event(201, later, 3)] }).state;
  assert.equal(gallerySummary(second).newSeries, 1);
  assert.equal(gallerySummary(second).count, 2);
});

test('同一合约和 tokenId 的 Canvas 像素哈希一致，系列风格固定', async () => {
  const { artPixels, seriesStyle } = await import('../src/venue/gallery/paint.js');
  const hash = (series, id) => createHash('sha256').update(artPixels(series, id, 128, 160)).digest('hex');
  const first = collection(11), mixedCase = first.replaceAll('b', 'B');
  assert.equal(hash(first, '1'), hash(mixedCase, '1'));
  assert.notEqual(hash(first, '1'), hash(first, '2'));
  assert.notEqual(hash(first, '1'), hash(collection(2), '1'));
  assert.deepEqual(seriesStyle(first), seriesStyle(mixedCase));
});

test('至少覆盖八种构图，各构图的相邻编号都产生不同画面', async () => {
  const { artPixels, seriesStyle } = await import('../src/venue/gallery/paint.js');
  const examples = new Map(Array.from({ length: 128 }, (_, i) => {
    const series = collection(i + 1);
    return [seriesStyle(series).composition, series];
  }));
  assert.ok(examples.size >= 8);
  for (const series of examples.values()) {
    const images = Array.from({ length: 8 }, (_, id) => artPixels(series, String(id), 64, 80));
    const hashes = images.map(pixels => createHash('sha256').update(pixels).digest('hex'));
    assert.equal(new Set(hashes).size, images.length);
    for (let i = 1; i < images.length; i++) {
      let changed = 0;
      for (let p = 0; p < images[i].length; p += 4) {
        if (Math.abs(images[i][p] - images[i - 1][p]) > 35) changed++;
      }
      assert.ok(changed > 64 * 80 * .12, '相邻编号应有大面积可见差异');
    }
  }
});

test('画作缓存最多保留 48 张，按创建顺序释放纹理', async () => {
  const { createArtCache } = await import('../src/venue/gallery/art.js');
  const disposed = [];
  const cache = createArtCache((series, tokenId) => ({ dispose: () => disposed.push(tokenId) }));
  const original = cache.get(collection(1), '0');
  for (let i = 1; i < 48; i++) cache.get(collection(1), String(i));
  assert.equal(cache.get(collection(1), '0'), original);
  cache.get(collection(1), '48');
  assert.deepEqual(disposed, ['0']);
  assert.equal(cache.size, 48);
  cache.dispose();
  assert.equal(disposed.length, 49);
});

test('回填稀疏页之后限制单页跨度，并在预算内覆盖 20 分钟', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const { configureGallery } = await import('../src/venue/gallery/config.js');
  const spans = [];
  const fill = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_, method, [filter], _timeout, report) => {
      report(42);
      if (method === 'eth_blockNumber') return '0x2710';
      spans.push(Number(filter.toBlock) - Number(filter.fromBlock) + 1);
      return [];
    },
  });
  const result = await configureGallery(NETS.mainnet, fill).backfill(null, [], {
    now, blockSeconds: .55, signal: new AbortController().signal,
  });
  assert.equal(result.truncated, false);
  assert.equal(result.coveredFromBlock, 7819);
  assert.ok(result.requests <= 6 && spans.every(span => span <= 500));
});
